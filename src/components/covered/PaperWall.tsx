import { CSSProperties, useLayoutEffect, useRef } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { shortDay } from '../../utils/shortDay';
import { Engraving } from './Engraving';

interface PaperWallProps {
  count: React.RefObject<HTMLSpanElement>;
  items: MonthItem[];
  days: MonthDay[];
  index: number;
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

// The level counts full bills plus the fraction of the next one. On each frame,
// update only the papers crossed since the previous frame.
function useLevel(wall: React.RefObject<HTMLDivElement>, items: MonthItem[], day: MonthDay, count: PaperWallProps['count']) {
  const target = day.covered + (day.covered < day.arrived ? coveredShare(items[day.covered], day) : 0);
  const current = useRef({ items, level: target });

  useLayoutEffect(() => {
    const washes = wall.current!.querySelectorAll<HTMLElement>('.wash');
    const start = Math.min(current.current.level, washes.length);
    const sameBills = current.current.items === items;
    current.current.items = items;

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

    if (!sameBills || start === target || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
      return paint(target, true);
    }
    // Restart from the visible edge when the hand changes direction.
    paint(start, true);
    const began = performance.now();
    function advance(now: number) {
      const fraction = Math.max(0, Math.min(1, (now - began) / 300));
      paint(fraction === 1 ? target : start + (target - start) * fraction);
      if (fraction < 1) frame = requestAnimationFrame(advance);
    }
    let frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [items, target, day.arrived, wall, count]);
}

const PaperWall = ({ items, days, index, count }: PaperWallProps) => {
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
  useLevel(wall, items, day, count);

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
