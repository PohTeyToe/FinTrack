import { CSSProperties, useLayoutEffect, useRef } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { shortDay } from '../../utils/shortDay';
import { Engraving } from './Engraving';

interface PaperWallProps {
  items: MonthItem[];
  days: MonthDay[];
  index: number;
}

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
  wall.style.setProperty('--columns', String(columns));
  wall.style.setProperty('--width', Math.min(width / columns, best * 1.12, 300) + 'px');
  wall.style.setProperty('--height', Math.min(height / rows, best * 1.52, 380) + 'px');
}

// The level counts full bills plus the fraction of the next one. On each frame,
// update only the papers crossed since the previous frame.
function useLevel(wall: React.RefObject<HTMLDivElement>, items: MonthItem[], day: MonthDay) {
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
      }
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
  }, [items, target, day.arrived, wall]);
}

const PaperWall = ({ items, days, index }: PaperWallProps) => {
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
  useLevel(wall, items, day);

  return (
    <div className="paper-wall" ref={wall} role="group" aria-label="Bills, oldest first">
      {items.map((item, i) => {
        const { expense } = item;
        const amount = formatCurrency(expense.amount);
        const since = coveredSince(item, days, index);
        const percent = coveredPercent(item, day);
        const status = since ? `covered since ${shortDay(since)}` : percent ? `${percent}% covered` : 'not covered';
        const upcoming = i >= day.arrived;
        return (
          <div key={expense.id} className={`paper tone-${expense.category}`} data-future={upcoming || undefined}
            role="img" aria-hidden={upcoming || undefined}
            aria-label={upcoming ? undefined : `${shortDay(expense.date)} ${expense.description} ${amount}, ${status}`}
            style={{ '--digits': amount.length } as CSSProperties}>
            <div className="paper-sheet">
              {!upcoming && <>
                <div className="wash" />
                <Engraving expense={expense} />
                <span className="paper-name">{expense.description}</span>
                <b className="paper-amount">{amount}</b>
              </>}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PaperWall;
