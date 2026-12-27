import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../../store/store';
import { formatCurrency, formatPercent, toDayString } from '../../utils/formatters';
import { inMonth, totalCents } from '../../utils/spending';
import { Card } from '../common';

interface SpendingSummaryProps {
  /** YYYY-MM; the current month when omitted */
  month?: string;
}

const SpendingSummary = ({ month }: SpendingSummaryProps) => {
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const today = toDayString(new Date());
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

  const { total, previousTotal, percentChange } = useMemo(() => {
    const currentCents = totalCents(inMonth(expenses, shownMonth));
    const before = inMonth(expenses, previousMonth);
    // A month still under way is compared with the same days of the one before it
    const comparable = isCurrent ? before.filter((e) => e.date.slice(8) <= today.slice(8)) : before;

    const priorCents = totalCents(comparable);
    return {
      total: currentCents / 100,
      previousTotal: totalCents(before) / 100,
      percentChange: priorCents ? (currentCents - priorCents) * 100 / priorCents : null,
    };
  }, [expenses, shownMonth, previousMonth, isCurrent, today]);

  const isSpendingUp = percentChange !== null && percentChange > 0;

  return (
    <div className="space-y-4">
      {/* Monthly Total Card */}
      <Card variant="gradient" padding="md">
        <p className="text-sm text-gray-400 mb-1">
          {isCurrent ? 'This Month' : new Date(year, monthNumber - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </p>
        <p className="text-3xl font-bold text-white">{formatCurrency(total)}</p>
        {percentChange !== null && (
          <p className={`text-sm mt-2 flex items-center gap-1 ${percentChange === 0 ? 'text-gray-400' : isSpendingUp ? 'text-loss' : 'text-gain'}`}>
            {percentChange !== 0 && <svg className={`w-4 h-4 ${isSpendingUp ? '' : 'rotate-180'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
            </svg>}
            {formatPercent(percentChange)} vs {isCurrent ? `the same days of ${previousName}` : previousName}
          </p>
        )}
      </Card>

      {/* Month before */}
      <Card variant="default" padding="sm">
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-400">{previousName} Total</p>
          <p className="text-sm font-medium text-white">{formatCurrency(previousTotal)}</p>
        </div>
      </Card>

    </div>
  );
};

export default SpendingSummary;
