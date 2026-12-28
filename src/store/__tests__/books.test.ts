import { beforeEach, expect, it, vi } from 'vitest';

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
