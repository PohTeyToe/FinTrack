import { useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../../store/store';
import { removeExpense } from '../../store/expensesSlice';
import { CATEGORY_CONFIG, Expense } from '../../types';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Slip, useNotice } from '../common';

interface ExpenseListProps {
  /** Expenses to show; every stored expense when omitted */
  expenses?: Expense[];
  limit?: number;
  showDelete?: boolean;
}

const ExpenseList = ({ expenses: selectedExpenses, limit, showDelete = true }: ExpenseListProps) => {
  const allExpenses = useSelector((state: RootState) => state.expenses.expenses);
  const expenses = selectedExpenses ?? allExpenses;
  const dispatch = useDispatch();
  const announce = useNotice();

  const groupedExpenses = useMemo(() => {
    const groups = new Map<string, Expense[]>();
    for (const expense of limit ? expenses.slice(0, limit) : expenses) {
      groups.set(expense.date, [...(groups.get(expense.date) ?? []), expense]);
    }
    return [...groups].sort(([a], [b]) => b.localeCompare(a));
  }, [expenses, limit]);

  const handleRemove = ({ id, description, amount }: Expense) =>
    announce(`Deleted ${description}, ${formatCurrency(amount)}.`, () => dispatch(removeExpense(id)));

  if (expenses.length === 0) {
    return (
      <p className="border-2 border-dashed border-ink px-6 py-12 text-center text-lg font-bold">
        {allExpenses.length === 0 ? 'No expenses recorded yet' : 'No expenses in the selected month'}
      </p>
    );
  }

  return (
    <ol className="border-b border-rule">
      {groupedExpenses.map(([date, dateExpenses]) => (
        <li key={date} className="grid gap-x-6 border-t border-rule py-1.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
          <p className="pt-2 text-sm leading-snug sm:pt-2">
            <span className="font-bold">{formatDate(date)}</span>{' '}
            <span className="text-muted sm:block">{formatDate(date, 'relative')}</span>
          </p>
          <ul>
            {dateExpenses.map((expense) => {
              const { label } = CATEGORY_CONFIG[expense.category];
              return (
                <li key={expense.id} className="flex items-center gap-3 py-1.5">
                  <Slip category={expense.category} className="h-8 w-8" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{expense.description}</p>
                    <p className="text-sm text-muted">{label}</p>
                  </div>
                  <span className="narrow shrink-0 text-lg font-extrabold">-{formatCurrency(expense.amount)}</span>
                  {showDelete && (
                    <button
                      onClick={() => handleRemove(expense)}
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
