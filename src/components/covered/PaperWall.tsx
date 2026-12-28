import { CSSProperties, useLayoutEffect, useMemo, useRef } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { shortDay } from '../../utils/shortDay';
import { Engraving } from './Engraving';
import { dayTimings, playbackLimit } from './pace';
import { motionQuery } from './useMonthPlayback';

interface PaperWallProps {
  items: MonthItem[];
  days: MonthDay[];
  index: number;
  onFrame?: (gain: number, full: number) => void;
  paused?: boolean;
  advance?: (finish: boolean) => void;
}

// The full description is still read aloud and shown in Spending.
const shortNames = new Map(Object.entries({
  'Phone bill': 'Phone', 'Grocery shopping': 'Groceries', 'Monthly transit pass': 'Transit',
  'Streaming subscription': 'Streaming', 'Restaurant dinner': 'Dinner', 'Internet bill': 'Internet',
  'Video game': 'Game', 'Electric bill': 'Power', 'Coffee shop': 'Coffee', 'Home supplies': 'Supplies',
  'Water bill': 'Water', 'Lunch takeout': 'Lunch', 'Concert tickets': 'Concert', 'Movie tickets': 'Movies',
  'Personal care': 'Care',
}));

// Choose the largest slips that fit the whole month. Changing the day never changes the grid.
function fitPapers(wall: HTMLElement, count: number) {
  const { clientWidth: width, clientHeight: height } = wall;
  let bestScore = 0;
  let columns = 1;
  for (let n = 1; n <= count; n++) {
    const rows = Math.ceil(count / n);
    const side = Math.min(width / n, height / rows);
    // Prefer full rows when both layouts give the bills about the same space.
    const score = side * count / (n * rows);
    if (score > bestScore) {
      columns = n;
      bestScore = score;
    }
  }
  const rows = Math.ceil(count / columns);
  const best = Math.min(width / columns, height / rows);
  wall.style.setProperty('--rows', String(rows));
  wall.style.setProperty('--columns', String(columns));
  wall.style.setProperty('--width', Math.min(width / columns, best * 1.32, 300) + 'px');
  wall.style.setProperty('--height', Math.min(height / rows, best * 1.52, 380) + 'px');
}

// Both the button and the document can pause a half-filled receipt. Only
// visible, running time counts toward the day's duration and the overall cap.
function animate(draw: (elapsed: number) => boolean, deadline: React.MutableRefObject<number>) {
  let frame: number;
  let start = performance.now();
  let stoppedAt: number | null = start;
  let paused = false;

  function tick(now: number) {
    if (draw(Math.max(0, now - start))) frame = requestAnimationFrame(tick);
    else dispose();
  }
  function update() {
    const now = performance.now();
    if (paused || document.hidden) {
      if (stoppedAt === null) {
        cancelAnimationFrame(frame);
        stoppedAt = now;
      }
    } else if (stoppedAt !== null) {
      start += now - stoppedAt;
      deadline.current += now - stoppedAt;
      stoppedAt = null;
      frame = requestAnimationFrame(tick);
    }
  }
  function dispose() {
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', update);
  }
  document.addEventListener('visibilitychange', update);
  update();
  return { dispose, pause(value: boolean) { paused = value; update(); } };
}

// Drive the readout and the green edge from the same whole cents, including
// the first frame after a reversal. Only the moving edge needs repainting.
function useLevel(wall: React.RefObject<HTMLDivElement>, props: PaperWallProps) {
  const { items, days, index, onFrame, advance } = props;
  const timings = useMemo(() => dayTimings(days), [days]);
  const deadline = useRef(0);
  const clock = useRef<ReturnType<typeof animate>>();
  const day = days[index];
  const current = useRef({ items, cents: day.gain, full: day.covered, playing: false });

  useLayoutEffect(() => {
    const washes = wall.current!.querySelectorAll<HTMLElement>('.wash');
    const state = current.current;
    const start = advance && !index ? 0 : state.cents;
    const sameBills = state.items === items;
    const interrupted = state.playing && !advance;
    state.items = items;
    state.playing = !!advance;

    function paint(cents: number, initial = false) {
      if (!initial && cents === state.cents) return;
      const previous = state.full;
      let full = Math.min(previous, washes.length);
      while (full > 0 && items[full - 1].before + items[full - 1].cents > cents) full--;
      while (full < washes.length && items[full].before + items[full].cents <= cents) full++;
      const first = initial ? 0 : Math.min(previous, full);
      const end = initial ? washes.length : Math.min(washes.length, Math.max(previous, full) + 1);
      for (let i = first; i < end; i++) {
        const share = coveredShare(items[i], { gain: cents });
        washes[i].style.transform = `scaleY(${share})`;
        washes[i].toggleAttribute('data-full', share === 1);
        washes[i].toggleAttribute('data-almost', cents === day.gain && share >= .85 && share < 1);
      }
      onFrame?.(cents, full);
      state.full = full;
      state.cents = cents;
    }

    if (!advance && (interrupted || !sameBills || start === day.gain || !window.matchMedia?.(motionQuery).matches)) {
      return paint(day.gain, true);
    }
    if (advance && !index) deadline.current = performance.now() + playbackLimit;
    const { duration, move } = advance ? timings[index] : { duration: 300, move: 300 };
    const arrivals = advance ? day.arrived - (days[index - 1]?.arrived ?? 0) : 0;
    const sheets = arrivals ? Array.from(washes).slice(-arrivals).map(w => w.parentElement!) : [];
    const landing = arrivals ? Math.min(150, move * .35) : 0;
    const fill = move - landing;
    paint(start, true);
    function draw(elapsed: number) {
      if (advance && performance.now() >= deadline.current) {
        advance(true);
        return false;
      }
      if (elapsed < landing) {
        for (const sheet of sheets) sheet.style.translate = `0 ${-6 * (1 - elapsed / landing)}px`;
      } else {
        for (const sheet of sheets) sheet.style.removeProperty('translate');
        const t = Math.min(1, (elapsed - landing) / fill);
        const fraction = advance && day.gain < start ? t * t * (3 - 2 * t) : t;
        paint(Math.round(start + (day.gain - start) * fraction));
      }
      if (elapsed < duration) return true;
      advance?.(false);
      return false;
    }
    if (landing) draw(0);
    clock.current = animate(draw, deadline);
    return () => {
      clock.current?.dispose();
      clock.current = undefined;
      for (const sheet of sheets) sheet.style.removeProperty('translate');
    };
  }, [items, days, index, day, timings, wall, onFrame, advance]);

  useLayoutEffect(() => {
    clock.current?.pause(!!props.paused);
  }, [props.paused, items, index, advance]);
}

const PaperWall = (props: PaperWallProps) => {
  const { items, days, index } = props;
  const wall = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = wall.current!;
    const fit = () => fitPapers(node, items.length);
    fit();
    if (!window.ResizeObserver) return;
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [items.length]);

  const day = days[index];
  useLevel(wall, props);

  return (
    <div className="paper-wall" ref={wall} role="group" aria-label="Expenses, oldest first">
      {items.slice(0, day.arrived).map(item => {
        const { expense } = item;
        const amount = formatCurrency(expense.amount);
        const since = coveredSince(item, days, index);
        const percent = coveredPercent(item, day);
        const status = since ? `covered since ${shortDay(since)}` : percent ? `${percent}% covered` : 'not covered';
        return (
          <div key={expense.id} className="paper" role="img"
            aria-label={`${shortDay(expense.date)} ${expense.description} ${amount}, ${status}`}
            style={{ '--digits': amount.length } as CSSProperties}>
            <div className="paper-sheet">
              <div className="wash" />
              <Engraving expense={expense} />
              <span className="paper-name">{shortNames.get(expense.description) ?? expense.description}</span>
              <b className="paper-amount">{amount}</b>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PaperWall;
