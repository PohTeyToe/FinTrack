import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, MutableRefObject, ReactNode, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';
import { RootState } from '../../store/store';
import { useCloses } from '../../hooks/usePortfolio';
import { useToday } from '../../hooks/useToday';
import { formatChange, formatCurrency, monthsBefore, parseDay, toDayString } from '../../utils/formatters';
import { inMonth } from '../../utils/spending';
import { canCover, monthCoverage, coveredSince, coveredPercent, coveredShare } from '../../utils/coverage';
import { monthName, shortDay } from '../../utils/shortDay';
import { Modal } from '../common';
import DayDetails from './DayDetails';
import DayStrip from './DayStrip';
import PaperWall from './PaperWall';
import './desk.css';

const FEWEST_MONTHS = 3;
const MOST_MONTHS = 12;

const Arrow = ({ back = false }) => (
  <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
    <path d={back ? 'M14 8H3M8 2.5L2.5 8 8 13.5' : 'M2 8h11M8 2.5L13.5 8 8 13.5'} />
  </svg>
);

export interface DashboardProps {
  opening: boolean;
  calendar: MutableRefObject<{ month: string | null; day: number | null }>;
}

/** Drag through a month to see which bills the holdings' gain covers */
const MonthCovered = ({ opening, calendar, children }: DashboardProps & { children: (date: string) => ReactNode }) => {
  const { hash } = useLocation();
  const portfolio = hash === '#holdings';
  const holdingsLink = useRef<HTMLAnchorElement>(null);
  const billsLink = useRef<HTMLButtonElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const wasExpanded = useRef(false);
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);
  const today = useToday();
  const closes = useCloses();

  const months = useMemo(() => {
    const first = parseDay(`${today.slice(0, 7)}-01`);
    const all = Array.from({ length: MOST_MONTHS }, (_, i) => toDayString(monthsBefore(first, i)).slice(0, 7))
      .filter((month) => canCover(closes, month));
    const oldest = all.reduce((last, month, i) => (inMonth(expenses, month).length ? i : last), 0);
    return all.slice(0, Math.max(FEWEST_MONTHS, oldest + 1));
  }, [today, expenses, closes]);

  const [chosenMonth, setChosenMonth] = useState(calendar.current.month);
  const back = chosenMonth && months.includes(chosenMonth) ? months.indexOf(chosenMonth) : 0;
  const month = months[back];
  const { items, days, base } = useMemo(
    () => monthCoverage(expenses, closes, month, today),
    [expenses, closes, month, today]
  );

  const [chosenDay, setChosenDay] = useState(calendar.current.day);
  useEffect(() => {
    calendar.current = { month: chosenMonth, day: chosenDay };
  }, [calendar, chosenMonth, chosenDay]);
  const [picked, setPicked] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState<'bills' | 'rule' | null>(null);
  const last = days.length - 1;
  // null always means the latest day. The brief first visit preview never sets a date.
  const [preview, setPreview] = useState(() =>
    opening && !hash && last >= 3 && items.length && window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
      ? last - 3 : null);
  const index = Math.min(chosenDay ?? preview ?? last, last);
  const day = days[index];
  const selection = items.find(item => item.expense.id === picked);
  const since = selection && coveredSince(selection, days, index);

  useEffect(() => {
    if (preview === null) return;
    const timer = setTimeout(() => setPreview(preview < last ? preview + 1 : null), 300);
    const interrupt = (event: Event) => {
      // The scrubber resolves a press into a pull, tap or vertical scroll.
      if (event.type === 'pointerdown' && event.target instanceof Element &&
          event.target.closest('.paper-wall, .time-chart')) return;
      clearTimeout(timer);
      setPreview(null);
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'click'];
    events.forEach(type => document.addEventListener(type, interrupt, true));
    return () => {
      clearTimeout(timer);
      events.forEach(type => document.removeEventListener(type, interrupt, true));
    };
  }, [preview, last]);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setChosenDay(index + 1), 420);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  const enterHoldings = () => {
    details.current?.focus({ preventScroll: true });
    // On mobile the new document height only becomes scrollable on the next frame.
    const frame = requestAnimationFrame(() => {
      details.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  };

  useLayoutEffect(() => {
    if (!portfolio && wasExpanded.current) holdingsLink.current?.focus({ preventScroll: true });
    wasExpanded.current = portfolio;
    if (portfolio) return enterHoldings();
  }, [portfolio]);

  const press = () => {
    setPlaying(false);
    if (preview === null) return;
    setChosenDay(preview);
    setPreview(null);
    // A canceled touch was a scroll. It must not select a historical date.
    return () => setChosenDay(null);
  };
  const goToDay = (next: number) => {
    setPreview(null);
    setPlaying(false);
    setChosenDay(next);
  };
  const goToMonth = (next: number) => {
    setPlaying(false);
    setPicked(null);
    setChosenDay(null);
    setChosenMonth(months[next]);
  };
  const pick = useCallback((id: string) => {
    setPlaying(false);
    setPanel(null);
    setPicked(now => now === id ? null : id);
  }, []);
  const play = () => {
    if (playing) return setPlaying(false);
    setPicked(null);
    if (index === last) setChosenDay(0);
    setPlaying(true);
  };
  const showBills = () => {
    setPlaying(false);
    setPanel('bills');
  };
  const title = !items.length ? 'No bills' : !day.arrived ? 'No bills yet'
    : `Stocks covered ${day.covered} of ${day.arrived} ${day.arrived === 1 ? 'bill' : 'bills'}`;

  return (
    <>
      <section aria-label="What your stocks covered" className="overflow-x-clip bg-table">
        <div className="desk page">
          <div className="desk-head">
            <div className="month-step">
              <button className="round" aria-label="Earlier month" onClick={() => goToMonth(back + 1)} disabled={back === months.length - 1}><Arrow back /></button>
              <strong aria-live="polite">{monthName(month, true)}</strong>
              <button className="round" aria-label="Later month" onClick={() => goToMonth(back - 1)} disabled={!back}><Arrow /></button>
            </div>
            <h2>{title}</h2>
            <Link ref={holdingsLink} to="#holdings" onClick={event => {
              setPlaying(false);
              if (portfolio) {
                event.preventDefault();
                enterHoldings();
              }
            }} className="portfolio-link">
              {holdings.length ? `${holdings.length} ${holdings.length === 1 ? 'holding' : 'holdings'}` : 'Add a stock'}
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path d="M4 7l6 6 6-6"/>
              </svg>
            </Link>
          </div>

          <DayStrip key={month} rolling={preview !== null} days={days} index={index} onChange={goToDay} onPress={press} marked={selection?.expense.date}>
            <PaperWall items={items} days={days} index={index} picked={picked} onPick={pick} showBills={showBills}>
              {!day.arrived && (
                <div className="empty-slip">
                  {items.length > 0 && <p>First bill on {shortDay(items[0].expense.date)}</p>}
                  <Link to={`/spending?month=${month}`} className="link">Add a bill</Link>
                </div>
              )}
            </PaperWall>
            <div className="reading" aria-live={preview === null ? 'polite' : 'off'}>
              {selection ? (
                <button onClick={() => {
                  setPicked(null);
                  const paper = document.querySelector<HTMLElement>('.paper[aria-pressed="true"][aria-hidden="false"]');
                  (paper ?? billsLink.current)?.focus({ preventScroll: true });
                }}>
                  <span className="sr-only">Clear selected bill </span>
                  <b>{selection.expense.description} {formatCurrency(selection.expense.amount)}</b> · {shortDay(selection.expense.date)} · {' '}
                  {selection.expense.date > day.date ? 'Still to come' : since ? `Covered since ${shortDay(since)}`
                    : `${coveredPercent(selection, day)}% covered`} ×
                </button>
              ) : !holdings.length ? <span>You hold no stocks. <Link to="#holdings" className="link">Add one</Link></span>
                : day.gain < 0 ? <Link className="link" to="#holdings">{formatCurrency((day.spent - day.gain) / 100)} to cover all bills</Link> : null}
            </div>
            <div className="graph-head">
              <button type="button" className="round" aria-label={playing ? 'Stop' : `Play ${monthName(month)}`} onClick={play} disabled={!last}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
                  <path d={playing ? 'M3 2h4v12H3zm6 0h4v12H9z' : 'M4 1.5L14.5 8 4 14.5z'} />
                </svg>
              </button>
              <span>{day.gain < 0 ? 'Loss' : 'Gain'} <b>{formatChange(day.gain / 100)}</b></span>
              {items.length > 0 && <button ref={billsLink} className="link ml-auto" onClick={showBills}>All bills</button>}
            </div>
          </DayStrip>
          <div className="fine-print">
            <span>Made-up prices · On paper only · Nothing sold</span>
            <button className="link" onClick={() => { setPlaying(false); setPanel('rule'); }}>How it works</button>
          </div>
        </div>
      </section>
      {portfolio && (
        <div id="holdings" ref={details} tabIndex={-1} className="bg-table outline-none">
          <div className="page space-y-6 pb-16 pt-5">
            <Link className="link" to="/">Back to bills</Link>
            <DayDetails day={day} base={base} latest={closes[closes.length - 1]} />
            {children(day.date)}
          </div>
        </div>
      )}
      <Modal isOpen={panel === 'rule'} onClose={() => setPanel(null)} title="How it works">
        <div className="space-y-3">
          <p>Drag the date or a bill to move through {monthName(month)}. The line tracks stock gains. Each step shows spending, green for the amount covered and yellow for the rest.</p>
          <p>Gains since {base ? shortDay(base.date) : 'last month'} cover bills oldest first. If prices fall, stamps can come off. A loss has to be made up first.</p>
          <p>We use your current shares at made-up weekday prices. This is sample data, on paper only. Nothing is sold.</p>
        </div>
      </Modal>
      <Modal isOpen={panel === 'bills'} title={`Bills · ${shortDay(day.date)}`} onClose={() => setPanel(null)}>
        <p className="mb-3 text-sm">{items.length} {items.length === 1 ? 'bill' : 'bills'} · Gains cover the oldest first.</p>
        <ol className="bill-roll">
          {panel === 'bills' && [
            ...items.slice(day.covered, day.arrived),
            ...items.slice(0, day.covered),
            ...items.slice(day.arrived),
          ].map(item => {
            const { expense } = item;
            const covered = coveredSince(item, days, index);
            const part = coveredPercent(item, day);
            return (
              <li key={expense.id}>
                <button className="bill-line" data-future={expense.date > day.date}
                  style={{ '--filled': `${coveredShare(item, day) * 100}%` } as React.CSSProperties}
                  aria-pressed={expense.id === picked} onClick={() => pick(expense.id)}>
                  <span className="min-w-0 truncate">{expense.description}
                    <small className="block">{shortDay(expense.date)} · {expense.date > day.date ? 'Still to come'
                      : covered ? `Covered since ${shortDay(covered)}` : part ? `${part}% covered` : 'Open'}</small>
                  </span>
                  <b>{formatCurrency(expense.amount)}</b>
                </button>
              </li>
            );
          })}
        </ol>
        <Link to={`/spending?month=${month}`} className="link mt-4 inline-block">Add a bill</Link>
      </Modal>
    </>
  );
};
export default MonthCovered;
