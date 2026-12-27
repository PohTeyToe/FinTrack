import { useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../../store/store';
import { removeExpense } from '../../store/expensesSlice';
import { CATEGORY_CONFIG, Expense } from '../../types';
import { useToday } from '../../hooks/useToday';
import { Cover } from '../../utils/coverage';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { keepFocus } from '../../utils/keepFocus';
import { shortDay } from '../../utils/shortDay';
import { Stamp, useNotice } from '../common';

interface ExpenseListProps {
  /** Expenses to show; every stored expense when omitted */
  expenses?: Expense[];
  limit?: number;
  showDelete?: boolean;
  /** How far the stocks' gain covered each one */
  covers?: Map<string, Cover>;
}

const coverText = ({ since, percent, share }: Cover) =>
  since ? `Covered ${shortDay(since)}` : share > 0 ? `${percent}% covered` : 'Not covered';

const ExpenseList = ({ expenses: selectedExpenses, limit, showDelete = true, covers }: ExpenseListProps) => {
  const allExpenses = useSelector((state: RootState) => state.expenses.expenses);
  const expenses = selectedExpenses ?? allExpenses;
  const dispatch = useDispatch();
  const announce = useNotice();
  useToday(); // "Yesterday" has to move on at midnight

  const groupedExpenses = useMemo(() => {
    const groups = new Map<string, Expense[]>();
    for (const expense of limit ? expenses.slice(0, limit) : expenses) {
      groups.set(expense.date, [...(groups.get(expense.date) ?? []), expense]);
    }
    return [...groups].sort(([a], [b]) => b.localeCompare(a));
  }, [expenses, limit]);

  const handleRemove = (button: HTMLElement, { id, description, amount }: Expense) =>
    keepFocus(button, () =>
      announce(`Deleted ${description}, ${formatCurrency(amount)}.`, () => dispatch(removeExpense(id))));

  if (expenses.length === 0) {
    return (
      <p className="border-2 border-dashed border-ink px-6 py-12 text-center text-lg font-bold">
        {allExpenses.length === 0 ? 'No expenses recorded yet' : 'No expenses in the selected month'}
      </p>
    );
  }

  return (
    <ol className="space-y-3 sm:space-y-1.5">
      {groupedExpenses.map(([date, dateExpenses]) => (
        <li key={date} className="grid gap-x-5 gap-y-1 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
          <p className="text-sm leading-snug sm:pt-2.5">
            <span className="font-bold">{formatDate(date)}</span>{' '}
            <span className="text-muted sm:block">{formatDate(date, 'relative')}</span>
          </p>
          <ul className="space-y-1.5">
            {dateExpenses.map((expense) => {
              const cover = covers?.get(expense.id);
              return (
                <li key={expense.id} className="flex items-center gap-1">
                  <div className={`paper-row is-here tone-${expense.category} ${cover?.since ? 'is-covered' : ''}`}>
                    <span className="paper-sheet" aria-hidden="true">
                      <span className="paper-ink" style={{ clipPath: `inset(0 ${(1 - (cover?.share ?? 0)) * 100}% 0 0)` }} />
                    </span>
                    <div className="relative min-w-0 flex-1">
                      <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{expense.description}</p>
                      <p className="text-sm">{CATEGORY_CONFIG[expense.category].label}</p>
                    </div>
                    {cover?.since && <Stamp since={cover.since} />}
                    <div className="relative shrink-0 text-right">
                      <p className="narrow text-lg font-extrabold leading-tight">-{formatCurrency(expense.amount)}</p>
                      {cover && <p className={`text-[13px] font-medium ${cover.since ? 'sm:sr-only' : ''}`}>{coverText(cover)}</p>}
                    </div>
                  </div>
                  {showDelete && (
                    <button
                      onClick={(event) => handleRemove(event.currentTarget, expense)}
                      aria-label={`Delete ${expense.description}`}
                      className="remove -mr-3"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M3 3l10 10M13 3L3 13" />
                      </svg>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
};

export default ExpenseList;
