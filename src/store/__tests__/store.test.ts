import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { addExpense, setExpensesLoading } from '../expensesSlice';
import { removeHolding } from '../portfolioSlice';

// Closes every tab after a test, or it would answer the saves of the next one
let opened: [string, EventListenerOrEventListenerObject][] = [];
const listen = window.addEventListener.bind(window);
window.addEventListener = (type: string, listener: EventListenerOrEventListenerObject) => {
  opened.push([type, listener]);
  listen(type, listener);
};
afterEach(() => {
  opened.forEach(([type, listener]) => window.removeEventListener(type, listener));
  opened = [];
});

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
    const { undoLast } = await import('../store');
    tabA.dispatch(removeHolding('4'));
    announceSave();
    tabB.dispatch(removeHolding('1'));
    tabB.dispatch(undoLast());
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
  ['a day that does not exist', (s) => { s.expenses.expenses[0].date = '2026-12-45'; }],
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

describe('two tabs that do not hear of each other in time', () => {
  beforeEach(() => localStorage.clear());

  const ids = (tab: Awaited<ReturnType<typeof openTab>>) => tab.getState().portfolio.holdings.map((h) => h.id);
  const saved = async () => ids(await openTab());

  it('applies each change to the newest copy, not to its own', async () => {
    const [tabA, tabB] = [await openTab(), await openTab()];
    tabA.dispatch(removeHolding('4'));
    tabB.dispatch(removeHolding('3'));
    expect(ids(tabB)).toEqual(['1', '2', '5']);
    expect(await saved()).toEqual(['1', '2', '5']);
  });

  it('applies its change again when another tab has written over it', async () => {
    const [tabA, tabB] = [await openTab(), await openTab()];
    tabB.dispatch(removeHolding('3'));
    const withoutA = localStorage.getItem('fintrack-demo')!;
    localStorage.clear();
    tabA.dispatch(removeHolding('4'));
    localStorage.setItem('fintrack-demo', withoutA); // B had not seen A's write yet
    announceSave();
    expect(ids(tabA)).toEqual(['1', '2', '5']);
    expect(ids(tabB)).toEqual(['1', '2', '5']);
    expect(await saved()).toEqual(['1', '2', '5']);
  });

  it('does not apply a change twice when the saved copy was cleared and written anew', async () => {
    const [tabA, tabB] = [await openTab(), await openTab()];
    tabA.dispatch(addExpense(lunch));
    announceSave(); // B has it now
    localStorage.removeItem('fintrack-demo'); // by hand, and nobody is told
    tabB.dispatch(removeHolding('4'));
    announceSave();
    for (const tab of [tabA, tabB, await openTab()]) {
      expect(tab.getState().expenses.expenses.filter((e) => e.description === lunch.description)).toHaveLength(1);
      expect(ids(tab)).toEqual(['1', '2', '3', '5']);
    }
  });

  it('does not apply a change twice when a tab with an older version saves without a list of steps', async () => {
    const tab = await openTab();
    tab.dispatch(addExpense(lunch));
    const { steps, ...older } = JSON.parse(localStorage.getItem('fintrack-demo')!);
    expect(steps).toHaveLength(1);
    localStorage.setItem('fintrack-demo', JSON.stringify(older));
    announceSave();
    tab.dispatch(removeHolding('4'));
    const { expenses, portfolio } = (await openTab()).getState();
    expect(expenses.expenses.filter((e) => e.description === lunch.description)).toHaveLength(1);
    expect(portfolio.holdings).toHaveLength(4);
  });

  it('keeps the ids of the last 50 steps only', async () => {
    const tab = await openTab();
    for (let i = 0; i < 60; i++) tab.dispatch(addExpense({ ...lunch, amount: i + 1 }));
    expect(JSON.parse(localStorage.getItem('fintrack-demo')!).steps).toHaveLength(50);
    expect(tab.getState().expenses.expenses.filter((e) => e.description === lunch.description)).toHaveLength(60);
  });

  it('puts a reset and a change one after the other, the same in both tabs', async () => {
    const { resetDemo } = await import('../store');
    const [tabA, tabB] = [await openTab(), await openTab()];
    tabA.dispatch(removeHolding('4'));
    tabA.dispatch(resetDemo());
    tabB.dispatch(removeHolding('3')); // B still shows the sample without having heard of either
    announceSave();
    expect(ids(tabA)).toEqual(['1', '2', '4', '5']);
    expect(ids(tabB)).toEqual(['1', '2', '4', '5']);
  });

  it('takes back its own change only', async () => {
    const tabA = await openTab();
    const { undoLast } = await import('../store');
    const { addHolding } = await import('../portfolioSlice');
    const { quoteOf, SAMPLE_STOCKS } = await import('../../data/sampleData');
    const apple = { ...quoteOf(SAMPLE_STOCKS[0]), avgCost: 100 };
    tabA.dispatch(addHolding({ ...apple, shares: 5 }));
    const undo = undoLast();
    const tabB = await openTab();
    tabB.dispatch(addHolding({ ...apple, shares: 2 }));
    tabB.dispatch(removeHolding('2'));
    announceSave();
    tabA.dispatch(undo);
    const [first] = tabA.getState().portfolio.holdings;
    expect(first.shares).toBe(17);
    expect(first.shares * first.avgCost).toBeCloseTo(15 * 142.5 + 200, 2);
    expect(ids(tabA)).toEqual(['1', '3', '4', '5']);
  });

  it('puts a row back in its old place, also when its neighbour is gone', async () => {
    const tabA = await openTab();
    const { undoLast } = await import('../store');
    tabA.dispatch(removeHolding('3'));
    const undo = undoLast();
    const tabB = await openTab();
    tabB.dispatch(removeHolding('1'));
    tabB.dispatch(removeHolding('4'));
    announceSave();
    tabA.dispatch(undo);
    expect(ids(tabA)).toEqual(['2', '3', '5']);
  });

  it('takes back a reset row by row, in the old order', async () => {
    const tab = await openTab();
    const { resetDemo, undoLast } = await import('../store');
    tab.dispatch(removeHolding('2'));
    tab.dispatch(addExpense(lunch));
    const before = tab.getState();
    tab.dispatch(resetDemo());
    tab.dispatch(undoLast());
    expect(tab.getState().portfolio).toEqual(before.portfolio);
    expect(tab.getState().expenses).toEqual(before.expenses);
  });

  it('keeps a change that did not fit, and saves it on the newest copy once there is room', async () => {
    const [tabA, tabB] = [await openTab(), await openTab()];
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    tabA.dispatch(removeHolding('4'));
    expect(ids(tabA)).toEqual(['1', '2', '3', '5']);
    full.mockRestore();
    expect(localStorage.getItem('fintrack-demo')).toBeNull();
    tabB.dispatch(removeHolding('3'));
    tabA.dispatch(addExpense(lunch));
    expect(ids(tabA)).toEqual(['1', '2', '5']);
    expect(await saved()).toEqual(['1', '2', '5']);
  });

  it('waits for its turn where the browser has locks', async () => {
    const turns: (() => void)[] = [];
    vi.stubGlobal('navigator', { locks: { request: (_: string, __: object, turn: () => void) => { turns.push(turn); return Promise.resolve(); } } });
    try {
      const tab = await openTab();
      tab.dispatch(removeHolding('4'));
      expect(ids(tab)).toEqual(['1', '2', '3', '5']);
      expect(localStorage.getItem('fintrack-demo')).toBeNull();
      turns.forEach((turn) => turn());
      expect(await saved()).toEqual(['1', '2', '3', '5']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('saves what still waits for its turn when the page is closed', async () => {
    vi.stubGlobal('navigator', { locks: { request: () => new Promise(() => {}) } }); // another tab holds it
    try {
      const tab = await openTab();
      tab.dispatch(removeHolding('4'));
      expect(localStorage.getItem('fintrack-demo')).toBeNull();
      window.dispatchEvent(new Event('pagehide'));
      expect(await saved()).toEqual(['1', '2', '3', '5']);
    } finally {
      vi.unstubAllGlobals();
    }
  });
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
