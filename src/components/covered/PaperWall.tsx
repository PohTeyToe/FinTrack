import { CSSProperties, useLayoutEffect, useRef } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { shortDay } from '../../utils/shortDay';
import { Engraving } from './Engraving';
import { motionQuery } from './useMonthPlayback';

interface PaperWallProps {
  count: React.RefObject<HTMLSpanElement>;
  items: MonthItem[];
  days: MonthDay[];
  index: number;
  advance?: () => void;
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

// Count only visible time. Resume a half-filled receipt where the tab left it.
function animate(draw: (elapsed: number) => boolean) {
  let frame: number;
  let elapsed = 0;
  let start = performance.now();

  function tick(now: number) {
    if (draw(elapsed + Math.max(0, now - start))) frame = requestAnimationFrame(tick);
    else document.removeEventListener('visibilitychange', visibility);
  }
  function visibility() {
    cancelAnimationFrame(frame);
    if (document.hidden) {
      elapsed += performance.now() - start;
    } else {
      start = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  if (!document.hidden) frame = requestAnimationFrame(tick);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', visibility);
  };
}

// The level counts full bills plus the fraction of the next one. On each frame,
// update only the papers crossed since the previous frame.
function useLevel(wall: React.RefObject<HTMLDivElement>, { items, days, index, count, advance }: PaperWallProps) {
  const day = days[index];
  const target = day.covered + (day.covered < day.arrived ? coveredShare(items[day.covered], day) : 0);
  const current = useRef({ items, level: target, playing: false });

  useLayoutEffect(() => {
    const washes = wall.current!.querySelectorAll<HTMLElement>('.wash');
    const start = advance && !index ? 0 : Math.min(current.current.level, washes.length);
    const sameBills = current.current.items === items;
    const interrupted = current.current.playing && !advance;
    current.current.items = items;
    current.current.playing = !!advance;

    function paint(level: number, initial = false) {
      const previous = current.current.level;
      const first = initial ? 0 : Math.floor(Math.min(previous, level));
      const end = initial ? washes.length : Math.min(washes.length, Math.ceil(Math.max(previous, level)));
      for (let i = first; i < end; i++) {
        const share = Math.max(0, Math.min(1, level - i));
        washes[i].style.transform = `scaleY(${share})`;
        washes[i].toggleAttribute('data-full', share === 1);
        washes[i].toggleAttribute('data-almost', level === target && share >= .85 && share < 1);
      }
      // Paint the number in the same frame as the ticks, even on a reversal.
      const full = String(Math.floor(level));
      if (count.current && count.current.textContent !== full) count.current.textContent = full;
      current.current.level = level;
    }

    if (!advance && (interrupted || !sameBills || start === target || !window.matchMedia?.(motionQuery).matches)) {
      return paint(target, true);
    }
    // One clock per day. Settle new paper first, then fill, then move the date.
    // Very short months don't need five seconds.
    const duration = advance ? (index ? Math.min(400, 4450 / (days.length - 1)) : 360) : 300;
    const arrivals = advance ? day.arrived - (days[index - 1]?.arrived ?? 0) : 0;
    const sheets = arrivals ? Array.from(washes).slice(-arrivals).map(w => w.parentElement!) : [];
    const landing = arrivals ? Math.min(90, duration * .32) : 0;
    const fill = advance ? duration * .9 - landing : duration;
    paint(start, true);
    function draw(elapsed: number) {
      if (elapsed < landing) {
        for (const sheet of sheets) sheet.style.translate = `0 ${-6 * (1 - elapsed / landing)}px`;
      } else {
        for (const sheet of sheets) sheet.style.removeProperty('translate');
        const fraction = Math.min(1, (elapsed - landing) / fill);
        paint(fraction === 1 ? target : start + (target - start) * fraction);
      }
      if (elapsed < duration) return true;
      advance?.();
      return false;
    }
    if (landing) draw(0);
    const cancel = animate(draw);
    return () => {
      cancel();
      for (const sheet of sheets) sheet.style.removeProperty('translate');
    };
  }, [items, days, index, target, day.arrived, wall, count, advance]);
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
    <div className="paper-wall" ref={wall} role="group" aria-label="Bills, oldest first">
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
