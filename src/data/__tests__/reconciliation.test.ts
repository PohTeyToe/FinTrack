import { expect, it } from 'vitest';
import { holdingTotals, holdingsCloses, holdingsHistory, priceHistory, quoteOf, SAMPLE_STOCKS, sampleHoldings } from '../sampleData';
import reducer, { addHolding } from '../../store/portfolioSlice';

it('rounds fractional positions half up and reconciles the two latest closes', () => {
  const amd = SAMPLE_STOCKS.find(s => s.symbol === 'AMD')!;
  const lot = { ...quoteOf(amd), shares: 0.5, avgCost: 150.01 };
  const state = reducer(undefined, addHolding(lot));
  const held = state.holdings.find(h => h.symbol === 'AMD')!;
  expect(holdingTotals(held)).toMatchObject({ cost: 75.01, value: 72.84, dayChange: 1.61, gain: -2.17 });
  const history = holdingsHistory([held], new Date(2026, 11, 27));
  expect(history.slice(-2).map(p => p.value)).toEqual([71.23, 72.84]);

  const merged = reducer(state, addHolding({ ...lot, avgCost: 150.03 }));
  const row = merged.holdings.find(h => h.symbol === 'AMD')!;
  expect(holdingTotals(row)).toMatchObject({ cost: 150.03, value: 145.67, gain: -4.36 });
});

it('prices the past in cents too, so a chart value is shares times the price of that day', () => {
  for (const { symbol } of SAMPLE_STOCKS) {
    for (const price of priceHistory(symbol)) expect(price).toBe(Number(price.toFixed(2)));
  }
  const amd = { ...quoteOf(SAMPLE_STOCKS.find(s => s.symbol === 'AMD')!), id: 'a', shares: 0.338, avgCost: 145.67 };
  // 0.338 x $138.71 a week before
  expect(holdingsHistory([amd], new Date(2026, 11, 27), '1W')[0].value).toBe(46.88);
});

it('names the holding behind most of each day, on closes that match the chart', () => {
  const today = new Date(2026, 11, 27);
  const holdings = sampleHoldings();
  const closes = holdingsCloses(holdings, today);
  expect(closes.map(({ date, value }) => ({ date, value: value / 100 }))).toEqual(holdingsHistory(holdings, today));
  expect(closes[closes.length - 1]).toMatchObject({ date: '2026-12-25', change: 16622, mover: { symbol: 'NVDA', change: 12850 } });

  closes.slice(1).forEach(({ value, change, mover }, i) => {
    expect(value - closes[i].value).toBe(change);
    if (mover) expect(Math.sign(mover.change)).toBe(Math.sign(change));
  });
  expect(holdingsCloses([], today).every(({ value, mover }) => value === 0 && mover === null)).toBe(true);
});
