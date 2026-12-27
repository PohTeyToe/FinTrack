import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Close } from '../../data/sampleData';
import { Expense } from '../../types';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { packInOrder } from '../../utils/pack';
import { shortDay } from '../../utils/shortDay';
import { useSize } from '../../hooks/useSize';
import { DATED_STAMP, Stamp } from '../common';

const GAP = 6;
const NARROW = 700;

const Tick = () => (
  <svg className="tick" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d="M2.5 8.5l3.6 3.8 7.4-8.6" fill="none" stroke="currentColor" strokeWidth="2.8" />
  </svg>
);

interface PaperProps {
  expense: Expense;
  x: number;
  y: number;
  w: number;
  h: number;
  here: boolean;
  /** How much of it the gain reaches, from 0 to 1, and in whole percent */
  share: number;
  percent: number;
  since: string | null;
  picked: boolean;
  onPick: (id: string) => void;
}

// Kept from drawing again unless its own state changes: a drag touches a few papers, not all of them
const Paper = memo(({ expense, x, y, w, h, here, share, percent, since, picked, onPick }: PaperProps) => {
  const amount = formatCurrency(expense.amount);
  const amountSize = Math.min(46, w * 0.22, h * 0.3, Math.sqrt(w * h) * 0.17, (w - 24) / (amount.length * 0.45));

  // Under the text on a tall paper, beside it on a wide one
  const nameWidth = expense.description.length * 6;
  const under = Math.min(122, w * 0.68, (h - 62) * 1.7);
  const beside = Math.min(122, (h - 22) * 2, w - 30 - Math.max(nameWidth, amount.length * amountSize * 0.5));
  const stamp = Math.max(under, beside);
  const small = (w > 98 && h > 84) || w > 90 + nameWidth;

  const status = !here
    ? 'not here yet'
    : since ? `covered since ${shortDay(since)}`
    : share > 0 ? `${percent}% covered` : 'not covered';
  const size = `${h < 62 ? 'is-small' : ''} ${h > 120 ? 'is-tall' : ''} ${w > 130 && h > 70 ? 'has-hole' : ''}`;

  return (
    <button
      type="button"
      onClick={() => onPick(expense.id)}
      aria-pressed={picked}
      aria-label={`${expense.description}, ${amount}, ${shortDay(expense.date)}, ${status}`}
      className={`paper tone-${expense.category} ${here ? 'is-here' : ''} ${since ? 'is-covered' : ''} ${size}`}
      style={{ left: x, top: y, width: w, height: h }}
    >
      <span className="paper-sheet">
        <span className="paper-ink" style={{ clipPath: `inset(0 ${(1 - share) * 100}% 0 0)` }} />
        <span className="paper-text">
          <span data-text>
            <span className="paper-name">{expense.description}</span>
            <span className="paper-amount" style={{ fontSize: Math.max(Math.min(15, (w - 24) / (amount.length * 0.45)), amountSize) }}>{amount}</span>
          </span>
          {h > 130 && <span className="paper-date">{shortDay(expense.date)}</span>}
        </span>
        {!since && share > 0 && <span className="paper-part">{percent}%{w > 150 && ' covered'}</span>}
        {since && (stamp >= DATED_STAMP || small ? <Stamp since={since} width={stamp} /> : <Tick />)}
      </span>
      {!here && <span className="paper-due">{shortDay(expense.date)}</span>}
    </button>
  );
});
Paper.displayName = 'Paper';

/** A loss is one more paper, and it stands in front of every other one */
const LossSlip = ({ day, height, base, narrow }: { day: MonthDay; height: number; base: Close | null; narrow: boolean }) => {
  const all = Object.entries(day.close?.worth ?? {})
    .map(([symbol, cents]) => ({ symbol, cents: cents - (base?.worth[symbol] ?? cents) }))
    .sort((a, b) => a.cents - b.cents);
  // The rows always add up to the loss: what does not fit is summed in the last one
  const rows = narrow ? Math.max(2, Math.floor((height - 200) / 23)) : 6;
  const rest = all.slice(rows - 1);
  const parts = all.length > rows
    ? [...all.slice(0, rows - 1), { symbol: `${rest.length} others`, cents: rest.reduce((sum, { cents }) => sum + cents, 0) }]
    : all;

  return (
    <div className={`loss-slip ${height > (narrow ? 130 : 100) ? 'is-deep' : ''}`} style={{ height: height - GAP }}>
      <p className="loss-line">
        Your stocks are down{' '}
        <b style={{ fontSize: narrow ? (height > 130 ? 46 : 22) : Math.min(76, 20 + Math.max(0, height - 60) * 0.3) }}>
          {formatCurrency(-day.gain / 100)}
        </b>
        {base && ` since ${shortDay(base.date)}`}.
      </p>
      <p className="loss-why">They have to win that back before they cover anything.</p>
      {height > (narrow ? 245 : 170) && parts.length > 0 && (
        <ul className="loss-parts" aria-label="Change by stock">
          {parts.map(({ symbol, cents }) => <li key={symbol}><span>{symbol}</span> <b>{formatChange(cents / 100)}</b></li>)}
        </ul>
      )}
      <span className="loss-stamp" aria-hidden="true">{formatCurrency((day.spent - day.gain) / 100)} to go</span>
    </div>
  );
};

interface PaperWallProps {
  items: MonthItem[];
  days: MonthDay[];
  index: number;
  base: Close | null;
  picked: string | null;
  onPick: (id: string) => void;
}

/** One paper per expense, sized by its amount and laid out by date; the stock gain colors them in */
const PaperWall = ({ items, days, index, base, picked, onPick }: PaperWallProps) => {
  const [ref, room] = useSize<HTMLDivElement>({ width: 1286, height: 420 });
  const narrow = room.width < NARROW;
  const total = items.reduce((sum, { cents }) => sum + cents, 0);
  const least = narrow ? 98 : 66;

  // A month that ends in a loss keeps room for it from the start, so its papers all fit on the last day
  const ending = days[days.length - 1].gain;
  const kept = ending < 0 ? Math.round(Math.max(least, Math.min(room.height * 0.4, (room.height * -ending) / (total - ending)))) : 0;
  const wall = useMemo(
    () => packInOrder(items.map(({ cents }) => cents), room.width, room.height - kept),
    [items, room.width, room.height, kept]
  );
  const day = days[index];

  // On the scale of the papers, within reason
  const lossHeight = day.gain < 0
    ? Math.round(Math.max(least, Math.min(340, (wall.height * wall.width * -day.gain) / total / room.width)))
    : 0;
  // A nearly empty month keeps the free part of the table for the next paper
  const alone = narrow && items.length === 1;
  const spare = alone ? room.width / 2 : room.width - wall.width;

  return (
    <div className="paper-wall" style={{ height: wall.height + Math.max(lossHeight, kept) }} role="group" aria-label="Expenses, oldest first">
      <div ref={ref} className="paper-room" />
      {lossHeight > 0 && <LossSlip day={day} height={lossHeight} base={base} narrow={narrow} />}
      <div className="paper-rows" style={{ transform: `translateY(${lossHeight}px)` }}>
        {items.map((item, i) => {
          const box = wall.boxes[i];
          const here = item.expense.date <= day.date;
          return (
            <Paper
              key={item.expense.id}
              expense={item.expense}
              x={box.x + GAP / 2}
              y={box.y + GAP / 2}
              w={box.w - GAP}
              h={box.h - GAP}
              here={here}
              share={here ? coveredShare(item, day) : 0}
              percent={here ? coveredPercent(item, day) : 0}
              since={here ? coveredSince(item, days, index) : null}
              picked={picked === item.expense.id}
              onPick={onPick}
            />
          );
        })}
        {(alone || spare > 200) && (
          <Link
            to={`/spending?month=${day.date.slice(0, 7)}`}
            className="paper-more"
            style={{ left: room.width - spare + GAP / 2, height: wall.height - GAP }}
          >
            Room for more. Add an expense →
          </Link>
        )}
      </div>
    </div>
  );
};

export default PaperWall;
