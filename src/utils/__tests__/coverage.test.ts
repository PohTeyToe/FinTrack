import { describe, expect, it } from 'vitest';
import { coveredPercent, coveredShare, coveredSince, monthCoverage } from '../coverage';

const expense = (id: string, date: string, amount: number) =>
  ({ id, date, amount, category: 'food' as const, description: id });

// Newest first, as the store keeps them
const expenses = [
  expense('later', '2026-12-08', 50),
  expense('second', '2026-12-02', 60),
  expense('first', '2026-12-01', 40),
  expense('november', '2026-11-30', 999),
];
const closes = [
  { date: '2026-11-27', value: 100000 },
  { date: '2026-12-01', value: 104000 },
  { date: '2026-12-04', value: 110000 }, // a Friday
  { date: '2026-12-07', value: 107000 },
  { date: '2026-12-08', value: 99000 },
  { date: '2026-12-09', value: 115000 },
].map((close) => ({ ...close, change: 0, mover: null, worth: {} }));
const { items, days, base } = monthCoverage(expenses, closes, '2026-12', '2026-12-09');
const on = (day: number) => days[day - 1];

describe('what the gain covers', () => {
  it('counts from the last close before the month, through today', () => {
    expect(base?.date).toBe('2026-11-27');
    expect(days).toHaveLength(9);
    expect(items.map((i) => i.expense.id)).toEqual(['first', 'second', 'later']);
  });

  it('covers the oldest expense first, to the cent', () => {
    expect(on(1)).toMatchObject({ gain: 4000, spent: 4000, arrived: 1, covered: 1 });
    expect(on(2)).toMatchObject({ gain: 4000, spent: 10000, arrived: 2, covered: 1 });
    expect(on(4)).toMatchObject({ gain: 10000, covered: 2 });
    expect(coveredShare(items[1], on(7))).toBe(0.5);
  });

  it("keeps Friday's close over the weekend", () => {
    expect(on(6)).toMatchObject({ gain: 10000, covered: 2 });
  });

  it('uncovers expenses when the gain is lost, and dates them again', () => {
    expect(on(8)).toMatchObject({ gain: -1000, arrived: 3, covered: 0 });
    expect(coveredShare(items[0], on(8))).toBe(0);
    expect(coveredSince(items[0], days, 6)).toBe('2026-12-01');
    expect(coveredSince(items[0], days, 7)).toBeNull();
    expect(coveredSince(items[0], days, 8)).toBe('2026-12-09');
    expect(on(9).covered).toBe(3);
  });

  it('has nothing to cover and nothing to cover it with in an empty demo', () => {
    const empty = monthCoverage([], [], '2026-12', '2026-12-02');
    expect(empty.items).toEqual([]);
    expect(empty.days[1]).toMatchObject({ gain: 0, spent: 0, arrived: 0, covered: 0 });
  });
});

it('rounds a part down: 99.9% covered shows 99%', () => {
  const item = { ...items[0], cents: 1000, before: 0 };
  expect(coveredPercent(item, { ...days[0], gain: 999 })).toBe(99);
  expect(coveredPercent(item, { ...days[0], gain: 1000 })).toBe(100);
});
