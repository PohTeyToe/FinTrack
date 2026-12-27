import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { RootState } from '../../store/store';
import { CATEGORY_CONFIG } from '../../types';
import { holdingsCloses } from '../../data/sampleData';
import { formatChange, formatCurrency, formatPercent, getChangeColor, monthsBefore, parseDay, toDayString } from '../../utils/formatters';
import { inMonth, spendingByCategory } from '../../utils/spending';
import { monthCoverage, coveredSince } from '../../utils/coverage';
import { monthName, shortDay } from '../../utils/shortDay';
import { Slip } from '../common';
import DayStrip from './DayStrip';
import PaperWall from './PaperWall';

// The prices go back a year, so the first of its months has no close before it to count from
const FEWEST_MONTHS = 3;
const MOST_MONTHS = 12;
// A month that has only just begun has no story yet, so the one before it opens first
const ENOUGH_EXPENSES = 5;

const Arrow = ({ back = false }) => (
  <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
    <path d={back ? 'M14 8H3M8 2.5L2.5 8 8 13.5' : 'M2 8h11M8 2.5L13.5 8 8 13.5'} />
  </svg>
);

/** Drag through a month to see which expenses the holdings' gain covers */
const MonthCovered = () => {
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);
  const today = toDayString(new Date());
  const closes = useMemo(() => holdingsCloses(holdings, parseDay(today)), [holdings, today]);

  const months = useMemo(() => {
    const first = parseDay(`${today.slice(0, 7)}-01`);
    const all = Array.from({ length: MOST_MONTHS }, (_, i) => toDayString(monthsBefore(first, i)).slice(0, 7));
    const oldest = all.reduce((last, month, i) => (inMonth(expenses, month).length ? i : last), 0);
    return all.slice(0, Math.max(FEWEST_MONTHS, oldest + 1));
  }, [today, expenses]);

  // Until a month is chosen this follows the data, so a reset also brings the right month back
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const opening = inMonth(expenses, months[0]).length < ENOUGH_EXPENSES && inMonth(expenses, months[1]).length >= ENOUGH_EXPENSES ? 1 : 0;
  const back = chosenMonth && months.includes(chosenMonth) ? months.indexOf(chosenMonth) : opening;
  const month = months[back];
  const { items, days, base } = useMemo(
    () => monthCoverage(expenses, closes, month, today),
    [expenses, closes, month, today]
  );

  // null stands for the latest day, so a new day or month needs no correction
  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [touched, setTouched] = useState(false);
  const last = days.length - 1;
  const index = Math.min(chosenDay ?? last, last);
  const day = days[index];

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setChosenDay(index + 1), 170);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  const goToDay = useCallback((next: number) => {
    setPlaying(false);
    setTouched(true);
    setChosenDay(next);
  }, []);
  const goToMonth = (next: number) => {
    setPlaying(false);
    setPicked(null);
    setChosenDay(null);
    setChosenMonth(months[next]);
  };
  const play = () => {
    if (playing) return setPlaying(false);
    setPicked(null);
    setTouched(true);
    setChosenDay(0);
    setPlaying(true);
  };
  const pick = useCallback((id: string) => setPicked((now) => (now === id ? null : id)), []);

  const gap = day.gain - day.spent;
  const pickedItem = items.find(({ expense }) => expense.id === picked);
  const pickedSince = pickedItem && coveredSince(pickedItem, days, index);
  const breakdown = useMemo(() => spendingByCategory(inMonth(expenses, month)), [expenses, month]);
  const { close } = day;
  const baseDate = base?.date;
  const closePercent = close && close.value !== close.change ? (close.change / (close.value - close.change)) * 100 : 0;

  return (
    <section className="hero" aria-label="What your stocks covered">
      <div className="hero-head">
        <h2 className="headline in-lines">
          {items.length ? (
            <>
              <span>Your stocks covered </span>
              <span><b>{day.covered} of {day.arrived}</b> {day.arrived === 1 ? 'expense' : 'expenses'} </span>
              <span className="whitespace-nowrap">by {shortDay(day.date)}.</span>
            </>
          ) : (
            <><span>In {monthName(month)} </span><span>there is nothing </span><span>to cover.</span></>
          )}
        </h2>
        <div className="month-step">
          <button type="button" className="round" aria-label="Earlier month" disabled={back === months.length - 1} onClick={() => goToMonth(back + 1)}>
            <Arrow back />
          </button>
          <span className="month-name" aria-live="polite">{monthName(month, true)}</span>
          <button type="button" className="round" aria-label="Later month" disabled={back === 0} onClick={() => goToMonth(back - 1)}>
            <Arrow />
          </button>
          <button type="button" className="round" aria-label={playing ? 'Stop' : `Play ${monthName(month)}`} title={playing ? 'Stop' : `Play ${monthName(month)}`} onClick={play}>
            <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true">
              {playing ? <path d="M3 2h4v12H3zm6 0h4v12H9z" /> : <path d="M4 1.5L14.5 8 4 14.5z" />}
            </svg>
          </button>
        </div>
      </div>

      <p className="hero-note" aria-live="polite">
        {pickedItem ? (
          <>
            <strong>{pickedItem.expense.description}, {formatCurrency(pickedItem.expense.amount)}</strong>{' '}
            came in on {shortDay(pickedItem.expense.date)}.{' '}
            {pickedItem.expense.date > day.date
              ? `On ${shortDay(day.date)} it is still to come.`
              : pickedSince
                ? `The gain has covered it since ${shortDay(pickedSince)}.`
                : `On ${shortDay(day.date)} the gain doesn't cover all of it.`}
          </>
        ) : holdings.length ? (
          <>
            Gains since {baseDate ? shortDay(baseDate) : 'the month before'} cover the oldest expense first. On paper only:
            nothing is sold.
          </>
        ) : (
          <>You hold no stocks, so there is no gain to cover anything. <a href="#holdings" className="link">Add one below</a></>
        )}
      </p>

      {items.length > 0 ? (
        <PaperWall items={items} days={days} index={index} base={base} picked={picked} onPick={pick} />
      ) : (
        <div className={`empty-slip ${day.gain > 0 ? 'is-gain' : day.gain < 0 ? 'is-loss' : ''}`}>
          <p className="empty-figure">
            {day.gain > 0 ? `${formatCurrency(day.gain / 100)} to spare` : day.gain < 0 ? `Down ${formatCurrency(-day.gain / 100)}` : 'A blank month'}
          </p>
          <p>
            {monthName(month)} has no expenses{holdings.length > 0 && baseDate && `. This is what the stocks did since ${shortDay(baseDate)}`}.
          </p>
          <Link to="/spending" className="link">Add an expense →</Link>
        </div>
      )}

      <div className="hero-card">
        <div className="worth">
          <p className="worth-value">
            <span className="sr-only">Your portfolio: </span>
            {formatCurrency((close?.value ?? 0) / 100)}
          </p>
          {close && holdings.length > 0 && (
            <>
              <p className={`worth-change ${getChangeColor(close.change)}`}>
                {formatChange(close.change / 100)} ({formatPercent(closePercent)}) <span className="text-muted">on {shortDay(close.date)}</span>
              </p>
              {close.mover && (
                <p className="mover">
                  <span className="mover-label">Biggest move</span>{' '}
                  <span className={`mover-tag ${close.change < 0 ? 'is-down' : ''}`}>
                    {close.mover.symbol} {formatChange(close.mover.change / 100)}
                  </span>
                </p>
              )}
            </>
          )}
          <a href="#holdings" className="link worth-link">
            {holdings.length ? `${holdings.length} ${holdings.length === 1 ? 'holding' : 'holdings'}` : 'Add a stock'} ↓
          </a>
        </div>
        <dl className="sums">
          <div>
            <dt><i className="key-line" />{day.gain < 0 ? 'Down' : 'Gained'}</dt>
            <dd>{formatChange(day.gain / 100)}</dd>
          </div>
          <div>
            <dt><i className="key-block" />Spent</dt>
            <dd>{formatCurrency(day.spent / 100)}</dd>
          </div>
          <div>
            <dt>{gap < 0 ? 'Short' : 'To spare'}</dt>
            <dd>{formatCurrency(Math.abs(gap) / 100)}</dd>
          </div>
        </dl>
        <DayStrip days={days} index={index} onChange={goToDay} marked={pickedItem?.expense.date} hint={touched ? undefined : 'Drag back in time'} />
      </div>

      {breakdown.length > 0 && (
        <ul className="category-key" aria-label={`Spending by category in ${monthName(month)}`}>
          {breakdown.map(({ category, amount, percentage }) => (
            <li key={category}>
              <Slip category={category} className="h-8 w-8" />
              <span className="min-w-0">
                <span className="block truncate">{CATEGORY_CONFIG[category].label}</span>
                <strong>{formatCurrency(amount)}</strong> <small>{percentage.toFixed(1)}%</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default MonthCovered;
