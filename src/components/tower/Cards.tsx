import { FormEvent, KeyboardEvent, PointerEvent, ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { addExpense, removeExpense, updateExpense } from '../../store/expensesSlice';
import { addHolding, removeHolding, updateHolding } from '../../store/portfolioSlice';
import { quoteOf, SAMPLE_STOCKS } from '../../data/sampleData';
import { useBook, useOwn } from '../../hooks/useOwn';
import { Expense, Holding } from '../../types';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import { bandsOf, payersOf, sum, towerStocks } from '../../utils/tower';
import { useNotice } from '../common';
import { kindOf } from './art';
import { paintOf } from './colours';
import { Scene, Target } from './Scene';

const usd = (cents: number) => formatCurrency(cents / 100);
const MOST_AMOUNT = 100_000;
const MOST_SHARES = 10_000;

/** Lies beside the towers on a wide screen and under them on a phone, never over them */
export const Card = ({ title, note, onClose, onHeight, children }: {
  title: ReactNode; note?: ReactNode; onClose: () => void; onHeight: (height: number) => void; children: ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const card = ref.current!, opener = document.activeElement;
    card.focus({ preventScroll: true });
    const measure = () => onHeight(card.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    return () => {
      observer.disconnect(); onHeight(0);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} role="dialog" aria-labelledby={id} tabIndex={-1} className="tower-card"
      onKeyDown={(event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
      <header>
        <h2 id={id}>{title}</h2>
        {note && <span>{note}</span>}
        <button type="button" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
        </button>
      </header>
      {children}
    </div>
  );
};

/** A number you can type or step, answered while it changes and kept when it is done */
const Stepper = ({ label, value, step, min, max, prefix, onType, onTry, onKeep, onDrop }: {
  label: string; value: number; step: number; min: number; max: number; prefix?: string; onTry: (value: number) => void; onKeep: (value: number) => void;
  /** Typing begins */
  onType?: () => void;
  /** Typing ended without a number to keep: back to what it was before */
  onDrop: (before: number) => void;
}) => {
  const [text, setText] = useState<string | null>(null);
  // Closing in the middle of typing drops what was typed
  const before = useRef<number | null>(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  useEffect(() => () => { if (before.current !== null) drop.current(before.current); }, []);
  const read = (t: string) => { const n = Number(t); return t.trim() && n >= min && n <= max ? n : null; };
  const shown = text ?? (prefix ? value.toFixed(2) : String(value));
  const keep = () => {
    if (text === null) return;
    const next = read(text), was = before.current ?? value;
    setText(null); before.current = null;
    if (next !== null) onKeep(next); else onDrop(was);
  };
  const by = (sign: number) => { setText(null); before.current = null; onKeep(Math.min(max, Number((value + sign * step).toFixed(3)))); };
  return (
    <div className="tower-stepper">
      <button type="button" aria-label={`Less, ${label}`} onClick={() => by(-1)} disabled={value - step < min}>−</button>
      <label>
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input aria-label={label} inputMode="decimal" value={shown} style={{ width: `${Math.max(2, shown.length) + 0.4}ch` }}
          onChange={(event) => { if (before.current === null) { before.current = value; onType?.(); } setText(event.target.value); const next = read(event.target.value); if (next !== null) onTry(next); }}
          onFocus={(event) => event.target.select()} onBlur={keep}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); keep(); } }} />
      </label>
      <button type="button" aria-label={`More, ${label}`} onClick={() => by(1)} disabled={value >= max}>+</button>
    </div>
  );
};

const Chip = ({ symbol, name }: { symbol: string; name: string }) => {
  const { fill, text } = paintOf(symbol);
  return <b className="tower-chip" style={{ background: fill, color: text }}>{name}</b>;
};

const W = 320, H = 74;
/** The month from left to right. Pull along it and the towers go to that day */
const Days = ({ scene, label, from = 1, children }: { scene: Scene; label: string; from?: number; children: ReactNode }) => {
  const days = scene.month.days - from + 1;
  const go = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const day = from - 1 + Math.min(days, Math.max(1, Math.ceil(((event.clientX - box.left) / box.width) * days)));
    if (day !== scene.day) scene.go(scene.month.month, day);
  };
  return (
    <svg className="tower-days" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); go(event); }}
      onPointerMove={(event) => { if (event.buttons) go(event); }}>
      {children}
      {scene.day >= from && <rect x={((scene.day - from) * W) / days} width={W / days} height={H} className="tower-today" />}
    </svg>
  );
};

export const BillCard = ({ scene, expense, onClose, onHeight }: { scene: Scene; expense: Expense; onClose: () => void; onHeight: (h: number) => void }) => {
  const dispatch = useDispatch();
  const announce = useNotice();
  const { stocks } = scene.book, { month } = scene;
  const all = month.bills;
  const bill = all.find((b) => b.id === expense.id);
  if (!bill) return null;
  const cents = scene.centsOf(bill);
  const before = sum(all.slice(0, all.indexOf(bill)).map((b) => scene.centsOf(b)));
  const payers = scene.payers(bill.id);
  const paid = sum(payers.map((p) => p.cents));
  const here = bill.day <= scene.day;
  // Who paid for it on every day since it came
  const history = Array.from({ length: month.days - bill.day + 1 }, (_, k) => {
    const day = bill.day + k;
    const parts = payersOf(bandsOf(stocks.map((s, i) => (scene.out.has(s.symbol) ? 0 : scene.gainAt(i, day)))), before, cents);
    return { day, parts, full: sum(parts.map((p) => p.cents)) === cents };
  });
  let since: number | null = null;
  for (const h of [...history].reverse().filter((d) => d.day <= scene.day)) { if (!h.full) break; since = h.day; }
  const on = (day: number) => shortDay(`${month.month}-${String(day).padStart(2, '0')}`);
  const wide = W / history.length;
  const paying = history.some((h) => h.parts.length > 0);
  // Nobody has paid a cent of it: say what is missing instead of drawing nothing
  const missing = before + cents - Math.max(0, scene.reach());
  return (
    <Card title={bill.what} note={shortDay(bill.date)} onClose={onClose} onHeight={onHeight}>
      <Stepper label="Amount" prefix="$" value={cents / 100} step={cents >= 100_000 ? 100 : cents >= 10_000 ? 10 : cents >= 2_000 ? 5 : 1} min={0.01} max={MOST_AMOUNT}
        onTry={(value) => scene.draft(bill.id, Math.round(value * 100))}
        onDrop={() => scene.draft(bill.id, null)}
        onKeep={(value) => {
          scene.draft(bill.id, null);
          if (Math.round(value * 100) !== bill.cents) announce(`${bill.what} is ${formatCurrency(value)} now.`, () => dispatch(updateExpense({ ...expense, amount: Math.round(value * 100) / 100 })));
        }} />
      {!paying ? (
        <p className="tower-missing">{!stocks.length ? 'No stock pays for it yet. Add one.'
          : <>No stock pays for it yet. <b>{usd(missing)}</b> more would.</>}</p>
      ) : (
        <>
          <ul className="tower-parts" aria-label="Who paid">
            {payers.map((p) => (
              <li key={p.stock}><Chip symbol={stocks[p.stock].symbol} name={stocks[p.stock].name} /><span>{usd(p.cents)}</span></li>
            ))}
            {here && paid < cents && <li><b className="tower-chip is-open">Not paid</b><span>{usd(cents - paid)}</span></li>}
          </ul>
          <Days scene={scene} from={bill.day} label={`Who paid on each day since ${on(bill.day)}`}>
            <rect width={W} height={H} className="tower-unpaid" />
            {history.map(({ day, parts }) => {
              let top = H;
              return parts.map((p) => {
                const height = (p.cents / cents) * H; top -= height;
                return <rect key={`${day}-${p.stock}`} x={(day - bill.day) * wide} y={top} width={wide + 0.3} height={height + 0.2} fill={paintOf(stocks[p.stock].symbol).fill} />;
              });
            })}
          </Days>
        </>
      )}
      <footer>
        <span>{!paying ? '' : !here ? `Comes on ${on(bill.day)}` : since ? `Paid in full since ${on(since)}` : `Not paid in full on ${on(scene.day)}`}</span>
        <button type="button" className="link" onClick={() => { onClose(); announce(`Deleted ${bill.what}, ${usd(bill.cents)}.`, () => dispatch(removeExpense(bill.id))); }}>Delete</button>
      </footer>
    </Card>
  );
};

export const StockCard = ({ scene, holding, onClose, onHeight }: { scene: Scene; holding: Holding; onClose: () => void; onHeight: (h: number) => void }) => {
  const dispatch = useDispatch();
  const announce = useNotice();
  const wasOut = useRef(false);
  const { stocks } = scene.book, { month } = scene;
  const i = stocks.findIndex((s) => s.symbol === holding.symbol);
  if (i < 0) return null;
  const stock = stocks[i], out = scene.out.has(stock.symbol);
  const line = Array.from({ length: month.days + 1 }, (_, day) => scene.gainAt(i, day));
  const high = Math.max(1, ...line), low = Math.min(0, ...line);
  const y = (cents: number) => 6 + ((high - cents) / (high - low || 1)) * (H - 12);
  const x = (day: number) => ((day - 0.5) * W) / month.days;
  const points = line.map((c, day) => `${Math.max(0, x(day)).toFixed(1)},${y(c).toFixed(1)}`).join(' ');
  const paid = scene.here().map((b) => ({ b, cents: scene.payers(b.id).find((p) => p.stock === i)?.cents ?? 0 })).filter((p) => p.cents);
  const { fill } = paintOf(stock.symbol);
  return (
    <Card title={<Chip symbol={stock.symbol} name={stock.name} />} note={out ? 'taken out' : formatChange(scene.gain(i) / 100)} onClose={onClose} onHeight={onHeight}>
      <div className="tower-row">
        <Stepper label="Shares" value={scene.sharesOf(i)} step={1} min={0.001} max={MOST_SHARES}
          onType={() => { wasOut.current = scene.out.has(stock.symbol); }}
          onTry={(value) => scene.tryShares(stock.symbol, value)}
          onDrop={(before) => { scene.tryShares(stock.symbol, before); if (wasOut.current) scene.take(stock.symbol, true); }}
          onKeep={(value) => {
            const shares = Number(value.toFixed(3));
            scene.tryShares(stock.symbol, shares);
            if (shares !== holding.shares) announce(`${shares} ${stock.name} ${shares === 1 ? 'share' : 'shares'} now.`, () => dispatch(updateHolding({ ...holding, shares })));
          }} />
        <span>shares</span>
      </div>
      <Days scene={scene} label={`${stock.name} in the month: from $0.00 to ${formatChange(line[month.days] / 100)}`}>
        <polygon points={`0,${y(0)} ${points} ${x(month.days)},${y(0)}`} fill={fill} opacity="0.35" />
        <polyline points={points} fill="none" stroke={fill} strokeWidth="4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </Days>
      {paid.length > 0 && (
        <p className="tower-paid"><b>Paid </b>{paid.map(({ b, cents }) => <span key={b.id}>{b.what} <b>{usd(cents)}</b></span>)}</p>
      )}
      <footer>
        <button type="button" className="link" onClick={() => scene.take(stock.symbol, !out)}>{out ? 'Put back' : 'Take out'}</button>
        <button type="button" className="link" onClick={() => { onClose(); announce(`Removed ${stock.symbol} from your holdings.`, () => dispatch(removeHolding(holding.id))); }}>Remove</button>
      </footer>
    </Card>
  );
};

/** Before the first thing of one's own: what happens to the example, and that nobody has to */
const Fresh = () => (
  <p className="tower-fresh"><b>This starts your own page.</b> The example steps aside and stays. You can go back to it at any time.</p>
);
/** Bills that lie in one bag. Each opens from here */
export const SmallBills = ({ scene, ids, onOpen, onClose, onHeight }: { scene: Scene; ids: string[]; onOpen: (target: Target) => void; onClose: () => void; onHeight: (h: number) => void }) => {
  const bills = scene.month.bills.filter((b) => ids.includes(b.id) && b.day <= scene.day);
  return (
    <Card title={`${bills.length} small bills`} note={usd(sum(bills.map((b) => scene.centsOf(b))))} onClose={onClose} onHeight={onHeight}>
      <p className="tower-fresh">Each is too small to draw at this scale, so they lie together.</p>
      <ul className="tower-small">
        {bills.map((b) => {
          const cents = scene.centsOf(b), paid = sum(scene.payers(b.id).map((p) => p.cents));
          return (
            <li key={b.id}><button type="button" onClick={() => onOpen({ bill: b.id })}>
              <b>{b.what}</b><span>{shortDay(b.date)}</span><span>{paid === cents ? 'paid' : paid ? `${usd(cents - paid)} open` : 'not paid'}</span><b>{usd(cents)}</b>
            </button></li>
          );
        })}
      </ul>
    </Card>
  );
};
const USUAL = ['Rent', 'Groceries', 'Phone', 'Internet', 'Gym'];

export const AddBill = ({ today, onAdded, onClose, onHeight }: { today: string; onAdded: (date: string) => void; onClose: () => void; onHeight: (h: number) => void }) => {
  const dispatch = useDispatch();
  const own = useOwn();
  const example = useBook() === 'example';
  const [what, setWhat] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const first = useRef<HTMLInputElement>(null);
  const value = Number(amount), high = value > MOST_AMOUNT;
  const good = value >= 0.01 && !high && date !== '';
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!good) return;
    const name = what.trim() || 'Bill', cents = Math.round(value * 100);
    own(`Added ${name}, ${usd(cents)}.`, () => dispatch(addExpense({ amount: cents / 100, category: kindOf(name), description: name, date })));
    onAdded(date);
  };
  return (
    <Card title={example ? 'Your first bill' : 'Add a bill'} onClose={onClose} onHeight={onHeight}>
      {example && <Fresh />}
      <form onSubmit={submit}>
        <div className="tower-picks">
          {USUAL.map((name) => <button type="button" key={name} aria-pressed={what === name} onClick={() => setWhat(name)}>{name}</button>)}
        </div>
        <label>What for<input ref={first} value={what} maxLength={100} onChange={(event) => setWhat(event.target.value)} /></label>
        <div className="tower-fields">
          <label>Amount in $<input inputMode="decimal" type="number" min="0.01" max={MOST_AMOUNT} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} aria-invalid={high || undefined} /></label>
          <label>Day<input type="date" min="2000-01-01" max={today} value={date} onChange={(event) => setDate(event.target.value)} required /></label>
        </div>
        {high && <p role="alert">Up to {formatCurrency(MOST_AMOUNT)}.</p>}
        <button className="tower-go" disabled={!good}>{example ? 'Start my page with it' : 'Drop it on the pile'}</button>
      </form>
    </Card>
  );
};

export const AddStock = ({ held, offer, onAdded, onClose, onHeight }: { held: Holding[]; offer?: { add: string; shares: number }; onAdded: () => void; onClose: () => void; onHeight: (h: number) => void }) => {
  const dispatch = useDispatch();
  const own = useOwn();
  const example = useBook() === 'example';
  const [symbol, setSymbol] = useState<string | null>(offer?.add ?? null);
  const [text, setText] = useState(String(offer?.shares ?? 10));
  const stock = SAMPLE_STOCKS.find((s) => s.symbol === symbol);
  const shares = Number(text), had = held.find((h) => h.symbol === symbol)?.shares ?? 0;
  const good = Boolean(stock) && shares >= 0.001 && shares + had <= MOST_SHARES;
  const names = towerStocks(SAMPLE_STOCKS.map((s) => ({ ...quoteOf(s), id: s.symbol, shares: 0, avgCost: 0 })));
  return (
    <Card title={example ? 'Your first stock' : 'Add a stock'} onClose={onClose} onHeight={onHeight}>
      {example && <Fresh />}
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!good || !stock) return;
        const count = Number(shares.toFixed(3));
        own(`Added ${count} ${count === 1 ? 'share' : 'shares'} of ${stock.symbol}.`, () => dispatch(addHolding({ ...quoteOf(stock), shares: count, avgCost: stock.price })));
        onAdded();
      }}>
        <div className="tower-stocks" role="group" aria-label="Stocks">
          {names.map((s) => {
            const { fill, text: ink } = paintOf(s.symbol);
            return <button type="button" key={s.symbol} aria-pressed={symbol === s.symbol} onClick={() => setSymbol(s.symbol)} style={{ background: fill, color: ink }}>{s.name}</button>;
          })}
        </div>
        <div className="tower-fields">
          <label>Shares<input type="number" inputMode="decimal" min="0.001" step="0.001" max={MOST_SHARES - had} value={text} onChange={(event) => setText(event.target.value)} /></label>
          <button className="tower-go" disabled={!good}>{example ? 'Start my page' : 'Put it on the stack'}</button>
        </div>
      </form>
    </Card>
  );
};
