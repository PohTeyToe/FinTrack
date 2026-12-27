import { memo, RefObject, useLayoutEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Close } from '../../data/sampleData';
import { Expense } from '../../types';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { coveredPercent, coveredShare, coveredSince, MonthDay, MonthItem } from '../../utils/coverage';
import { packInOrder } from '../../utils/pack';
import { shortDay } from '../../utils/shortDay';
import { BAND } from '../../hooks/usePinned';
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

  // The percentage stands on the white part or on the colored one, never across the edge between them
  const ink = share * w;
  const taken = h < 62 ? 14 + amount.length * Math.max(13, amountSize) * 0.45 : 0;
  const full = `${percent}% covered`;
  const [part, right] =
    w - ink > 90 ? [full, 9]
    : ink - taken > 96 ? [full, w - ink + 8]
    : w - ink > 48 ? [`${percent}%`, 9]
    : ink - taken > 44 ? [`${percent}%`, w - ink + 8]
    : ['', 0];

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
        {!since && share > 0 && part && <span className="paper-part" style={{ right }}>{part}</span>}
        {since && (stamp >= DATED_STAMP || small ? <Stamp since={since} width={stamp} /> : <Tick />)}
      </span>
      {!here && <span className="paper-due">{shortDay(expense.date)}</span>}
    </button>
  );
});
Paper.displayName = 'Paper';

interface LossSlipProps {
  day: MonthDay;
  height: number;
  /** Width of the wall */
  width: number;
  base: Close | null;
}

/** A loss is one more paper, and it stands in front of every other one */
const LossSlip = ({ day, height, width, base }: LossSlipProps) => {
  const narrow = width < NARROW;
  const lost = formatCurrency(-day.gain / 100);
  const toGo = formatCurrency((day.spent - day.gain) / 100);
  const parts = Object.entries(day.close?.worth ?? {})
    .map(([symbol, cents]) => ({ symbol, cents: cents - (base?.worth[symbol] ?? cents) }))
    .sort((a, b) => a.cents - b.cents);

  const isDeep = height >= (narrow ? 164 : 180);
  // On a phone the stamp stands beside the list of stocks, or under it where that is too narrow
  const isBeside = width - 44 > 150 + (toGo.length + 6) * 11;
  const left = height - (isBeside ? 176 : 222);
  const rows = narrow ? Math.floor(left / 23) : 6;
  const rest = parts.slice(rows - 1);
  // The rows always add up to the loss: what does not fit is summed in the last one
  const listed = parts.length > rows
    ? [...parts.slice(0, rows - 1), { symbol: `${rest.length} others`, cents: rest.reduce((sum, { cents }) => sum + cents, 0) }]
    : parts;

  // Room for the figure: beside a phone's edges, or above the other lines of the slip
  const fits = (width - 44) / (lost.length * 0.66);
  const size = narrow
    ? (isDeep ? Math.min(46, fits) : 21)
    : (isDeep ? Math.min(76, height - 138) : Math.min(width < 900 ? 28 : 40, 20 + (height - 60) * 0.2));

  return (
    <div className={`loss-slip ${isDeep ? 'is-deep' : ''}`} style={{ height: height - GAP }}>
      <p className="loss-line">
        Your stocks are down <b style={{ fontSize: size }}>{lost}</b>
        {base && ` since ${shortDay(base.date)}`}.
      </p>
      {(narrow ? isDeep && height >= 210 : isDeep || width > 1100) && (
        <p className="loss-why">They have to win that back before they cover anything.</p>
      )}
      <div className="loss-foot">
        {isDeep && rows >= 2 && parts.length > 0 && (
          <ul className="loss-parts" aria-label="Change by stock">
            {listed.map(({ symbol, cents }) => <li key={symbol}><span>{symbol}</span> <b>{formatChange(cents / 100)}</b></li>)}
          </ul>
        )}
        <span className="loss-stamp" aria-hidden="true">{toGo} to go</span>
      </div>
    </div>
  );
};

/** On a phone: the height between the top of the wall and the pinned chart, before any scrolling */
const useVisible = (wall: RefObject<HTMLElement>, key: unknown) => {
  const [visible, setVisible] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const element = wall.current;
      const card = element?.closest('section')?.querySelector<HTMLElement>('.hero-card');
      if (!element || !card) return;
      const top = element.getBoundingClientRect().top + window.scrollY;
      const pinned = card.offsetHeight ? card.offsetHeight + 8 : card.querySelector<HTMLElement>('.strip')!.offsetHeight;
      setVisible(Math.round(document.documentElement.clientHeight - pinned - top));
    };
    measure();
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    return () => window.removeEventListener('resize', measure);
  }, [wall, key]);
  return visible;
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
  const visible = useVisible(ref, `${items.length} ${room.width} ${days[0].date}`);
  const height = narrow && visible > 0 ? Math.max(visible, 100) : room.height;
  const least = narrow ? 104 : 66;

  // A month that ends in a loss keeps room for it from the start, so its papers all fit on the last day
  const ending = days[days.length - 1].gain;
  const kept = ending < 0 ? Math.round(Math.max(least, Math.min(height * 0.4, (height * -ending) / (total - ending)))) : 0;
  const wall = useMemo(
    () => packInOrder(items.map(({ cents }) => cents), room.width, height - kept, BAND),
    [items, room.width, height, kept]
  );
  const day = days[index];

  // On the scale of the papers, within reason
  const scale = (wall.height * wall.width) / total / room.width;
  let lossHeight = day.gain < 0 ? Math.round(Math.max(least, Math.min(340, scale * -day.gain))) : 0;
  if (lossHeight && wall.row) {
    // Up to the next whole row, so that whole papers fill the screen under it as well
    const free = height - BAND;
    const rows = Math.floor((free - lossHeight) / wall.row);
    lossHeight = Math.round(Math.max(least, rows > 0 ? free - rows * wall.row : free));
  }
  // A nearly empty month keeps the free part of the table for the next paper
  const alone = narrow && items.length === 1;
  const spare = alone ? room.width / 2 : room.width - wall.width;

  return (
    <div className="paper-wall" style={{ height: wall.height + Math.max(lossHeight, kept) }} role="group" aria-label="Expenses, oldest first">
      <div ref={ref} className="paper-room" />
      {lossHeight > 0 && <LossSlip day={day} height={lossHeight} width={room.width} base={base} />}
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
