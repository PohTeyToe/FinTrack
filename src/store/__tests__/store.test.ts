import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { addExpense, setExpensesLoading } from '../expensesSlice';
import { removeHolding } from '../portfolioSlice';

// Each fresh copy of the store stands for one open tab
const openTab = async () => {
  vi.resetModules();
  return (await import('../store')).store;
};

// A browser tells the other tabs about a save; jsdom has only one window, so the tests do it by hand
const announceSave = () =>
  window.dispatchEvent(
    new StorageEvent('storage', { key: 'fintrack-state', newValue: localStorage.getItem('fintrack-state') })
  );

const lunch = { amount: 50, category: 'food' as const, description: 'Lunch in tab B', date: '2026-12-24' };

describe('store with two tabs open', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps the changes made in both tabs', async () => {
    const tabA = await openTab();
    const tabB = await openTab();

    // Give a delayed save time to happen, so only the overwriting is tested here
    vi.useFakeTimers();
    tabB.dispatch(addExpense(lunch));
    vi.advanceTimersByTime(2000);
    announceSave();
    tabA.dispatch(removeHolding('1'));
    vi.advanceTimersByTime(2000);
    vi.useRealTimers();

    const { expenses, portfolio } = (await openTab()).getState();
    expect(expenses.expenses.map((e) => e.description)).toContain('Lunch in tab B');
    expect(portfolio.holdings.map((h) => h.id)).toEqual(['2', '3', '4', '5']);
  });

  it('saves a change straight away', async () => {
    const tab = await openTab();
    tab.dispatch(addExpense(lunch));
    expect(localStorage.getItem('fintrack-state')).toContain('Lunch in tab B');
  });

  it('takes over a save without saving it again, and keeps its own loading flag', async () => {
    const tabA = await openTab();
    const tabB = await openTab();
    tabA.dispatch(setExpensesLoading(true));
    tabB.dispatch(addExpense(lunch));

    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    announceSave();
    expect(tabA.getState().expenses.expenses).toEqual(tabB.getState().expenses.expenses);
    expect(tabA.getState().portfolio.historicalData).toEqual(tabB.getState().portfolio.historicalData);
    expect(tabA.getState().expenses.isLoading).toBe(true);
    expect(setItem).not.toHaveBeenCalled();

    tabA.dispatch(removeHolding('1'));
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['unreadable', () => localStorage.setItem('fintrack-state', '{"portfolio":')],
    ['empty', () => localStorage.setItem('fintrack-state', '')],
    ['removed', () => localStorage.removeItem('fintrack-state')],
  ])('keeps what it has when the saved text is %s', async (_, spoil) => {
    const tab = await openTab();
    tab.dispatch(addExpense(lunch));
    const before = tab.getState();
    spoil();
    announceSave();
    expect(tab.getState()).toBe(before);
  });
});
