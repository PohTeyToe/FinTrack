import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { inMonth, spendingByCategory } from '../utils/spending';
import { Card, CardHeader, CardTitle, Button, Modal } from '../components/common';
import { SpendingPieChart } from '../components/charts';
import { ExpenseForm, ExpenseList, SpendingSummary } from '../components/spending';
import { monthsBefore, toDayString } from '../utils/formatters';

const Spending = () => {
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const now = new Date();
  const currentMonth = toDayString(now).slice(0, 7);
  const selectedMonth = chosenMonth ?? currentMonth;
  const setSelectedMonth = (month: string) => setChosenMonth(month === currentMonth ? null : month);
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const filteredExpenses = useMemo(() => inMonth(expenses, selectedMonth), [expenses, selectedMonth]);
  const breakdown = useMemo(() => spendingByCategory(filteredExpenses), [filteredExpenses]);

  // Generate month options
  const monthOptions = useMemo(() => {
    const options = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      options.push({ value, label });
    }
    return options;
  }, [currentMonth]);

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
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Spending Tracker</h1>
          <p className="text-gray-400 mt-1">Monitor and categorize your expenses</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Month Selector */}
          <select
            aria-label="Month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-dark-700 border border-dark-500 text-white rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50"
          >
            {monthOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
            <option value="all">All months</option>
          </select>
          <Button onClick={() => setIsAddExpenseOpen(true)}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Expense
          </Button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart and Summary */}
        <div className="lg:col-span-1 space-y-6">
          <Card variant="gradient" padding="md">
            <CardHeader>
              <CardTitle>Breakdown</CardTitle>
            </CardHeader>
            {breakdown.length > 0 ? (
              <SpendingPieChart data={breakdown} />
            ) : (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="w-16 h-16 mb-4 rounded-full bg-dark-600 flex items-center justify-center">
                  <svg className="w-8 h-8 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <p className="text-gray-400 text-center">
                  {selectedMonth === 'all' ? 'No expenses recorded yet' : 'No expenses this month'}
                </p>
                <button
                  onClick={() => setIsAddExpenseOpen(true)}
                  className="mt-2 text-accent hover:text-accent-light text-sm transition-colors"
                >
                  Add your first expense →
                </button>
              </div>
            )}
          </Card>

          {/* Summary Stats */}
          {selectedMonth !== 'all' && <SpendingSummary month={selectedMonth} />}
        </div>

        {/* Expense List */}
        <div className="lg:col-span-2">
          <Card variant="default" padding="md">
            <CardHeader>
              <CardTitle>Expenses</CardTitle>
              <span className="text-sm text-gray-400">
                {filteredExpenses.length} {filteredExpenses.length === 1 ? 'transaction' : 'transactions'}
              </span>
            </CardHeader>
            <div className="max-h-[770px] overflow-y-auto pr-2 -mr-2">
              <ExpenseList expenses={filteredExpenses} />
            </div>
          </Card>
        </div>
      </div>

      {/* Add Expense Modal */}
      <Modal
        isOpen={isAddExpenseOpen}
        onClose={() => setIsAddExpenseOpen(false)}
        title="Add New Expense"
        size="md"
      >
        <ExpenseForm initialDate={initialDate} onSuccess={handleExpenseAdded} />
      </Modal>
    </div>
  );
};

export default Spending;
