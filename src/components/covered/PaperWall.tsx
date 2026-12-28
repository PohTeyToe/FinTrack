import { memo, CSSProperties, ReactNode, useState } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { shortDay } from '../../utils/shortDay';
import { Stamp } from '../common';
import { Engraving } from './Engraving';

interface PaperWallProps {
  items: MonthItem[];
  children?: ReactNode;
  days: MonthDay[];
  index: number;
  picked: string | null;
  showBills: () => void;
  onPick: (id: string) => void;
}

const Paper = memo(({ item, slot, here, share, percent, since, picked, onPick }: {
  item: MonthItem;
  slot: number;
  here: boolean;
  share: number;
  percent: number;
  since: string | null;
  picked: boolean;
  onPick: (id: string) => void;
}) => {
  const { expense } = item;
  const amount = formatCurrency(expense.amount);
  const status = !here ? 'Still to come' : since ? `covered since ${shortDay(since)}` : share > 0 ? `${percent}% covered` : 'not covered';
  const hidden = slot < -1 || slot > 1;
  return (
    <button
      type="button" data-bill={expense.id} data-slot={slot} aria-hidden={hidden} tabIndex={hidden ? -1 : 0}
      aria-pressed={picked} onClick={() => onPick(expense.id)}
      className={`paper tone-${expense.category}${since ? ' is-covered' : ''}`}
    >
      <span className="paper-face">
        <span className="paper-sheet">
          <span className="wash" style={{ transform: `scaleY(${share})` }} />
          <span className="paper-date">{shortDay(expense.date)}</span>
          <Engraving expense={expense} />
          <span className="paper-name">{expense.description}</span>
          <b className="paper-amount" style={{ '--digits': amount.length } as CSSProperties}>{amount}</b>
          <strong className="paper-part">{!here || (share > 0 && !since) ? status : <span className="sr-only">{status}</span>}</strong>
        </span>
        <Stamp />
      </span>
    </button>
  );
});

/** Keep the same sheet mounted as it moves between the open bills and the stack. */
const PaperWall = ({ items, days, index, picked, onPick, showBills, children }: PaperWallProps) => {
  const day = days[index];
  const open = day.arrived - day.covered;
  // Keep the last grabbed sheet mounted through release, even beyond a long list's window.
  const [grabbed, setGrabbed] = useState<string>();
  const windowed = items.length > 32;
  return (
    <div className="paper-wall" data-open={Math.min(2, open)} data-stack={Math.min(day.covered, 3)}
      role="group" aria-label="Bills, oldest first"
      onPointerDownCapture={windowed ? event => {
        if (event.isPrimary) setGrabbed((event.target as HTMLElement).closest<HTMLElement>('.paper')?.dataset.bill);
      } : undefined}>
      {children}
      <div className="backing is-covered" aria-hidden="true" />
      {items.map((item, i) => {
        if (windowed && (i < day.covered - 4 || i >= day.covered + 4) && item.expense.id !== grabbed) return null;
        const slot = Math.max(-3, Math.min(2, i - day.covered));
        const here = i < day.arrived;
        return (
          <Paper key={item.expense.id} item={item} here={here} slot={here ? slot : 2}
            share={here ? coveredShare(item, day) : 0} percent={here ? coveredPercent(item, day) : 0}
            since={here ? coveredSince(item, days, index) : null}
            picked={picked === item.expense.id} onPick={onPick} />
        );
      })}
      {open > 2 && <button className="extra" onClick={showBills}>+{open - 2} open</button>}
    </div>
  );
};

export default PaperWall;
