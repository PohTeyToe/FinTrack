import { CATEGORY_CONFIG, Expense, ExpenseCategory, SpendingByCategory } from '../types';

export const inMonth = (expenses: Expense[], month: string) =>
  month === 'all' ? expenses : expenses.filter(expense => expense.date.slice(0, 7) === month);

export const totalCents = (expenses: Expense[]) =>
  expenses.reduce((sum, expense) => sum + Math.round(expense.amount * 100), 0);

/** Use the same category totals on the dashboard and the spending page. */
export function spendingByCategory(expenses: Expense[]): SpendingByCategory[] {
  const totals = new Map<ExpenseCategory, number>();
  for (const { category, amount } of expenses) {
    totals.set(category, (totals.get(category) ?? 0) + Math.round(amount * 100));
  }
  const total = totalCents(expenses);
  return Array.from(totals, ([category, cents]) => ({
    category,
    amount: cents / 100,
    percentage: total ? cents * 100 / total : 0,
    color: CATEGORY_CONFIG[category].color,
  })).sort((a, b) => b.amount - a.amount);
}
