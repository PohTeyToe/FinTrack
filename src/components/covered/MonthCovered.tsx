import { useEffect, useLayoutEffect, useMemo, useRef, MutableRefObject, ReactNode, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';
import { RootState } from '../../store/store';
import { useCloses } from '../../hooks/usePortfolio';
import { useToday } from '../../hooks/useToday';
import { formatChange, formatCurrency, monthsBefore, parseDay, toDayString } from '../../utils/formatters';
import { inMonth } from '../../utils/spending';
import { canCover, monthCoverage } from '../../utils/coverage';
import { monthName } from '../../utils/shortDay';
import DemoFooter from '../DemoFooter';
import DayDetails from './DayDetails';
import DayStrip from './DayStrip';
import PaperWall from './PaperWall';
import { useMonthPlayback } from './useMonthPlayback';
import './desk.css';

const FEWEST_MONTHS = 3;
const MOST_MONTHS = 12;

export interface DashboardProps {
  calendar: MutableRefObject<{ month: string | null; day: number | null; auto: boolean }>;
}

/** Follow the month once, or take over on any day. */
const MonthCovered = ({ calendar, children }: DashboardProps & { children: (date: string) => ReactNode }) => {
  const { hash, key } = useLocation();
  const portfolio = hash === '#holdings';
  const count = useRef<HTMLSpanElement>(null);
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
  const month = chosenMonth && months.includes(chosenMonth) ? chosenMonth : months[0];
  const { items, days, base } = useMemo(
    () => monthCoverage(expenses, closes, month, today),
    [expenses, closes, month, today]
  );

  const { index, choice, choose, advance, play, replay, finished } = useMonthPlayback(
    calendar.current.auto, !portfolio && items.length > 0, days.length - 1, calendar.current.day
  );
  useEffect(() => {
    calendar.current = { month: chosenMonth, day: choice, auto: false };
  }, [calendar, chosenMonth, choice]);
  const day = days[index];

  useLayoutEffect(() => {
    if (!portfolio && wasExpanded.current) document.getElementById('holdings-link')?.focus({ preventScroll: true });
    wasExpanded.current = portfolio;
    if (!portfolio) return;
    details.current?.focus({ preventScroll: true });
    // The section has to contribute to the document height before a phone can scroll there.
    const frame = requestAnimationFrame(() => {
      details.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [portfolio, key]);

  const subject = month === today.slice(0, 7) ? 'This month’s stock gains' : monthName(month) + '’s stock gains';
  const bills = day.arrived + (day.arrived === 1 ? ' bill' : ' bills');
  const title = !items.length ? 'No bills' : !day.arrived ? 'No bills yet'
    : <>{subject}{' '}<span className="result">would cover <span ref={count}>{day.covered}</span> of {bills}.</span></>;

  return (
    <>
      <section aria-label="What stock gains would cover" className="bg-table">
        <div className="desk page">
          <div className="desk-head">
            <select aria-label="Month" value={month} onChange={event => {
              setChosenMonth(event.target.value);
              play();
            }}>
              {months.map(m => <option key={m} value={m}>{monthName(m, true)}</option>)}
            </select>
            <h2>{title}</h2>
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {finished && `${subject} would cover ${day.covered} of ${bills}.`}
            </span>
            <p className="amounts">
              <span>Stock {day.gain < 0 ? 'loss' : 'gain'} <b>{formatChange(day.gain / 100)}</b></span>
              <span>Bills <b>{formatCurrency(day.spent / 100)}</b></span>
            </p>
            {!holdings.length && <p>You hold no stocks. <Link to="#holdings" className="link">Add one</Link></p>}
          </div>
          {items.length ? (
            <PaperWall key={`bills-${month}`} count={count} items={items} days={days} index={index} advance={advance} />
          ) : (
            <Link to={`/spending?month=${month}`} className="link place-self-center">Add a bill</Link>
          )}
          <DayStrip key={month} days={days} index={index} onChange={choose} playing={!!advance} replay={replay} />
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
      <DemoFooter since={base?.date} />
    </>
  );
};
export default MonthCovered;
