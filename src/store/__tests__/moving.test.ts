import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const OLD = 'fintrack-demo', MINE = 'fintrack-mine', MOVED = 'fintrack-moved';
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
  expect(localStorage.getItem(MOVED)).toBeNull();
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
  expect(localStorage.getItem(MOVED)).toBe('1');
});
