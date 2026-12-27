import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import expensesReducer from '../../store/expensesSlice';
import portfolioReducer from '../../store/portfolioSlice';
import Spending from '../Spending';

function renderSpending(expenses: Array<{ id: string; amount: number; category: 'food' | 'bills'; description: string; date: string }>) {
  const store = configureStore({
    reducer: { expenses: expensesReducer, portfolio: portfolioReducer },
    preloadedState: { expenses: { expenses, isLoading: false, error: null } },
  });
  return render(
    <Provider store={store}>
      <Spending />
    </Provider>
  );
}

const selectMonth = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } });

// Mid-month dates, so the result is the same in every time zone
const expenses = [
  { id: '1', amount: 20, category: 'food' as const, description: 'December lunch', date: '2026-12-10' },
  { id: '2', amount: 80, category: 'bills' as const, description: 'November power', date: '2026-11-15' },
  { id: '3', amount: 60, category: 'food' as const, description: 'Old dinner', date: '2025-06-15' },
];

describe('Spending month selector', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T17:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens a new expense on the selected month, even on March 31', () => {
    vi.setSystemTime(new Date(2024, 2, 31, 10));
    renderSpending([]);
    selectMonth('2024-02');
    fireEvent.click(screen.getByText(/Add your first expense/));
    expect(screen.getByLabelText('Date')).toHaveValue('2024-02-29');
  });

  it('compares equal cents without an up or down arrow', () => {
    renderSpending([
      { ...expenses[0], amount: 0.1 },
      { ...expenses[0], id: 'a', amount: 0.2 },
      { ...expenses[1], amount: 0.3 },
    ]);
    const comparison = screen.getByText(/vs the same days/);
    expect(comparison.textContent).toMatch(/^0.00%/);
    expect(comparison.querySelector('svg')).toBeNull();
  });

  it('lists only the selected month, matching the count', () => {
    renderSpending(expenses);
    expect(screen.getByText('1 transaction')).toBeInTheDocument();
    expect(screen.getByText('December lunch')).toBeInTheDocument();
    expect(screen.queryByText('November power')).toBeNull();

    selectMonth('2026-11');
    expect(screen.getByText('1 transaction')).toBeInTheDocument();
    expect(screen.getByText('November power')).toBeInTheDocument();
    expect(screen.queryByText('December lunch')).toBeNull();
  });

  it('says so when the selected month is empty', () => {
    renderSpending(expenses);
    selectMonth('2026-10');
    expect(screen.getByText('0 transactions')).toBeInTheDocument();
    expect(screen.getByText('No expenses in the selected month')).toBeInTheDocument();
  });

  it('lists every expense under all months, including older ones', () => {
    renderSpending(expenses);
    selectMonth('all');
    expect(screen.getByText('3 transactions')).toBeInTheDocument();
    expect(screen.getByText('December lunch')).toBeInTheDocument();
    expect(screen.getByText('Old dinner')).toBeInTheDocument();
  });

  it.each([
    ['2026-11', '2026-12-14', '2026-12'],
    ['2026-12', '2025-06-20', 'all'],
    ['all', '2026-12-14', 'all'],
  ])('with %s selected, an expense added for %s is shown under %s', (selected, date, shown) => {
    renderSpending(expenses);
    selectMonth(selected);
    fireEvent.click(screen.getByRole('button', { name: 'Add Expense' }));
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '5' } });
    fireEvent.change(screen.getByPlaceholderText(/^e\.g\./), { target: { value: 'New one' } });
    fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: date } });
    fireEvent.submit(document.querySelector('form')!);

    expect(screen.getByRole('combobox')).toHaveValue(shown);
    expect(screen.getByText('New one')).toBeInTheDocument();
  });

  it('shows a fall in spending without a plus sign', () => {
    renderSpending(expenses);
    expect(screen.getByText(/vs the same days/)).toHaveTextContent('-75.00% vs the same days of November');
  });

  it('gives the total of the selected month, not the current one', () => {
    renderSpending(expenses);
    selectMonth('2026-11');
    expect(screen.queryByText('This Month')).toBeNull();
    expect(screen.getByText('November 2026', { selector: 'p' }).nextElementSibling).toHaveTextContent('$80.00');
    expect(screen.getByText('October Total').nextElementSibling).toHaveTextContent('$0.00');
  });
});

it('keeps keyboard focus inside the expense dialog', () => {
  renderSpending(expenses);
  const open = screen.getByRole('button', { name: 'Add Expense' });
  open.focus();
  // Only a modal dialog keeps focus inside, and jsdom can't tell the two apart
  const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
  fireEvent.click(open);
  expect(showModal).toHaveBeenCalledOnce();
  showModal.mockRestore();
  const dialog = screen.getByRole('dialog');
  expect(screen.getByLabelText('Amount')).toHaveFocus();
  expect(screen.getByRole('button', { name: /Other/ })).toHaveAttribute('aria-pressed', 'true');
  fireEvent(dialog, new Event('cancel'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(open).toHaveFocus();
});

it('keeps the form open when a text selection ends outside it', () => {
  renderSpending(expenses);
  fireEvent.click(screen.getByRole('button', { name: 'Add Expense' }));
  const dialog = screen.getByRole('dialog');

  // The browser reports the click on the dialog when the press and release are on different elements
  fireEvent.mouseDown(screen.getByLabelText('Amount'));
  fireEvent.click(dialog);
  expect(screen.getByRole('dialog')).toBeInTheDocument();

  fireEvent.mouseDown(dialog);
  fireEvent.click(dialog);
  expect(screen.queryByRole('dialog')).toBeNull();
});
