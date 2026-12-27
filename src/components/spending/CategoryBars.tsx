import { useMemo } from 'react';
import { CATEGORY_CONFIG, Expense } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { spendingByCategory, totalCents } from '../../utils/spending';
import { Slip } from '../common';

/** A bar per category, cut into its expenses: a few big ones or many small ones */
const CategoryBars = ({ expenses }: { expenses: Expense[] }) => {
  const breakdown = useMemo(() => spendingByCategory(expenses), [expenses]);
  const most = breakdown[0]?.amount ?? 0;

  return (
    <div>
      <ul className="space-y-5">
        {breakdown.map(({ category, amount, percentage }) => {
          const { label, color } = CATEGORY_CONFIG[category];
          const pieces = expenses.filter((e) => e.category === category).sort((a, b) => b.amount - a.amount);
          return (
            <li key={category}>
              <div className="flex items-center gap-2.5">
                <Slip category={category} />
                <span className="flex-1 font-semibold">{label}</span>
                <span className="text-sm text-muted">{percentage.toFixed(1)}%</span>
                <span className="narrow w-24 text-right text-lg font-extrabold">{formatCurrency(amount)}</span>
              </div>
              <div className="mt-1.5 flex h-7 min-w-[8px] overflow-hidden border-2 border-ink" style={{ width: `${(amount / most) * 100}%`, backgroundColor: color }} aria-hidden="true">
                {pieces.map((piece) => (
                  <span
                    key={piece.id}
                    title={`${piece.description}, ${formatCurrency(piece.amount)}`}
                    className={`min-w-0 last:border-r-0 hover:bg-ink/15 ${piece.amount / most > 0.015 ? 'border-r-2 border-ink' : ''}`}
                    style={{ flex: `${piece.amount} 0 0px` }}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-6 flex items-baseline justify-between border-t-2 border-ink pt-2">
        <p className="font-semibold">Total Spending</p>
        <p className="narrow text-2xl font-extrabold">{formatCurrency(totalCents(expenses) / 100)}</p>
      </div>
    </div>
  );
};

export default CategoryBars;
