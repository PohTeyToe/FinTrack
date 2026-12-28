import { CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { shortDay } from '../../utils/shortDay';
import { Stamp } from '../common';
import { Engraving } from './Engraving';

interface PaperWallProps {
  items: MonthItem[];
  days: MonthDay[];
  index: number;
}

// Play the same sequence either way. Only a change to the date can start one.
interface Transfer {
  bill: number;
  direction: 1 | -1;
  fewer: MonthDay;
  more: MonthDay;
}

const TRANSFER_MS = 580;

function useTransfers(days: MonthDay[], index: number) {
  const previous = useRef({ days, index, time: -Infinity, interval: Infinity });
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [quick, setQuick] = useState<'stamp' | 'skip' | undefined>();

  useLayoutEffect(() => {
    const last = previous.current;
    const now = performance.now();
    const day = days[index];
    const from = last.days[last.index];
    const sameMonth = last.days === days;
    const count = day.covered - from.covered;
    const interval = sameMonth ? now - last.time : Infinity;
    previous.current = { days, index, time: sameMonth && index !== last.index ? now : -Infinity, interval };
    const quick = interval < TRANSFER_MS || Math.abs(index - last.index) > 1;
    setQuick(sameMonth && quick ? (count > 0 ? 'stamp' : 'skip') : undefined);
    // Never queue work behind a fast hand, or show a bill before it arrived.
    if (!sameMonth || !count || quick || Math.abs(count) > 3 ||
        Math.max(day.covered, from.covered) > day.arrived ||
        !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
      setTransfer(null);
      return;
    }
    // A pause mid-drag needn't mean there is time for a whole day's stamps.
    const single = Math.min(interval, last.interval) < Math.abs(count) * TRANSFER_MS;
    setTransfer(count > 0
      ? { bill: single ? day.covered - 1 : from.covered, direction: 1, fewer: from, more: day }
      : { bill: single ? day.covered : from.covered - 1, direction: -1, fewer: day, more: from });
  }, [days, index]);

  function next() {
    setTransfer(turn => {
      if (!turn) return null;
      const bill = turn.bill + turn.direction;
      return bill < turn.fewer.covered || bill >= turn.more.covered ? null : { ...turn, bill };
    });
  }

  return { transfer, quick, next };
}

const PaperWall = ({ items, days, index }: PaperWallProps) => {
  const day = days[index];
  const { transfer, quick, next } = useTransfers(days, index);
  const front = transfer?.bill ?? day.covered;

  return (
    <div className="paper-wall" role="group" aria-label="Bills, oldest first"
      style={{ '--transfer': `${TRANSFER_MS}ms` } as CSSProperties}
      data-turn={transfer && (transfer.direction === 1 ? 'cover' : 'uncover')} data-quick={quick}>
      {[-1, 0, 1].map(slot => {
        const i = front + slot;
        if (i < 0 || i >= day.arrived) return null;
        const item = items[i];
        const { expense } = item;
        const amount = formatCurrency(expense.amount);
        const since = coveredSince(item, days, index);
        const percent = coveredPercent(item, day);
        const status = since ? `covered since ${shortDay(since)}` : percent ? `${percent}% covered` : 'not covered';
        // Only the last bill left open can fill as it arrives. Others wait their turn.
        const arriving = slot === 1 && i === transfer?.more.covered;
        const snapshot = arriving ? transfer.more : transfer?.fewer ?? day;
        const share = slot === -1 ? 1 : coveredShare(item, snapshot);
        return (
          <div key={`${expense.id}-${slot}-${transfer?.direction ?? 'still'}`} className="place" data-place={slot}
            onAnimationEnd={e => { if (e.animationName === 'to-stack') next(); }}>
            <div className={`paper tone-${expense.category}`} data-slot={slot} data-stack={Math.min(front, 3)}
              role="img" aria-label={`${shortDay(expense.date)} ${expense.description} ${amount}, ${status}`}>
              <div className="paper-sheet">
                <div className="wash" style={{ transform: `scaleY(${share})` }} />
                <span className="picture"><Engraving expense={expense} /><Stamp /></span>
                <span className="paper-name">{expense.description}</span>
                <b className="paper-amount" style={{ '--digits': amount.length } as CSSProperties}>{amount}</b>
                <strong className="paper-part">{!transfer && slot === 0 && percent > 0 && `${percent}% covered`}</strong>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PaperWall;
