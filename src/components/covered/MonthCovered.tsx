import { useCallback, useEffect, useMemo, ReactNode, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';
import { RootState, sampledUntil } from '../../store/store';
import { Expense } from '../../types';
import { sampleExpenses } from '../../data/sampleData';
import { useCloses } from '../../hooks/usePortfolio';
import { useToday } from '../../hooks/useToday';
import { formatChange, formatCurrency, monthsBefore, parseDay, toDayString } from '../../utils/formatters';
import { inMonth } from '../../utils/spending';
import { canCover, monthCoverage, coveredSince, coveredPercent, MonthDay } from '../../utils/coverage';
import { monthName, shortDay } from '../../utils/shortDay';
import { Modal } from '../common';
import DayDetails from './DayDetails';
import DayStrip from './DayStrip';
import PaperWall from './PaperWall';
import './desk.css';

const FEWEST_MONTHS = 3;
const MOST_MONTHS = 12;
// A month that has only just begun has no story yet, so the one before it opens first
const ENOUGH_EXPENSES = 5;

/** Whether the visitor has added or deleted an expense in a month, going by the sample's own */
const isEdited = (expenses: Expense[], month: string) => {
  const ids = (list: Expense[]) => inMonth(list, month).map(({ id }) => id).sort().join();
  return ids(expenses) !== ids(sampleExpenses(parseDay(sampledUntil())));
};

const Arrow = ({ back = false }) => (
  <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
    <path d={back ? 'M14 8H3M8 2.5L2.5 8 8 13.5' : 'M2 8h11M8 2.5L13.5 8 8 13.5'} />
  </svg>
);

// Start with open bills that a forward pull can stamp, before the last close.
// Prefer two visible open bills. Edited months still open on their latest day.
const firstPull = (days: MonthDay[]) => {
  const moving = days.filter((d, i) => days[i + 1]?.covered > d.covered);
  const pair = moving.find(d => d.covered > 0 && d.arrived - d.covered === 2);
  const next = pair ?? moving.find(d => d.covered > 0 && d.arrived > d.covered)
    ?? moving.find(d => d.arrived > d.covered) ?? moving[moving.length - 1];
  return next ? days.indexOf(next) : Math.floor((days.length - 1) / 2);
};

/** Drag through a month to see which expenses the holdings' gain covers */
const MonthCovered = ({ children }: { children: ReactNode }) => {
  const portfolio = useLocation().hash === '#holdings';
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

  // Until a month is chosen this follows the data, so a reset also brings the right month back
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const opening = useMemo(() => {
    const isNew = inMonth(expenses, months[0]).length < ENOUGH_EXPENSES && !isEdited(expenses, months[0]);
    return isNew && inMonth(expenses, months[1]).length >= ENOUGH_EXPENSES ? 1 : 0;
  }, [expenses, months]);
  const back = chosenMonth && months.includes(chosenMonth) ? months.indexOf(chosenMonth) : opening;
  const month = months[back];
  const { items, days, base } = useMemo(
    () => monthCoverage(expenses, closes, month, today),
    [expenses, closes, month, today]
  );

  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState<'bills' | 'rule' | null>(null);
  const last = days.length - 1;
  const start = useMemo(() => chosenMonth || !holdings.length || isEdited(expenses, month)
    ? last : firstPull(days), [days, last, month, chosenMonth, holdings, expenses]);
  const index = Math.min(chosenDay ?? start, last);
  const day = days[index];
  const open = day.arrived - day.covered;
  const selection = items.find(item => item.expense.id === picked);
  const since = selection && coveredSince(selection, days, index);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setChosenDay(index + 1), 420);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  useEffect(() => {
    if (!portfolio) return;
    const details = document.getElementById('holdings')!;
    details.focus({ preventScroll: true });
    details.scrollIntoView?.();
  }, [portfolio]);

  const goToDay = (next: number) => {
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
  const title = !items.length ? 'No bills' : !day.arrived ? 'No bills yet' : !open ? 'All covered'
    : `${open} ${open === 1 ? 'bill' : 'bills'} open`;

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
            <Link to="#holdings" onClick={() => {
              setPlaying(false);
              if (portfolio) document.getElementById('holdings')?.scrollIntoView();
            }} className="portfolio-link">
              {holdings.length ? `${holdings.length} ${holdings.length === 1 ? 'holding' : 'holdings'}` : 'Add a stock'}
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path d="M4 7l6 6 6-6"/>
              </svg>
            </Link>
          </div>

          <DayStrip key={month} days={days} index={index} onChange={goToDay} onPress={() => setPlaying(false)} marked={selection?.expense.date}>
            {day.arrived > 0 ? (
              <PaperWall items={items} days={days} index={index} picked={picked} onPick={pick} showBills={showBills} />
            ) : (
              <div className="empty-slip">
                <p className="empty-figure">{formatChange(day.gain / 100)}</p>
                <p>{items.length ? `First bill on ${shortDay(items[0].expense.date)}` : `No expenses in ${monthName(month)}.`}</p>
                <Link to={`/spending?month=${month}`} className="link">Add an expense</Link>
              </div>
            )}
            <div className="reading" aria-live="polite">
              {selection ? (
                <button onClick={() => setPicked(null)}>
                  <span className="sr-only">Clear selected bill </span>
                  <b>{selection.expense.description} {formatCurrency(selection.expense.amount)}</b> · {shortDay(selection.expense.date)} · {' '}
                  {selection.expense.date > day.date ? 'Still to come' : since ? `Covered since ${shortDay(since)}`
                    : `${coveredPercent(selection, day)}% covered`} ×
                </button>
              ) : !holdings.length ? <span>You hold no stocks. <Link to="#holdings" className="link">Add one</Link></span>
                : day.gain < 0 ? <Link className="link" to="#holdings">{formatCurrency((day.spent - day.gain) / 100)} to go</Link> : null}
            </div>
            <div className="graph-head">
              <button type="button" className="round" aria-label={playing ? 'Stop' : `Play ${monthName(month)}`} onClick={play} disabled={!last}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
                  <path d={playing ? 'M3 2h4v12H3zm6 0h4v12H9z' : 'M4 1.5L14.5 8 4 14.5z'} />
                </svg>
              </button>
              <span>{day.gain < 0 ? 'Stock loss' : 'Stock gain'} <b>{formatChange(day.gain / 100)}</b></span>
              <button className="link ml-auto" onClick={showBills}>{day.covered} of {day.arrived} covered</button>
            </div>
          </DayStrip>
          <div className="fine-print">
            <span>Made-up prices · On paper only · Nothing sold</span>
            <button className="link" onClick={() => { setPlaying(false); setPanel('rule'); }}>How it works</button>
          </div>
        </div>
      </section>
      {portfolio && (
        <div id="holdings" tabIndex={-1} className="page space-y-8 pb-16 pt-6 outline-none">
          <Link className="link" to="/">Back to bills</Link>
          <DayDetails day={day} base={base} />
          {children}
        </div>
      )}
      <Modal isOpen={panel === 'rule'} onClose={() => setPanel(null)} title="How it works">
        <div className="space-y-3">
          <p>Drag the date or a bill to move through {monthName(month)}. The line tracks stock gains. The steps show spending.</p>
          <p>Gains since {base ? shortDay(base.date) : 'last month'} cover bills oldest first. Green shows how much they cover. If prices fall, stamps come off. A loss has to be made up first.</p>
          <p>We use your current shares at made-up weekday prices. This is sample data, on paper only. Nothing is sold.</p>
        </div>
      </Modal>
      <Modal isOpen={panel === 'bills'} title={`Bills on ${shortDay(day.date)}`} onClose={() => setPanel(null)}>
        <p className="mb-3">Gains cover the oldest bill first.</p>
        <ol className="divide-y divide-rule">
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
                <button className={`flex w-full items-center justify-between gap-2 p-2 text-left hover:bg-wash ${!covered && expense.date <= day.date ? 'bg-[#fff1af]' : ''}`}
                  aria-pressed={expense.id === picked} onClick={() => pick(expense.id)}>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{expense.description}
                    <small className="block text-muted">{shortDay(expense.date)} · {expense.date > day.date ? 'Still to come'
                      : covered ? `Covered since ${shortDay(covered)}` : part ? `${part}% covered` : 'Open'}</small>
                  </span>
                  <b>{formatCurrency(expense.amount)}</b>
                </button>
              </li>
            );
          })}
        </ol>
        <Link to={`/spending?month=${month}`} className="link mt-3 inline-block">Add an expense</Link>
      </Modal>
    </>
  );
};
export default MonthCovered;
