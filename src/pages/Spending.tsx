import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { inMonth, totalCents } from '../utils/spending';
import { Button, Modal } from '../components/common';
import { CategoryBars, ExpenseForm, ExpenseList, SpendingSummary } from '../components/spending';
import { formatCurrency, monthsBefore, parseDay, toDayString } from '../utils/formatters';
import { useCovers } from '../hooks/usePortfolio';
import { useToday } from '../hooks/useToday';
import { monthName } from '../utils/shortDay';

const Spending = () => {
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  // The dashboard links here from the month it shows
  const [chosenMonth, setChosenMonth] = useState(() => {
    const asked = new URLSearchParams(window.location.search).get('month');
    return asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : null;
  });
  const today = useToday();
  const now = parseDay(today);
  const currentMonth = today.slice(0, 7);
  // Generate month options
  const monthOptions = useMemo(() => {
    const options = [];
    const now = parseDay(`${currentMonth}-01`);
    for (let i = 0; i < 12; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      options.push({ value, label });
    }
    return options;
  }, [currentMonth]);
  const selectedMonth = chosenMonth && (chosenMonth === 'all' || monthOptions.some(({ value }) => value === chosenMonth))
    ? chosenMonth
    : currentMonth;

  const setSelectedMonth = (month: string) => setChosenMonth(month === currentMonth ? null : month);
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const covers = useCovers();
  const filteredExpenses = useMemo(() => inMonth(expenses, selectedMonth), [expenses, selectedMonth]);

  const total = totalCents(filteredExpenses) / 100;
  const monthLabel = selectedMonth === 'all'
    ? ''
    : monthName(selectedMonth, selectedMonth.slice(0, 4) !== currentMonth.slice(0, 4));

  // Carry today's day into the selected month, clamping to its last day.
  const monthsBack = monthOptions.findIndex(option => option.value === selectedMonth);
  const initialDate = toDayString(monthsBefore(now, Math.max(0, monthsBack)));

  // Show the month a new expense went into, so it doesn't seem to disappear
  const handleExpenseAdded = (date: string) => {
    const month = date.slice(0, 7);
    if (selectedMonth !== 'all') {
      setSelectedMonth(monthOptions.some(option => option.value === month) ? month : 'all');
    }
    setIsAddExpenseOpen(false);
  };

  return (
    <>
      <h1 className="sr-only">Spending Tracker</h1>
      <div className="bg-table">
        <div className="page flex flex-col gap-5 pb-8 pt-3 lg:flex-row lg:items-end lg:justify-between">
          <h2 className="headline">
            {total ? `You spent ${formatCurrency(total)}` : 'You spent nothing'}{' '}
            <span className="whitespace-nowrap">{selectedMonth === 'all' ? 'in all.' : `in ${monthLabel}.`}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <select
              aria-label="Month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="month-select"
            >
              {monthOptions.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              <option value="all">All months</option>
            </select>
            <Button size="lg" data-add className="grow lg:grow-0" onClick={() => setIsAddExpenseOpen(true)}>Add Expense</Button>
          </div>
        </div>
      </div>

      <div className="page grid items-start pb-20 gap-x-20 gap-y-14 pt-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-12 lg:sticky lg:top-8">
          <section>
            <h2 className="display mb-6 text-3xl">By category</h2>
            {filteredExpenses.length > 0 ? (
              <CategoryBars expenses={filteredExpenses} />
            ) : (
              <div>
                <p>{selectedMonth === 'all' ? 'Nothing to sort yet.' : 'Nothing was spent this month.'}</p>
                <button onClick={() => setIsAddExpenseOpen(true)} className="link mt-2">
                  Add your first expense →
                </button>
              </div>
            )}
          </section>
          {selectedMonth !== 'all' && (
            <section>
              <h2 className="display mb-5 text-3xl">Month by month</h2>
              <SpendingSummary month={selectedMonth} />
            </section>
          )}
        </div>

        <section>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="display text-3xl">Expenses</h2>
            <span className="font-semibold text-muted">
              {filteredExpenses.length} {filteredExpenses.length === 1 ? 'transaction' : 'transactions'}
            </span>
          </div>
          <ExpenseList expenses={filteredExpenses} covers={covers} />
        </section>
      </div>

      <Modal
        isOpen={isAddExpenseOpen}
        onClose={() => setIsAddExpenseOpen(false)}
        title="Add New Expense"
      >
        <ExpenseForm initialDate={initialDate} onSuccess={handleExpenseAdded} />
      </Modal>
    </>
  );
};

export default Spending;
