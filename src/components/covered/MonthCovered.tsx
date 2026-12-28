import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, MutableRefObject, ReactNode, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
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
const LOSS = 'Stocks are down and';
const gap = (spent: number, gain: number) => spent > 0 && spent > gain ? formatCurrency((spent - gain) / 100) + ' short' : '';

export interface DashboardProps {
  calendar: MutableRefObject<{
    month: string | null;
    day: number | null;
    auto: boolean;
    holdingsScroll?: { key: string; top: number };
  }>;
}

/** Follow the month once, or take over on any day. */
const MonthCovered = ({ calendar, children }: DashboardProps & { children: (date: string) => ReactNode }) => {
  const { hash, key } = useLocation();
  const navigation = useNavigationType();
  const portfolio = hash === '#holdings';
  const visible = useRef({ gain: 0, covered: 0 });
  const lead = useRef<HTMLSpanElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const gain = useRef<HTMLElement>(null);
  const gainLabel = useRef<HTMLSpanElement>(null);
  const drop = useRef<HTMLSpanElement>(null);
  const shortfall = useRef<HTMLSpanElement>(null);
  const [usedRuler, setUsedRuler] = useState(calendar.current.day !== null);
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

  const { index, choice, choose, advance, play, control, finished, paused } = useMonthPlayback(
    calendar.current.auto, !portfolio && items.length > 0 && holdings.length > 0, days.length - 1, calendar.current.day
  );
  useEffect(() => {
    calendar.current = { ...calendar.current, month: chosenMonth, day: choice, auto: false };
  }, [calendar, chosenMonth, choice]);
  const day = days[index];
  const previous = days[index - 1]?.gain ?? 0;
  const fell = day.gain < previous;
  // Let the number visibly start down before explaining it. Keep the cue
  // through consecutive down days so it doesn't blink between them.
  const fallingSinceYesterday = previous < (days[index - 2]?.gain ?? 0);
  const cueAt = previous - Math.ceil((previous - day.gain) / 10);

  useLayoutEffect(() => {
    if (!portfolio && wasExpanded.current) document.getElementById('holdings-link')?.focus({ preventScroll: true });
    wasExpanded.current = portfolio;
    if (!portfolio) return;
    details.current?.focus({ preventScroll: true });
    // On Back the browser can only scroll as far as the previous, shorter
    // page allowed. Restore this entry once Holdings has its full height.
    const saved = calendar.current.holdingsScroll;
    const remember = () => {
      // Closing the section can clamp scrollY to zero before effect cleanup.
      if (details.current && details.current.getBoundingClientRect().top <= 1) {
        calendar.current.holdingsScroll = { key, top: window.scrollY };
      }
    };
    const frame = requestAnimationFrame(() => {
      const section = details.current;
      if (!section) return;
      const top = section.getBoundingClientRect().top + window.scrollY;
      if (navigation === 'POP' && saved?.key === key && saved.top >= top) {
        if (window.scrollY !== saved.top) window.scrollTo({ top: saved.top, behavior: 'instant' });
      } else {
        section.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      }
      remember();
      window.addEventListener('scroll', remember, { passive: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', remember);
    };
  }, [calendar, navigation, portfolio, key]);

  const subject = month === today.slice(0, 7) ? 'This month’s stock gains' : monthName(month) + '’s stock gains';
  // Only the figures change on most frames. Keep the same DOM nodes, even
  // when a reversal takes the visible gain across zero.
  const showCoverage = useCallback((cents: number, full: number) => {
    visible.current.gain = cents;
    visible.current.covered = full;
    const phrase = cents < 0 ? LOSS : subject;
    if (lead.current && lead.current.textContent !== phrase) lead.current.textContent = phrase;
    if (count.current && count.current.textContent !== String(full)) count.current.textContent = String(full);
    const label = cents < 0 ? 'Stock loss' : 'Stock gains';
    if (gainLabel.current && gainLabel.current.textContent !== label) gainLabel.current.textContent = label;
    if (gain.current) gain.current.textContent = formatChange(cents / 100);
    if (drop.current) drop.current.hidden = !fallingSinceYesterday && cents > cueAt;
    if (shortfall.current) shortfall.current.textContent = gap(day.spent, cents);
  }, [cueAt, day.spent, fallingSinceYesterday, subject]);
  const expenseCount = day.arrived + (day.arrived === 1 ? ' expense' : ' expenses');
  const title = !items.length ? 'No expenses' : !day.arrived ? 'No expenses yet'
    : <>
      <span ref={lead}>{day.gain < 0 ? LOSS : subject}</span>{' '}
      <span className="result">would cover <span ref={count}>{day.covered}</span> of {expenseCount}.</span>
    </>;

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
            <h2>
              {!finished && title}
              <span aria-live="polite" aria-atomic="true">{finished && title}</span>
            </h2>
            <p className="amounts">
              <span className="gains">
                <span ref={gainLabel}>{day.gain < 0 ? 'Stock loss' : 'Stock gains'}</span>{' '}
                <b ref={gain}>{formatChange(day.gain / 100)}</b>
                {fell && <span ref={drop} className="drop">Stocks fell</span>}
              </span>
              <span>Expenses <b>{formatCurrency(day.spent / 100)}</b></span>
              <span ref={shortfall} className="shortfall">{gap(day.spent, day.gain)}</span>
            </p>
            {!holdings.length && <p>You hold no stocks. <Link to="#holdings" className="link">Add one</Link></p>}
          </div>
          {items.length ? (
            <PaperWall key={`expenses-${month}`} onFrame={showCoverage}
              items={items} days={days} index={index} advance={advance} paused={paused} />
          ) : (
            <Link to={`/spending?month=${month}`} className="link place-self-center">Add an expense</Link>
          )}
          <DayStrip key={month} days={days} index={index} playing={!!advance} control={control}
            pausedAt={paused ? visible.current : undefined}
            hint={finished && !usedRuler} onChange={i => {
              if (i !== index) setUsedRuler(true);
              choose(i);
            }} />
        </div>
      </section>
      {portfolio && (
        <div id="holdings" ref={details} tabIndex={-1} className="bg-table outline-none">
          <div className="page space-y-6 pb-16 pt-5">
            <Link className="link" to="/">Back to expenses</Link>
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
