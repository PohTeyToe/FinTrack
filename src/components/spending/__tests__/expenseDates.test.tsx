import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import expensesReducer from '../../../store/expensesSlice';
import { formatDate } from '../../../utils/formatters';
import ExpenseForm from '../ExpenseForm';
import SpendingSummary from '../SpendingSummary';

function makeStore(expenses: Array<{ id: string; amount: number; category: 'food' | 'bills'; description: string; date: string }>) {
  return configureStore({
    reducer: { expenses: expensesReducer },
    preloadedState: { expenses: { expenses, isLoading: false, error: null } },
  });
}

// A stored day must mean that calendar day west of UTC, where a bare date string parses to the evening before
describe('expense dates in Toronto', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Toronto');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T20:00:00-05:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('runs in the pinned time zone', () => {
    expect(new Date().getTimezoneOffset()).toBe(300);
  });

  it('labels a day by its own date at any time of day', () => {
    for (const time of ['00:30', '09:00', '15:00', '23:30']) {
      vi.setSystemTime(new Date(`2026-12-25T${time}:00-05:00`));
      expect(formatDate('2026-12-25')).toBe('Dec 25, 2026');
      expect(formatDate('2026-12-25', 'relative')).toBe('Today');
      expect(formatDate('2026-12-24', 'relative')).toBe('Yesterday');
    }
  });

  it('counts days across daylight-saving changes', () => {
    vi.setSystemTime(new Date('2026-03-09T00:30:00-04:00'));
    expect(formatDate('2026-03-08', 'relative')).toBe('Yesterday');
    vi.setSystemTime(new Date('2026-11-02T23:30:00-05:00'));
    expect(formatDate('2026-11-01', 'relative')).toBe('Yesterday');
  });

  it('names the year of the month before January', () => {
    vi.setSystemTime(new Date('2027-01-05T09:00:00-05:00'));
    const store = makeStore([
      { id: '1', amount: 20, category: 'food', description: 'Lunch', date: '2027-01-02' },
      { id: '2', amount: 40, category: 'food', description: 'Dinner', date: '2026-12-02' },
    ]);
    render(
      <Provider store={store}>
        <SpendingSummary />
      </Provider>
    );
    expect(screen.getByText('December 2026 Total')).toBeInTheDocument();
    expect(screen.getByText(/vs the same days of December 2026/)).toHaveTextContent('-50.00%');
  });

  it('counts the 1st in its own month', () => {
    const store = makeStore([
      { id: '1', amount: 1000, category: 'bills', description: 'Rent', date: '2026-12-01' },
      { id: '2', amount: 30, category: 'food', description: 'Lunch', date: '2026-11-30' },
      { id: '3', amount: 500, category: 'bills', description: 'Rent', date: '2026-11-01' },
    ]);
    render(
      <Provider store={store}>
        <SpendingSummary />
      </Provider>
    );
    expect(screen.getByText('This Month').nextElementSibling).toHaveTextContent('$1,000.00');
    expect(screen.getByText('November Total').nextElementSibling).toHaveTextContent('$530.00');
  });

  it('defaults a new expense to the local day in the evening', () => {
    const store = makeStore([]);
    const { container } = render(
      <Provider store={store}>
        <ExpenseForm />
      </Provider>
    );
    const dateInput = container.querySelector('input[type="date"]') as HTMLInputElement;
    expect(dateInput.value).toBe('2026-12-25');
    expect(dateInput.max).toBe('2026-12-25');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '10' } });
    fireEvent.click(screen.getByText('Add Expense'));
    expect(store.getState().expenses.expenses[0].date).toBe('2026-12-25');
    expect(dateInput.value).toBe('2026-12-25');
  });

  it('generates demo expenses no later than the local day', () => {
    vi.setSystemTime(new Date('2026-12-22T20:00:00-05:00')); // already the 23rd in UTC, which has an expense
    const { expenses } = expensesReducer(undefined, { type: '@@INIT' });
    expect(expenses[0].date).toBe('2026-12-22');
  });
});

describe('expense date box', () => {
  it.each([
    ['no date', ''],
    ['the year 26', '0026-12-25'],
  ])('does not save an expense with %s', (_, badDate) => {
    const store = makeStore([]);
    const { container } = render(
      <Provider store={store}>
        <ExpenseForm />
      </Provider>
    );
    const dateInput = container.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '10' } });

    // Clicked, because fireEvent.submit would skip the form's own checks
    fireEvent.change(dateInput, { target: { value: badDate } });
    fireEvent.click(screen.getByText('Add Expense'));
    expect(store.getState().expenses.expenses).toEqual([]);

    fireEvent.change(dateInput, { target: { value: '2024-02-10' } });
    fireEvent.click(screen.getByText('Add Expense'));
    expect(store.getState().expenses.expenses.map((e) => e.date)).toEqual(['2024-02-10']);
  });
});
