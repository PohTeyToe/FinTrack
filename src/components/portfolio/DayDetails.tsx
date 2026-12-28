import { Close } from '../../data/sampleData';
import { MonthDay } from '../../utils/coverage';
import { formatChange, formatCurrency, formatPercent, getChangeColor } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';

/** A historical snapshot, separate from the current holdings below it. */
const DayDetails = ({ day, base, latest }: { day: MonthDay; base: Close | null; latest?: Close }) => {
  const { close, gain, spent } = day;
  const gap = gain - spent;
  const percent = close && close.value !== close.change ? (close.change / (close.value - close.change)) * 100 : 0;
  return (
    <section className="receipt snapshot" aria-label="Expense coverage">
      <h2 className="display text-2xl">{shortDay(day.date)} snapshot</h2>
      {close && (
        <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
          {close.date !== latest?.date && (
            <>
              <b className="narrow text-3xl">{formatCurrency(close.value / 100)}</b>
              <p className={`font-semibold ${getChangeColor(close.change)}`}>
                {formatChange(close.change / 100)} ({formatPercent(percent)}) on {shortDay(close.date)}
              </p>
            </>
          )}
          {close.mover && (
            <p>{close.change < 0 ? 'Biggest loss' : 'Biggest gain'} on {shortDay(close.date)}{' '}
              <b>{close.mover.symbol} {formatChange(close.mover.change / 100)}</b>
            </p>
          )}
        </div>
      )}
      <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3 border-t-2 border-dashed border-ink/40 pt-4 [&_dd]:text-xl [&_dd]:font-bold">
        <div><dt>Stock change{base && ` since ${shortDay(base.date)}`}</dt><dd>{formatChange(gain / 100)}</dd></div>
        <div><dt>Spent</dt><dd>{formatCurrency(spent / 100)}</dd></div>
        <div><dt>{gap < 0 ? 'Still to cover' : 'To spare'}</dt><dd>{formatCurrency(Math.abs(gap) / 100)}</dd></div>
      </dl>
      {gain < 0 && close && base && (
        <>
          <p className="mt-5">Your stocks are down <b>{formatCurrency(-gain / 100)}</b> since {shortDay(base.date)}. Gains must make that up first.</p>
          <ul aria-label="Change by stock" className="mt-2 flex flex-wrap gap-x-6">
            {Object.entries(close.worth).map(([symbol, cents]) => (
              <li key={symbol}>{symbol} <b>{formatChange((cents - (base.worth[symbol] ?? cents)) / 100)}</b></li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-sm">Current shares at made-up weekday prices.</p>
    </section>
  );
};

export default DayDetails;
