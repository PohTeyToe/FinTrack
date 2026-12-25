import { describe, it, expect } from 'vitest';
import {
  HISTORY_LENGTH, SAMPLE_STOCKS, holdingsHistory, priceHistory, quoteOf, sampleExpenses, sampleHoldings, searchStocks,
} from '../sampleData';

describe('sample prices', () => {
  it.each(SAMPLE_STOCKS)('$symbol runs from its first price to its latest one', (stock) => {
    const prices = priceHistory(stock.symbol);
    expect(prices).toHaveLength(HISTORY_LENGTH);
    expect(prices[0]).toBeCloseTo(stock.yearAgo, 6);
    expect(prices[prices.length - 1]).toBe(stock.price);
    expect(prices[prices.length - 1] - prices[prices.length - 2]).toBeCloseTo(stock.change, 6);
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
    const holdings = sampleHoldings();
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
    expect(quoteOf(SAMPLE_STOCKS[0]).dailyChangePercent).toBeCloseTo(1.327, 3);
  });
});
