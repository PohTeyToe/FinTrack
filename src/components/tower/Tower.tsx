import { MutableRefObject, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../../store/store';
import { useToday } from '../../hooks/useToday';
import { formatChange, formatCurrency, monthsBefore, parseDay, toDayString } from '../../utils/formatters';
import { monthName, shortDay } from '../../utils/shortDay';
import { sampleDates } from '../../data/sampleData';
import { sum, towerMonth, towerStocks } from '../../utils/tower';
import { AddBill, AddStock, BillCard, SmallBills, StockCard } from './Cards';
import { paintOf } from './colours';
import { useBook } from '../../hooks/useOwn';
import { books } from '../../store/store';
import { Marks, Said, Scene, Target, Words } from './Scene';
import './tower.css';

const FEWEST_MONTHS = 3;
const MOST_MONTHS = 12;

export interface TowerProps {
  calendar: MutableRefObject<{
    marks: Marks;
    holdingsScroll?: { key: string; top: number };
  }>;
  /** Holdings is open below, so the picture stands still */
  still: boolean;
  onDate: (date: string, base: string) => void;
}

const motion = () => window.matchMedia?.('(prefers-reduced-motion: no-preference)');

/**
 * The page that is left shrinks to the link that brings it back, so that everybody sees it is kept.
 * Meanwhile the other one starts below it.
 */
const stepAside = (stage: HTMLCanvasElement, pile: HTMLCanvasElement) => {
  const link = document.querySelector('[data-other-page]'), box = stage.getBoundingClientRect();
  if (!link?.animate || !motion()?.matches || !box.width) return;
  const copy = document.createElement('canvas');
  copy.width = stage.width; copy.height = stage.height; copy.className = 'tower-aside'; copy.setAttribute('aria-hidden', 'true');
  const pen = copy.getContext('2d'); if (!pen) return;
  const own = pile.getBoundingClientRect(), sharp = stage.width / box.width;
  pen.drawImage(stage, 0, 0); pen.drawImage(pile, (own.left - box.left) * sharp, 0);
  copy.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  document.body.append(copy);
  const to = link.getBoundingClientRect(), small = Math.max(0.05, to.width / box.width);
  copy.animate([
    { transform: 'none', borderRadius: '0' },
    { transform: 'translateY(-8px) scale(.86)', borderRadius: '14px', offset: 0.3, easing: 'cubic-bezier(.5,0,.3,1)' },
    { transform: `translate(${to.left + to.width / 2 - box.left - box.width / 2}px,${to.top + to.height / 2 - box.top - box.height / 2}px) scale(${small})`, borderRadius: '40px' },
  ], { duration: 1150, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).finished.finally(() => copy.remove());
};

const Tower = ({ calendar, still, onDate }: TowerProps) => {
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);
  const today = useToday();
  const stage = useRef<HTMLElement>(null);
  /** The scene puts its canvases in here */
  const view = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const say = useRef<HTMLParagraphElement>(null);
  const live = useRef<HTMLParagraphElement>(null);
  const heard = useRef(new Set<string>());
  const speaking = useRef<ReturnType<typeof setTimeout>>();
  const scene = useRef<Scene | null>(null);
  const measured = useRef(() => {});
  const [, follow] = useReducer((n: number) => n + 1, 0);
  const [open, setOpen] = useState<Target | 'bill' | 'stock' | null>(null);
  const inset = useRef(0);
  const example = useBook() === 'example';
  const mine = example ? books.mine() : null;
  const other = !example || mine!.holdings.length + mine!.items.length + mine!.expenses.length > 0;
  const [paused, setPaused] = useState(false);
  const [moves, setMoves] = useState(() => Boolean(motion()?.matches));

  const book = useMemo(() => {
    const first = parseDay(`${today.slice(0, 7)}-01`);
    const oldest = sampleDates(parseDay(today), '1Y')[0];
    const names = Array.from({ length: MOST_MONTHS }, (_, i) => toDayString(monthsBefore(first, i)).slice(0, 7))
      .filter((month) => oldest < `${month}-01`);
    const last = names.reduce((at, month, i) => (expenses.some((e) => e.date.startsWith(month)) ? i : at), 0);
    return {
      today,
      own: !example,
      stocks: towerStocks(holdings),
      months: names.slice(0, Math.max(FEWEST_MONTHS, last + 1)).map((month) => towerMonth(expenses, month, today)),
    };
  }, [expenses, holdings, today, example]);

  const speak = useCallback((words: Words, how: Said) => {
    const box = say.current;
    if (!box) return;
    const next = document.createElement('span');
    for (const word of words) {
      if (typeof word === 'string') { next.append(word); continue; }
      const name = document.createElement('b');
      const { fill, text } = paintOf(word.symbol);
      name.textContent = word.name; name.style.background = fill; name.style.color = text;
      next.append(name);
    }
    const old = [...box.children];
    const settings = { duration: 340, easing: 'cubic-bezier(.19,1,.22,1)', fill: 'both' as const };
    // Under a hand the words keep up with it, and that is read out. Only the film turns the page
    // What follows is for whoever hears the page: each conclusion once, and after a hand only the last word
    const text = next.textContent ?? '';
    if (how === 'hand') {
      clearTimeout(speaking.current);
      speaking.current = setTimeout(() => { if (live.current) live.current.textContent = text; }, 600);
    } else if (how === 'film' && live.current && !heard.current.has(text)) {
      heard.current.add(text); live.current.textContent = text;
    }
    if (how === 'count' || how === 'hand' || !next.animate || scene.current?.weak) { box.replaceChildren(next); return; }
    box.append(next);
    old.forEach((gone, i) => {
      if (i < old.length - 1) { gone.remove(); return; }
      const leave = gone.animate([{ transform: 'translateY(-115%)' }], { ...settings, duration: 170 });
      leave.finished.then(() => gone.remove(), () => gone.remove());
    });
    // The old sentence is gone before the new one stands
    next.animate([{ transform: 'translateY(115%)' }, { transform: 'none' }], { ...settings, delay: 110 });
  }, []);

  // The scene lives as long as the page, whatever changes in the book
  useLayoutEffect(() => {
    const s = new Scene(view.current!);
    scene.current = s;
    s.onSay = speak;
    s.onChange = (film) => { if (film) startTransition(follow); else follow(); };
    s.onOpen = setOpen;
    const measure = () => {
      if (!view.current) return;
      const { clientWidth, clientHeight } = view.current;
      s.layout(clientWidth, clientHeight, Math.min(devicePixelRatio || 1, 2), clientWidth < 820 ? inset.current : 0, inset.current ? 0 : head.current!.offsetHeight);
    };
    measured.current = measure;
    s.marks = calendar.current.marks;
    s.setBook(book);
    measure();
    s.start(!motion()?.matches, s.marks[book.own ? 'own' : 'example']);
    follow();
    const observer = new ResizeObserver(measure);
    observer.observe(view.current!);
    document.fonts?.ready.then(measure);
    const media = motion();
    const change = () => { setMoves(media!.matches); s.settings({ calm: !media!.matches }); };
    media?.addEventListener?.('change', change);
    // Swiping over the empty sky scrolls the page, but not over something you can take hold of
    const touch = (event: TouchEvent) => {
      const { clientX, clientY } = event.touches[0], box = view.current!.getBoundingClientRect();
      if (event.touches.length === 1 && s.find(clientX - box.left, clientY - box.top)) event.preventDefault();
    };
    const surface = view.current!;
    surface.addEventListener('touchstart', touch, { passive: false });
    if (import.meta.env.VITE_TOWER_ON_WINDOW) Object.assign(window, { tower: s }); // for recording and measuring
    return () => {
      s.leaveMark();
      calendar.current = { ...calendar.current, marks: s.marks };
      s.stop(); observer.disconnect(); clearTimeout(speaking.current); media?.removeEventListener?.('change', change); surface.removeEventListener('touchstart', touch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const first = useRef(true);
  const wasExample = useRef(example);
  /** The month of a bill that was just added */
  const shows = useRef<string>();
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    if (wasExample.current !== example) {
      stepAside(...(view.current!.children as unknown as [HTMLCanvasElement, HTMLCanvasElement])); wasExample.current = example;
      // What was said about the other page is over, also for whoever hears it
      clearTimeout(speaking.current); live.current!.textContent = '';
    }
    scene.current!.setBook(book, shows.current); shows.current = undefined; follow();
  }, [book, example]);
  useEffect(() => {
    const watch = typeof IntersectionObserver === 'undefined' ? null
      : new IntersectionObserver(([entry]) => scene.current?.settings({ away: still || entry.intersectionRatio < 0.3 }), { threshold: [0, 0.3, 0.6] });
    watch?.observe(stage.current!);
    if (still) scene.current!.rest();
    scene.current!.settings({ away: still });
    return () => watch?.disconnect();
  }, [still]);

  const cover = useCallback((height: number) => { inset.current = height; measured.current(); }, []);
  const close = useCallback(() => setOpen(null), []);
  useEffect(() => {
    scene.current!.settings({ open: open !== null });
    scene.current!.light(open !== null && typeof open === 'object' ? open : null);
  }, [open]);
  // A card about something that is gone goes too
  const holding = open && typeof open === 'object' && 'stock' in open ? holdings.find((h) => h.symbol === open.stock) : undefined;
  const expense = open && typeof open === 'object' && 'bill' in open ? expenses.find((e) => e.id === open.bill) : undefined;
  useEffect(() => { if (open && typeof open === 'object' && ('stock' in open || 'bill' in open) && !holding && !expense) setOpen(null); }, [open, holding, expense]);

  // The one thing an own page needs before it can show anything
  const next = example || open ? null : !expenses.length ? 'bill' : !holdings.length ? 'stock' : null;

  const s = scene.current;
  const gone = Boolean(expense) && s !== null && !s.month.bills.some((b) => b.id === expense!.id);
  useEffect(() => { if (gone) setOpen(null); }, [gone]);
  // What the picture shows, which is a moment behind the book when that changes
  const shown = s?.book ?? book;
  const month = s?.month ?? shown.months[0];
  const day = Math.max(1, s?.day ?? month.days);
  const date = `${month.month}-${String(day).padStart(2, '0')}`;
  useEffect(() => onDate(date, month.base), [date, month.base, onDate]);

  // A stock that only offers itself is part of the picture, not of the figures
  const gains = s?.guest ? [] : s?.gains() ?? [];
  const reach = sum(gains);
  const here = s?.here() ?? [];
  let top = 0;
  const bills = here.map((bill) => {
    const cents = s!.centsOf(bill); top += cents;
    return { bill, cents, paid: Math.min(cents, Math.max(0, reach - top + cents)), payers: s!.guest ? [] : s!.payers(bill.id) };
  });
  const full = bills.filter((b) => b.paid === b.cents).length;
  const weekday = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' });
  const point = (event: React.PointerEvent) => {
    const box = view.current!.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };
  const letGo = (event: React.PointerEvent) => scene.current!.drop(event.pointerId, event.type !== 'pointerup');
  const focus = (target: Target | 'day' | null) => ({
    onFocus: (event: React.FocusEvent) => scene.current!.focus(event.target.matches(':focus-visible') ? target : null),
    onBlur: () => scene.current!.focus(null),
  });

  return (
    <section ref={stage} className="tower" data-open={open ? true : undefined} aria-label="What your stocks paid for">
      <div
        ref={view} className="tower-view" aria-hidden="true"
        onPointerDown={(event) => {
          if (event.button) return;
          if (!scene.current!.grab(event.pointerId, ...point(event))) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          event.currentTarget.style.cursor = 'grabbing';
        }}
        onPointerMove={(event) => {
          const at = point(event);
          if (event.buttons || event.pointerType === 'touch') scene.current!.move(event.pointerId, ...at);
          else event.currentTarget.style.cursor = scene.current!.point(...at);
        }}
        onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}
        onPointerLeave={() => scene.current!.point(-1, -1)}
      />

      <div ref={head} className="tower-head">
        <h1>As high as your stocks climb, your bills are paid.</h1>
        <p ref={say} className="tower-say" aria-hidden="true" />
        <p ref={live} className="sr-only" aria-live="polite" />
      </div>

      <div className="tower-tools">
        <select aria-label="Month" value={month.month} onChange={(event) => scene.current!.go(event.target.value)}>
          {shown.months.map((m) => <option key={m.month} value={m.month}>{monthName(m.month, m.month.slice(0, 4) !== today.slice(0, 4))}</option>)}
        </select>
        <button type="button" className="tower-add" data-next={next === 'stock' || undefined} onClick={() => setOpen('stock')}><i aria-hidden="true">+</i> Stock</button>
        <button type="button" className="tower-add" data-next={next === 'bill' || undefined} onClick={() => setOpen('bill')}><i aria-hidden="true">+</i> Bill</button>
        {other && (
          <button type="button" className="tower-other" data-other-page aria-label={example ? 'See yours' : 'See the example'} title={example ? 'See yours' : 'See the example'}
            onClick={() => books.turnTo(example ? 'mine' : 'example')}>
            <svg viewBox="0 0 26 24" aria-hidden="true"><path d="M3 23V9h8v14z" /><path d="M15 23v-9h8v9zM16 14l3-7 3 7z" /></svg><span>{example ? 'Yours' : 'Example'}</span>
          </button>
        )}
        {moves && shown.months.some((m) => m.bills.length) && (
          <button type="button" className="tower-pause" aria-label={paused ? 'Play' : 'Pause'} data-paused={paused || undefined}
            onClick={() => { scene.current!.settings({ paused: !paused }); setPaused(!paused); }}><i /></button>
        )}
      </div>

      {s && holding && <StockCard key={holding.id} scene={s} holding={holding} onClose={close} onHeight={cover} />}
      {s && expense && <BillCard key={expense.id} scene={s} expense={expense} onClose={close} onHeight={cover} />}
      {open === 'bill' && <AddBill today={today} onClose={close} onHeight={cover} onAdded={(date) => { close(); shows.current = date.slice(0, 7); }} />}
      {open && typeof open === 'object' && 'small' in open && s && <SmallBills scene={s} ids={open.small} onOpen={setOpen} onClose={close} onHeight={cover} />}
      {(open === 'stock' || (open && typeof open === 'object' && 'add' in open)) && <AddStock offer={typeof open === 'object' && 'add' in open ? open : undefined} held={example ? books.mine().holdings : holdings} onClose={close} onHeight={cover} onAdded={close} />}

      <div className="sr-only">
        <p>{formatChange(reach / 100)} gained since {shortDay(month.base)}, {formatCurrency(sum(bills.map((b) => b.cents)) / 100)} in bills.</p>
        <input type="range" aria-label="Day of the month" min={0} max={month.days - 1} value={day - 1}
          aria-valuetext={`${weekday} ${shortDay(date)}: stocks ${formatChange(reach / 100)}, spent ${formatCurrency(sum(bills.map((b) => b.cents)) / 100)}, ${full} of ${bills.length} ${bills.length === 1 ? 'expense' : 'expenses'} paid`}
          onChange={(event) => scene.current!.go(month.month, Number(event.target.value) + 1)} {...focus('day')} />
        <ul aria-label="Your stocks">
          {shown.stocks.filter((stock) => !stock.guest).map((stock, i) => (
            <li key={stock.id}>
              <button type="button" {...focus({ stock: stock.symbol })} onClick={() => scene.current!.onOpen({ stock: stock.symbol })}
                onKeyDown={(event) => {
                  const by = { ArrowUp: 1, ArrowDown: -1 }[event.key], now = scene.current!.sharesOf(i);
                  if (by && now + by > 0) { event.preventDefault(); scene.current!.tryShares(stock.symbol, now + by); }
                  if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); scene.current!.take(stock.symbol, !scene.current!.out.has(stock.symbol)); }
                }}>
                {stock.name}, {s?.sharesOf(i) ?? stock.shares} shares, {s?.out.has(stock.symbol) ? 'taken out' : formatChange((gains[i] ?? 0) / 100)}
              </button>
            </li>
          ))}
        </ul>
        <ul aria-label="Expenses, oldest first">
          {bills.map(({ bill, cents, paid, payers }) => (
            <li key={bill.id}>
              <button type="button" {...focus({ bill: bill.id })} onClick={() => scene.current!.onOpen({ bill: bill.id })}>
                {bill.what}, {shortDay(bill.date)}, {formatCurrency(cents / 100)}: {paid === cents ? 'paid' : paid ? `${formatCurrency(paid / 100)} paid` : 'not paid'}
                {payers.length > 0 && ` by ${payers.map((p) => `${shown.stocks[p.stock].name} ${formatCurrency(p.cents / 100)}`).join(', ')}`}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default Tower;
