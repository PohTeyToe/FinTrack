import { monthCoverage } from '../../utils/coverage';
import { toDayString } from '../../utils/formatters';
import { describe, it, expect } from 'vitest';
import {
  holdingsCloses, refreshQuote, HISTORY_LENGTH, SAMPLE_STOCKS, holdingsHistory, priceHistory, quoteOf, sampleExpenses, sampleHoldings, searchStocks,
} from '../sampleData';

describe('sample prices', () => {
  it.each(SAMPLE_STOCKS)('$symbol runs from its first price to its latest one', (stock) => {
    const prices = priceHistory(stock.symbol);
    expect(prices).toHaveLength(HISTORY_LENGTH);
    expect(prices[0]).toBeCloseTo(stock.yearAgo, 6);
    expect(prices[prices.length - 1]).toBe(stock.price);
    expect(prices[prices.length - 1] - prices[prices.length - 2]).toBeCloseTo(quoteOf(stock).dailyChange, 6);
  });

  it('moves differently for every stock, and never wildly', () => {
    const shapes = SAMPLE_STOCKS.map(({ symbol }) => {
      const prices = priceHistory(symbol);
      prices.slice(1).forEach((price, i) => expect(Math.abs(price / prices[i] - 1)).toBeLessThan(0.08));
      return (prices[130] / prices[0]).toFixed(4);
    });
    expect(new Set(shapes).size).toBe(SAMPLE_STOCKS.length);
  });
});

describe('holdings history', () => {
  // A Friday and the Sunday after it
  it.each([new Date(2026, 11, 25), new Date(2026, 11, 27)])('agrees with the gain and day change on %s', (today) => {
    const holdings = sampleHoldings(today);
    const total = (price: (h: (typeof holdings)[0]) => number) => holdings.reduce((sum, h) => sum + price(h) * h.shares, 0);
    const history = holdingsHistory(holdings, today);

    expect(history[history.length - 1].date).toBe('2026-12-25');
    expect(history[0].value).toBeCloseTo(total((h) => h.avgCost), 6);
    expect(history[history.length - 1].value).toBeCloseTo(total((h) => h.currentPrice), 6);
    expect(history[history.length - 1].value - history[history.length - 2].value).toBeCloseTo(total((h) => h.dailyChange), 6);
  });
});

describe('sample expenses', () => {
  it('are the same on every load and never in the future', () => {
    const today = new Date(2026, 11, 22);
    const expenses = sampleExpenses(today);
    expect(expenses).toEqual(sampleExpenses(today));
    expect(expenses[0].date).toBe('2026-12-22');
    expect(expenses[expenses.length - 1].date).toBe('2026-10-01');
    expect(new Set(expenses.map((e) => e.id)).size).toBe(expenses.length);
  });

  it('keep a month as it was once the next one starts', () => {
    const december = (today: Date) =>
      sampleExpenses(today).filter((e) => e.date.startsWith('2026-12')).map((e) => [e.date, e.amount]);
    expect(december(new Date(2027, 0, 1))).toEqual(december(new Date(2026, 11, 31)));
  });

  it('have something in the month from its first day', () => {
    expect(sampleExpenses(new Date(2027, 0, 1))[0].date).toBe('2027-01-01');
  });
});

describe('stock search', () => {
  it('lists every stock until something is typed, then matches symbol or name', () => {
    expect(searchStocks('')).toHaveLength(12);
    expect(searchStocks('disney').map((s) => s.symbol)).toEqual(['DIS']);
    expect(searchStocks('zzz')).toEqual([]);
  });

  it('works out the percentage from the previous price', () => {
    expect(quoteOf(SAMPLE_STOCKS[0], new Date(2026, 11, 27)).dailyChangePercent).toBeCloseTo(0.07279, 5);
  });
});

it('opens with at least a third of bills covered every day after the fifth for 24 months', () => {
  for (let m = 0; m < 24; m++) {
    const last = new Date(2026, m + 1, 0).getDate();
    for (let day = 6; day <= last; day++) {
      const today = new Date(2026, m, day);
      const date = toDayString(today);
      const closes = holdingsCloses(sampleHoldings(today), today);
      const { days } = monthCoverage(sampleExpenses(today), closes, date.slice(0, 7), date);
      const { covered, arrived } = days[day - 1];
      expect(covered * 3, date).toBeGreaterThanOrEqual(arrived);
    }
  }
});

it('moves by at most one bill a day with a single dip, even when weekdays shift', () => {
  for (let m = 0; m < 24; m++) {
    const today = new Date(2026, m + 1, 0);
    const end = toDayString(today);
    const closes = holdingsCloses(sampleHoldings(today), today);
    const { days } = monthCoverage(sampleExpenses(today), closes, end.slice(0, 7), end);
    let falling = false;
    let dips = 0;
    let previous = { covered: 0, gain: 0 };
    for (const day of days) {
      expect(Math.abs(day.covered - previous.covered), day.date).toBeLessThanOrEqual(1);
      expect(Math.abs(day.gain - previous.gain), day.date).toBeLessThan(10000);
      if (day.gain < previous.gain && !falling) dips++;
      if (day.gain !== previous.gain) falling = day.gain < previous.gain;
      previous = day;
    }
    expect(dips, end).toBe(1);
    if (m % 3 === 0) {
      // The weaker month has 18 bills and 20–23 weekdays.
      expect(days[4].covered * 3, days[4].date).toBeGreaterThanOrEqual(days[4].arrived);
      expect(Math.abs(previous.covered - 12), end).toBeLessThanOrEqual(1);
    } else expect(previous.covered, end).toBeGreaterThan(9);
  }
});

it('keeps the moves on the same weekdays when the month ends or a tab reopens', () => {
  const december = (today: Date) => holdingsCloses(sampleHoldings(today), today)
    .filter(c => c.date.startsWith('2026-12') && c.date <= '2026-12-25')
    .map(c => [c.date, c.change, c.mover]);
  const expected = december(new Date(2026, 11, 27));
  expect(december(new Date(2026, 11, 28))).toEqual(expected);
  expect(december(new Date(2027, 0, 3))).toEqual(expected);
  expect(december(new Date(2027, 1, 28))).toEqual(expected);
});

it('refreshes old daily changes without changing shares, cost or other saved fields', () => {
  const today = new Date(2026, 11, 27);
  const lot = { ...sampleHoldings(today)[0], id: 'saved', shares: 12.375, avgCost: 107.28 };
  const saved = { ...lot, dailyChange: 2.34, dailyChangePercent: 1.327 };
  expect(refreshQuote(saved, today)).toEqual(lot);
  expect(saved.dailyChange).toBe(2.34);
  const unknown = { ...saved, symbol: 'ZZZ' };
  expect(refreshQuote(unknown, today)).toBe(unknown);
});
