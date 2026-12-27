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
    new StorageEvent('storage', { key: 'fintrack-demo', newValue: localStorage.getItem('fintrack-demo') })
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
    expect(localStorage.getItem('fintrack-demo')).toContain('Lunch in tab B');
  });

  it('takes over a save without saving it again, and keeps its own loading flag', async () => {
    const tabA = await openTab();
    const tabB = await openTab();
    tabA.dispatch(setExpensesLoading(true));
    tabB.dispatch(addExpense(lunch));

    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    announceSave();
    expect(tabA.getState().expenses.expenses).toEqual(tabB.getState().expenses.expenses);
    expect(tabA.getState().expenses.isLoading).toBe(true);
    expect(setItem).not.toHaveBeenCalled();

    tabA.dispatch(removeHolding('1'));
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('saves an undo that goes back to what another tab had saved', async () => {
    const tabA = await openTab();
    const tabB = await openTab();
    const { replaceState } = await import('../store');
    tabA.dispatch(removeHolding('4'));
    announceSave();
    const before = tabB.getState();
    tabB.dispatch(removeHolding('1'));
    tabB.dispatch(replaceState(before));
    expect((await openTab()).getState().portfolio.holdings.map((h) => h.id)).toEqual(['1', '2', '3', '5']);
  });

  it.each([
    ['unreadable', () => localStorage.setItem('fintrack-demo', '{"portfolio":')],
    ['empty', () => localStorage.setItem('fintrack-demo', '')],
    ['removed', () => localStorage.removeItem('fintrack-demo')],
  ])('keeps what it has when the saved text is %s', async (_, spoil) => {
    const tab = await openTab();
    tab.dispatch(addExpense(lunch));
    const before = tab.getState();
    spoil();
    announceSave();
    expect(tab.getState()).toBe(before);
  });
});

it.each([
  ['a list that is not one', (s) => { s.portfolio.holdings = 'none'; }],
  ['an amount that is text', (s) => { s.expenses.expenses[0].amount = '12'; }],
  ['an unknown category', (s) => { s.expenses.expenses[0].category = 'toString'; }],
  ['no watchlist', (s) => { delete s.watchlist; }],
] as [string, (saved: any) => void][])('starts with the sample data when the save has %s', async (_, spoil) => {
  localStorage.clear();
  (await openTab()).dispatch(removeHolding('1'));
  const saved = JSON.parse(localStorage.getItem('fintrack-demo')!);
  spoil(saved);
  localStorage.setItem('fintrack-demo', JSON.stringify(saved));
  expect((await openTab()).getState().portfolio.holdings).toHaveLength(5);
});

describe('store in a new month', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 30, 10));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const visit = async () => (await openTab()).getState();
  const newest = (state: Awaited<ReturnType<typeof visit>>) => state.expenses.expenses[0].date;

  it('keeps a change for the rest of the month and starts fresh in the next one', async () => {
    (await openTab()).dispatch(removeHolding('1'));
    vi.setSystemTime(new Date(2026, 0, 31, 10));
    expect((await visit()).portfolio.holdings).toHaveLength(4);

    vi.setSystemTime(new Date(2026, 1, 1, 10));
    const state = await visit();
    expect(state.portfolio.holdings).toHaveLength(5);
    expect(newest(state)).toBe('2026-02-01');
  });

  it('drops a save from before the month was stored', async () => {
    (await openTab()).dispatch(removeHolding('1'));
    const { month, ...old } = JSON.parse(localStorage.getItem('fintrack-demo')!);
    expect(month).toBe('2026-01');
    localStorage.setItem('fintrack-demo', JSON.stringify(old));
    expect((await visit()).portfolio.holdings).toHaveLength(5);
  });

  it('keeps an expense added on a page left in view past midnight', async () => {
    const tab = await openTab();
    vi.setSystemTime(new Date(2026, 1, 1, 0, 5));
    tab.dispatch(addExpense({ ...lunch, date: '2026-02-01' }));
    expect((await visit()).expenses.expenses[0].description).toBe('Lunch in tab B');
  });

  it('starts fresh in a tab that stayed open', async () => {
    const tab = await openTab();
    tab.dispatch(removeHolding('1'));
    vi.setSystemTime(new Date(2026, 1, 1, 10));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(tab.getState().portfolio.holdings).toHaveLength(5);
    expect(newest(tab.getState())).toBe('2026-02-01');
    expect(localStorage.getItem('fintrack-demo')).toBeNull();
  });
});

it('takes a reset from another tab before saving the next change', async () => {
  localStorage.clear();
  const tab = await openTab();
  tab.dispatch(removeHolding('1'));
  const oldValue = localStorage.getItem('fintrack-demo');
  localStorage.removeItem('fintrack-demo');
  window.dispatchEvent(new StorageEvent('storage', { key: 'fintrack-demo', oldValue }));
  tab.dispatch(addExpense(lunch));
  expect((await openTab()).getState().portfolio.holdings).toHaveLength(5);
});
