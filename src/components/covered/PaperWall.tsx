import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Expense } from '../../types';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { Close } from '../../data/sampleData';
import { coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { packInOrder } from '../../utils/pack';
import { shortDay } from '../../utils/shortDay';
import { useSize } from '../../hooks/useSize';

const GAP = 6;

const Stamp = ({ since, width }: { since: string; width: number }) => (
  <svg className="stamp" viewBox="0 0 150 72" width={width} height={width * 0.48} aria-hidden="true">
    <g mask="url(#stamp-wear)">
      <rect x="4" y="4" width="142" height="64" rx="8" fill="none" stroke="currentColor" strokeWidth="6" />
      <text x="75" y="40" textAnchor="middle" textLength="120" lengthAdjust="spacingAndGlyphs" className="stamp-word">COVERED</text>
      <text x="75" y="59" textAnchor="middle" className="stamp-day">{shortDay(since).toUpperCase()}</text>
    </g>
  </svg>
);

// For a paper with one line to spare
const SmallStamp = () => (
  <svg className="stamp is-small-stamp" viewBox="0 0 100 34" width={66} height={22.4} aria-hidden="true">
    <rect x="2.5" y="2.5" width="95" height="29" rx="6" fill="none" stroke="currentColor" strokeWidth="5" />
    <text x="50" y="25" textAnchor="middle" textLength="80" lengthAdjust="spacingAndGlyphs" className="stamp-word">COVERED</text>
  </svg>
);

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
  /** How much of it the gain reaches, from 0 to 1 */
  share: number;
  since: string | null;
  picked: boolean;
  onPick: (id: string) => void;
}

// Kept from drawing again unless its own state changes: a drag touches a few papers, not all of them
const Paper = memo(({ expense, x, y, w, h, here, share, since, picked, onPick }: PaperProps) => {
  const amountSize = Math.max(15, Math.min(46, w * 0.22, h * 0.3, Math.sqrt(w * h) * 0.17));
  // Under the text on a tall paper, beside the amount on a wide one
  const below = Math.min(122, w * 0.66, (h - 62) * 1.75);
  const besideName = 24 + expense.description.length * 6.4 + w * 0.42 < w;
  const beside = w > 150 ? Math.min(w * 0.42, 96, (h - (besideName ? 22 : 40)) * 2) : 0;
  const stampWidth = Math.max(below, beside);
  const status = !here
    ? 'not here yet'
    : since ? `covered since ${shortDay(since)}`
    : share > 0 ? `${Math.floor(share * 100)}% covered` : 'not covered';
  const size = `${h < 62 ? 'is-small' : ''} ${h > 120 ? 'is-tall' : ''} ${w > 130 && h > 70 ? 'has-hole' : ''}`;

  return (
    <button
      type="button"
      onClick={() => onPick(expense.id)}
      aria-pressed={picked}
      aria-label={`${expense.description}, ${formatCurrency(expense.amount)}, ${shortDay(expense.date)}, ${status}`}
      className={`paper tone-${expense.category} ${here ? 'is-here' : ''} ${since ? 'is-covered' : ''} ${size}`}
      style={{ left: x, top: y, width: w, height: h }}
    >
      <span className="paper-sheet">
        <span className="paper-ink" style={{ clipPath: `inset(0 ${(1 - share) * 100}% 0 0)` }} />
        <span className="paper-text">
          <span className="paper-name">{expense.description}</span>
          <span className="paper-amount" style={{ fontSize: amountSize }}>{formatCurrency(expense.amount)}</span>
          {h > 130 && <span className="paper-date">{shortDay(expense.date)}</span>}
        </span>
        {share > 0 && share < 1 && h > 60 && <span className="paper-part">{Math.floor(share * 100)}% covered</span>}
        {since && (stampWidth > 62 ? <Stamp since={since} width={stampWidth} /> : w > 80 + expense.description.length * 5.8 && w > 150 ? <SmallStamp /> : <Tick />)}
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
      <b style={{ fontSize: narrow ? (height > 130 ? 46 : 22) : Math.min(76, 20 + Math.max(0, height - 60) * 0.3) }}>{formatCurrency(-day.gain / 100)}</b>
      {base && ` since ${shortDay(base.date)}`}.
    </p>
    <p className="loss-why">They have to win that back before they cover anything.</p>
    {height > (narrow ? 245 : 170) && parts.length > 0 && (
      <ul className="loss-parts" aria-label="Change by stock">
        {parts.map(({ symbol, cents }) => <li key={symbol}><span>{symbol}</span> <b>{formatChange(cents / 100)}</b></li>)}
      </ul>
    )}
    <span className="loss-stamp" aria-hidden="true">Short {formatCurrency((day.spent - day.gain) / 100)}</span>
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
  const wall = useMemo(
    () => packInOrder(items.map(({ cents }) => cents), room.width, room.height),
    [items, room.width, room.height]
  );
  const day = days[index];

  // On the scale of the papers, within reason
  const total = items.reduce((sum, { cents }) => sum + cents, 0);
  const lossHeight = day.gain < 0
    ? Math.round(Math.max(room.width < 700 ? 98 : 66, Math.min(340, (wall.height * wall.width * -day.gain) / total / room.width)))
    : 0;
  // A nearly empty month keeps the free part of the table for the next paper
  const alone = room.width < 700 && items.length === 1;
  const spare = alone ? room.width / 2 : room.width - wall.width;

  return (
    <div className="paper-wall" style={{ height: wall.height + lossHeight }} role="group" aria-label="Expenses, oldest first">
      <div ref={ref} className="paper-room" />
      {/* Specks where the stamp's rubber missed */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <mask id="stamp-wear" maskUnits="userSpaceOnUse" x="0" y="0" width="150" height="72">
          <rect width="150" height="72" fill="#fff" />
          {Array.from({ length: 46 }, (_, i) => (
            <circle key={i} cx={(i * 47.3) % 150} cy={(i * 29.7) % 72} r={0.5 + ((i * 7) % 5) * 0.25} fill="#000" />
          ))}
        </mask>
      </svg>
      {lossHeight > 0 && <LossSlip day={day} height={lossHeight} base={base} narrow={room.width < 700} />}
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
              since={here ? coveredSince(item, days, index) : null}
              picked={picked === item.expense.id}
              onPick={onPick}
            />
          );
        })}
        {(alone || spare > 200) && (
          <Link to="/spending" className="paper-more" style={{ left: room.width - spare + GAP / 2, height: wall.height - GAP }}>
            Room for more. Add an expense →
          </Link>
        )}
      </div>
    </div>
  );
};

export default PaperWall;
