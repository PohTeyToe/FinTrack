import { expect, it } from 'vitest';
import { holdingTotals, holdingsHistory, quoteOf, SAMPLE_STOCKS } from '../sampleData';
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
