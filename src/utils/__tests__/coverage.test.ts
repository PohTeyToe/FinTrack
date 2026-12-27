import { describe, expect, it } from 'vitest';
import { coveredPercent, coveredShare, coveredSince, monthCoverage } from '../coverage';
import { packInOrder } from '../pack';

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

const sample = [45, 71.58, 128.15, 17.99, 52.45, 74.5, 88.14, 34.99, 102.73, 5.95, 67.29, 61.8, 25.4, 41.07, 90.83, 19.6];
const cents = (dollars: number[]) => dollars.map((amount) => Math.round(amount * 100));

it('gives every readable amount its share of the wall, in order and without overlaps', () => {
  const amounts = cents([45, 71.58, 128.15, 52.45, 74.5, 88.14, 34.99]);
  const total = amounts.reduce((a, b) => a + b);
  const { boxes, width } = packInOrder(amounts, 1200, 330);
  boxes.forEach(({ w, h }, i) => expect((w * h) / (width * 330)).toBeCloseTo(amounts[i] / total, 6));
  boxes.slice(1).forEach((box, i) => {
    const before = boxes[i];
    const below = Math.abs(box.x - before.x) < 0.01 && Math.abs(box.y - before.y - before.h) < 0.01;
    const nextColumn = Math.abs(box.x - before.x - before.w) < 0.01 && box.y === 0;
    expect(below || nextColumn).toBe(true);
  });
});

it.each([
  ['the sample month', cents(sample)],
  ['sixty expenses', cents(Array.from({ length: 60 }, (_, i) => sample[i % 16]))],
  ['one among giants', cents([5, 100_000, 5, 100_000, 5])],
  ['one coffee', cents([5.95])],
])('leaves room for a name and an amount on every paper: %s', (_, amounts) => {
  for (const [width, height] of [[328, 300], [364, 440], [726, 560], [950, 300], [1286, 420], [1486, 600]]) {
    const wall = packInOrder(amounts, width, height);
    for (const { w, h } of wall.boxes) {
      expect(w).toBeGreaterThanOrEqual(104);
      expect(h).toBeGreaterThanOrEqual(47.99);
    }
    expect(Math.max(...wall.boxes.map(({ x, w }) => x + w))).toBeLessThanOrEqual(width + 0.01);
    expect(Math.max(...wall.boxes.map(({ y, h }) => y + h))).toBeLessThanOrEqual(wall.height + 0.01);
  }
});

it('fits many small expenses in a wall about as tall as the room for it', () => {
  for (const each of [1, 20, 100, 900, 2500]) {
    const wall = packInOrder(Array.from({ length: 25 }, (_, i) => each + (i % 3)), 1200, 330);
    expect(wall.height).toBeLessThanOrEqual(420);
    for (const { w, h } of wall.boxes) expect(Math.min(w / 104, h / 47.99)).toBeGreaterThanOrEqual(1);
  }
});

it('rounds a part down: 99.9% covered shows 99%', () => {
  const item = { ...items[0], cents: 1000, before: 0 };
  expect(coveredPercent(item, { ...days[0], gain: 999 })).toBe(99);
  expect(coveredPercent(item, { ...days[0], gain: 1000 })).toBe(100);
});

it('fills the height that shows with whole rows when there are too many papers for a phone', () => {
  const wall = packInOrder(Array.from({ length: 16 }, (_, i) => 1000 + i * 700), 364, 330, 36);
  expect(wall.row).toBeGreaterThanOrEqual(48);
  expect((330 - 36) / wall.row!).toBeCloseTo(Math.round((330 - 36) / wall.row!), 6);
  expect(wall.boxes.every(({ h }) => h === wall.row)).toBe(true);
});
