import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../../store/store';
import { useToday } from '../../hooks/useToday';
import { formatCurrency, formatPercent, toDayString } from '../../utils/formatters';
import { inMonth, totalCents } from '../../utils/spending';

interface SpendingSummaryProps {
  /** YYYY-MM; the current month when omitted */
  month?: string;
}

const SpendingSummary = ({ month }: SpendingSummaryProps) => {
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const today = useToday();
  const shownMonth = month ?? today.slice(0, 7);
  const isCurrent = shownMonth === today.slice(0, 7);

  const [year, monthNumber] = shownMonth.split('-').map(Number);
  const previous = new Date(year, monthNumber - 2, 1);
  const previousMonth = toDayString(previous).slice(0, 7);
  // January is compared with a month of the year before, so that one says its year
  const previousName = previous.toLocaleDateString('en-US', {
    month: 'long',
    year: previous.getFullYear() === year ? undefined : 'numeric',
  });

  const { total, previousTotal, comparedTotal, percentChange } = useMemo(() => {
    const currentCents = totalCents(inMonth(expenses, shownMonth));
    const before = inMonth(expenses, previousMonth);
    // A month still under way is compared with the same days of the one before it
    const comparable = isCurrent ? before.filter((e) => e.date.slice(8) <= today.slice(8)) : before;

    const priorCents = totalCents(comparable);
    return {
      total: currentCents / 100,
      previousTotal: totalCents(before) / 100,
      comparedTotal: priorCents / 100,
      percentChange: priorCents ? (currentCents - priorCents) * 100 / priorCents : null,
    };
  }, [expenses, shownMonth, previousMonth, isCurrent, today]);

  const isSpendingUp = percentChange !== null && percentChange > 0;

  const widest = Math.max(total, previousTotal) || 1;
  const share = (amount: number) => `${(amount / widest) * 100}%`;
  const name = isCurrent
    ? 'This Month'
    : new Date(year, monthNumber - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-semibold">{name}</p>
          <p className="narrow text-2xl font-extrabold">{formatCurrency(total)}</p>
        </div>
        <div className="mt-1 h-4 bg-ink" style={{ width: share(total) }} aria-hidden="true" />
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-semibold">{previousName} Total</p>
          <p className="narrow text-2xl font-extrabold">{formatCurrency(previousTotal)}</p>
        </div>
        {/* Solid up to the same day, outlined for the rest of that month */}
        <div className="mt-1 flex h-4 border-2 border-ink" style={{ width: share(previousTotal) }} aria-hidden="true">
          <div className="bg-ink/40" style={{ width: `${previousTotal ? (comparedTotal / previousTotal) * 100 : 0}%` }} />
        </div>
      </div>
      {percentChange !== null && (
        <p className={`flex items-center gap-1.5 font-bold ${percentChange === 0 ? 'text-muted' : isSpendingUp ? 'text-loss' : 'text-gain'}`}>
          {percentChange !== 0 && (
            <svg className={`h-4 w-4 shrink-0 ${isSpendingUp ? '' : 'rotate-180'}`} fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 11l7-7 7 7M12 4v17" />
            </svg>
          )}
          {formatPercent(percentChange)} vs {isCurrent ? `the same days of ${previousName}` : previousName}
        </p>
      )}
    </div>
  );
};

export default SpendingSummary;
