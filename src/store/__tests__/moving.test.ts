import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const OLD = 'fintrack-demo', MINE = 'fintrack-mine';
const own = { id: 'abc', amount: 61.5, category: 'food', description: 'Dinner with Sam', date: '2026-12-30' };
const page = () => ({ month: '2026-12', day: '2026-12-31', portfolio: { holdings: [] }, watchlist: { items: [] }, expenses: { expenses: [own] } });
const bills = (key: string) => (JSON.parse(localStorage.getItem(key) ?? 'null')?.expenses?.expenses ?? []).map((e: { description: string }) => e.description);

/** Storage that has no room left for the visitor's own page */
const full = () => {
  const write = Storage.prototype.setItem;
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (key === MINE) throw new DOMException('full', 'QuotaExceededError');
    write.call(this, key, value);
  });
};

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 22), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('keeps what a visitor added in the older version while there is no room to move it, also into a new month', async () => {
  localStorage.setItem(OLD, JSON.stringify(page()));
  const room = full();
  await import('../store');
  expect(bills(OLD)).toEqual(['Dinner with Sam']);

  // The tab stays open past midnight and is looked at again
  vi.setSystemTime(new Date(2027, 0, 1, 9));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(bills(OLD)).toEqual(['Dinner with Sam']);

  // Room again: the next look moves it, once
  room.mockRestore();
  vi.resetModules();
  await import('../store');
  expect(bills(MINE)).toEqual(['Dinner with Sam']);
  expect(bills(OLD)).toEqual([]);
});

const gym = { id: 'exp-late', amount: 30, category: 'bills', description: 'Gym', date: '2026-12-31' };
/** What a tab that still runs the version before writes: the newest copy with its own row, and nothing it does not know */
const oldTabAdds = (row: typeof gym) => {
  const oldValue = localStorage.getItem(OLD)!;
  const { month, day, steps, portfolio, watchlist, expenses } = JSON.parse(oldValue);
  const newValue = JSON.stringify({
    month, day, steps: [...(steps ?? []), `step-${row.id}`], portfolio, watchlist, expenses: { ...expenses, expenses: [row, ...expenses.expenses] },
  });
  localStorage.setItem(OLD, newValue);
  window.dispatchEvent(new StorageEvent('storage', { key: OLD, oldValue, newValue }));
};

it.each(['example', 'mine'] as const)('moves a bill that an old tab adds after the move, with %s open', async (open) => {
  localStorage.setItem(OLD, JSON.stringify(page()));
  const { books, store } = await import('../store');
  books.turnTo(open);
  oldTabAdds(gym);
  await vi.waitFor(() => expect(bills(MINE)).toEqual(['Gym', 'Dinner with Sam']));
  expect(bills(OLD)).toEqual([]);
  expect(store.getState().expenses.expenses.map((e) => e.description)).toEqual(open === 'mine' ? ['Gym', 'Dinner with Sam'] : []);
  // The old tab must not take its own step for lost, or it would add the bill again
  expect(JSON.parse(localStorage.getItem(OLD)!).steps).toContain('step-exp-late');
});

it('does not bring back a moved bill that was deleted since', async () => {
  localStorage.setItem(OLD, JSON.stringify(page()));
  const { books, store } = await import('../store');
  books.turnTo('mine');
  store.dispatch({ type: 'expenses/removeExpense', payload: own.id });
  oldTabAdds(own);
  expect(bills(MINE)).toEqual([]);
  expect(bills(OLD)).toEqual([]);
});

it('does not lose a late bill to the note the first version of the own page left', async () => {
  // That version moved everything, said so, and nothing was changed on the own page since
  localStorage.setItem(MINE, JSON.stringify({ ...page(), steps: [], moved: 1 }));
  localStorage.setItem('fintrack-moved', '1');
  localStorage.setItem(OLD, JSON.stringify({ ...page(), steps: [], expenses: { expenses: [gym] } }));
  await import('../store');
  expect(bills(MINE)).toEqual(['Gym', 'Dinner with Sam']);
});
