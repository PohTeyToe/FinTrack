import { beforeEach, expect, it, vi } from 'vitest';
// Written by the version that was live before (bc5ac15), in a browser: rent, gym and Disney added, five Apple
// shares bought on top, JPMorgan watched, Tesla and one expense removed
import lastMonth from './copies/last-month.json';
import thisMonth from './copies/this-month.json';

// Every visit loads the page anew, as a reload does
const visit = async () => {
  vi.resetModules();
  const [{ books, store, resetDemoData, undoLast }, { addExpense, updateExpense }] =
    await Promise.all([import('../store'), import('../expensesSlice')]);
  return { books, store, resetDemoData, undoLast, addExpense, updateExpense, bills: () => store.getState().expenses.expenses };
};
const rent = { amount: 12_900, category: 'bills', description: 'Rent', date: '2026-12-01' } as const;

// A page that was left no longer hears of anything
const heard: [EventTarget, string, EventListenerOrEventListenerObject][] = [];
for (const target of [window, document]) {
  const listen = target.addEventListener.bind(target);
  target.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject) => {
    heard.push([target, type, listener]);
    listen(type, listener);
  }) as typeof target.addEventListener;
}

beforeEach(() => {
  heard.splice(0).forEach(([target, type, listener]) => target.removeEventListener(type, listener));
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 28, 12));
  return () => { vi.useRealTimers(); };
});

it('keeps your own rows through a reload, and apart from the example', async () => {
  const first = await visit();
  expect(first.bills()).toHaveLength(51);
  first.books.turnTo('mine');
  expect(first.bills()).toEqual([]);
  first.store.dispatch(first.addExpense(rent));

  const second = await visit();
  expect(second.books.open()).toBe('mine');
  expect(second.bills()).toEqual([expect.objectContaining(rent)]);
  second.books.turnTo('example');
  expect(second.bills()).toHaveLength(51);
  expect(second.bills().some((e) => e.description === 'Rent')).toBe(false);
  expect(second.books.mine().expenses).toHaveLength(1);
});

it('keeps a changed example apart from your own page', async () => {
  const { books, store, updateExpense, bills } = await visit();
  store.dispatch(updateExpense({ ...bills()[0], amount: 1 }));
  books.turnTo('mine');
  expect(bills()).toEqual([]);
  books.turnTo('example');
  expect(bills()[0].amount).toBe(1);
});

it('starts the example fresh in a new month and leaves yours as it is', async () => {
  const { books, store, addExpense } = await visit();
  books.turnTo('mine');
  store.dispatch(addExpense(rent));
  vi.setSystemTime(new Date(2027, 1, 3, 12));
  const later = await visit();
  expect(later.bills()).toEqual([expect.objectContaining(rent)]);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(later.bills()).toHaveLength(1);
  later.books.turnTo('example');
  expect(later.bills()[0].date.slice(0, 7)).toBe('2027-02');
});

it('empties only the page that is open, and an undo brings it back', async () => {
  const { books, store, addExpense, resetDemoData, undoLast, bills } = await visit();
  books.turnTo('mine');
  store.dispatch(addExpense(rent));
  resetDemoData();
  expect(bills()).toEqual([]);
  store.dispatch(undoLast());
  expect(bills()).toHaveLength(1);
  resetDemoData();
  expect((await visit()).bills()).toEqual([]);
});

it('ignores another tab that writes in the other book, and follows one in the same', async () => {
  const { books, store, addExpense, bills } = await visit();
  books.turnTo('mine');
  store.dispatch(addExpense(rent));
  const saved = localStorage.getItem('fintrack-mine')!;
  window.dispatchEvent(new StorageEvent('storage', { key: 'fintrack-demo', oldValue: '{}', newValue: '{}' }));
  expect(bills()).toHaveLength(1);
  const copy = JSON.parse(saved);
  copy.expenses.expenses[0].description = 'From another tab';
  localStorage.setItem('fintrack-mine', JSON.stringify(copy));
  window.dispatchEvent(new StorageEvent('storage', { key: 'fintrack-mine', oldValue: saved, newValue: JSON.stringify(copy) }));
  expect(bills()[0].description).toBe('From another tab');
});

it('loses nothing on a change of books while the browser refuses to save', async () => {
  const { books, store, addExpense, bills } = await visit();
  books.turnTo('mine');
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
  store.dispatch(addExpense(rent));
  books.turnTo('example');
  expect(books.mine().expenses).toHaveLength(1);
  books.turnTo('mine');
  expect(bills()).toHaveLength(1);
  set.mockRestore();
});

const rows = ({ holdings, items, expenses }: { holdings: { symbol: string }[]; items: { symbol: string }[]; expenses: { description: string }[] }) =>
  [holdings.map((h) => h.symbol), items.map((i) => i.symbol), expenses.map((e) => e.description)];
const added = [['DIS'], ['JPM'], ['My gym', 'My rent']];

it('moves what was added in the version before to your own page, once, and opens on the example', async () => {
  localStorage.setItem('fintrack-demo', JSON.stringify(thisMonth));
  const { books, store, bills } = await visit();
  expect(books.open()).toBe('example');
  expect(rows(books.mine())).toEqual(added);
  // What was changed or removed in the sample stays so
  expect(store.getState().portfolio.holdings.map((h) => h.symbol + h.shares)).toEqual(['AAPL20', 'GOOGL8', 'MSFT12', 'NVDA10']);
  expect(store.getState().watchlist.items).toHaveLength(4);
  expect(bills()).toHaveLength(47);
  expect(bills().every((e) => e.id.startsWith('sample-'))).toBe(true);

  books.turnTo('mine');
  store.dispatch({ type: 'expenses/removeExpense', payload: bills()[0].id });
  // A copy of the old kind that turns up later is not taken over again
  localStorage.setItem('fintrack-demo', JSON.stringify(thisMonth));
  expect(rows((await visit()).books.mine())).toEqual([['DIS'], ['JPM'], ['My rent']]);
});

it('saves them from last month too, before the example starts fresh', async () => {
  localStorage.setItem('fintrack-demo', JSON.stringify(lastMonth));
  const { books, bills } = await visit();
  expect(rows(books.mine())).toEqual(added);
  expect(books.mine().expenses[0].date.slice(0, 7)).toBe('2026-11');
  expect(bills()).toHaveLength(51); // the example of this month, untouched
  expect(rows((await visit()).books.mine())).toEqual(added);
});

it('leaves the old copy alone when the browser has no room, and tries again next time', async () => {
  const old = JSON.stringify(thisMonth);
  localStorage.setItem('fintrack-demo', old);
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
  const { bills } = await visit();
  expect(localStorage.getItem('fintrack-demo')).toBe(old);
  expect(bills()).toHaveLength(49);
  set.mockRestore();
  expect(rows((await visit()).books.mine())).toEqual(added);
});

it('does not double them when the page was closed halfway', async () => {
  const old = JSON.stringify(thisMonth);
  localStorage.setItem('fintrack-demo', old);
  const original = Storage.prototype.setItem;
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function setItem(this: Storage, key: string, value: string) {
    if (key !== 'fintrack-mine') throw new Error('closed');
    original.call(this, key, value);
  });
  await visit();
  set.mockRestore();
  expect(localStorage.getItem('fintrack-demo')).toBe(old);
  expect(rows((await visit()).books.mine())).toEqual(added);
});

it('has nothing to move for somebody new', async () => {
  const { books } = await visit();
  expect(rows(books.mine())).toEqual([[], [], []]);
  expect(localStorage.getItem('fintrack-mine')).toBeNull();
});

it('writes nothing over the old copy while there is no room to move what is in it', async () => {
  const old = JSON.stringify(lastMonth);
  localStorage.setItem('fintrack-demo', old);
  const original = Storage.prototype.setItem;
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function setItem(this: Storage, key: string, value: string) {
    if (key === 'fintrack-mine') throw new Error('full');
    original.call(this, key, value);
  });
  const { store, updateExpense, bills } = await visit();
  const { saving } = await import('../store');
  store.dispatch(updateExpense({ ...bills()[0], amount: 1 }));
  expect(localStorage.getItem('fintrack-demo')).toBe(old);
  expect(saving.works()).toBe(false); // which the page says
  expect(bills()[0].amount).toBe(1);
  full.mockRestore();
  // With room again the next change moves them first and is saved itself
  store.dispatch(updateExpense({ ...bills()[0], amount: 2 }));
  expect(saving.works()).toBe(true);
  const next = await visit();
  expect(rows(next.books.mine())).toEqual(added);
  expect(next.bills()[0].amount).toBe(2);
});

const jpm = (id: string, shares: number, avgCost: number) =>
  ({ id, symbol: 'JPM', name: 'JPMorgan Chase & Co.', shares, avgCost, currentPrice: 198.47, dailyChange: 1.12, dailyChangePercent: 0.57 });
const mineWith = (holdings: object[]) => ({
  month: '2026-12', day: '2026-12-28', steps: [], portfolio: { holdings, isLoading: false, error: null },
  watchlist: { items: [], isLoading: false, error: null }, expenses: { expenses: [], isLoading: false, error: null },
});

it('joins moved shares to those of the same stock, also when the page closed halfway', async () => {
  const old = structuredClone(thisMonth) as unknown as { portfolio: { holdings: object[] } };
  old.portfolio.holdings.push(jpm('old', 3, 100));
  localStorage.setItem('fintrack-demo', JSON.stringify(old));
  localStorage.setItem('fintrack-mine', JSON.stringify(mineWith([jpm('mine', 7, 200)])));
  const original = Storage.prototype.setItem;
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function setItem(this: Storage, key: string, value: string) {
    if (key !== 'fintrack-mine') throw new Error('closed');
    original.call(this, key, value);
  });
  const first = await visit();
  // Even a change in the meantime does not make it forget what has moved
  first.books.turnTo('mine');
  first.store.dispatch(first.addExpense(rent));
  set.mockRestore();
  const { books } = await visit();
  books.turnTo('mine');
  expect(books.mine().holdings.filter((h) => h.symbol === 'JPM')).toEqual([expect.objectContaining({ id: 'mine', shares: 10, avgCost: 170 })]);
  expect(books.mine().expenses).toHaveLength(3);
});

it('keeps moved rows when part of your own page cannot be read', async () => {
  localStorage.setItem('fintrack-demo', JSON.stringify(thisMonth));
  const { watchlist: _, ...half } = mineWith([jpm('mine', 7, 200), { id: 'broken' }]);
  localStorage.setItem('fintrack-mine', JSON.stringify(half));
  const { books } = await visit();
  expect(rows(books.mine())).toEqual([['JPM', 'DIS'], ['JPM'], ['My gym', 'My rent']]);
});
