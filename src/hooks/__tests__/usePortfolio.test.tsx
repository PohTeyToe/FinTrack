import { renderHook } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import portfolioReducer from '../../store/portfolioSlice';
import { holdingTotals, sampleHoldings } from '../../data/sampleData';
import { Holding, TimeRange } from '../../types';
import { usePortfolioHistory, usePortfolioSummary } from '../usePortfolio';

function renderRange(range: TimeRange, holdings: Holding[] = sampleHoldings()) {
  const store = configureStore({
    reducer: { portfolio: portfolioReducer },
    preloadedState: { portfolio: { holdings, isLoading: false, error: null } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>;
  return renderHook(
    (props: { range: TimeRange }) => ({ points: usePortfolioHistory(props.range), summary: usePortfolioSummary() }),
    { wrapper, initialProps: { range } }
  );
}

describe('usePortfolioHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 1, 10, 10)); // a Tuesday
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the same gain over the year as the gain card', () => {
    const { points, summary } = renderRange('1Y').result.current;
    const [first, last] = [points[0].value, points[points.length - 1].value];
    expect(last).toBeCloseTo(summary.totalValue, 6);
    expect((last / first - 1) * 100).toBeCloseTo(summary.totalGainPercent, 6);
  });

  it.each<[TimeRange, string]>([
    ['1W', '2026-02-03'],
    ['1M', '2026-01-12'],
    ['3M', '2025-11-10'],
    ['1Y', '2025-02-11'],
  ])('starts the %s range on %s', (range, day) => {
    expect(renderRange(range).result.current.points[0].date).toBe(day);
  });

  it.each<[TimeRange, string]>([
    ['1M', '2026-03-02'], // Feb 28 is a Saturday
    ['3M', '2025-12-31'],
  ])('starts the %s range in the right month on March 31', (range, day) => {
    vi.setSystemTime(new Date(2026, 2, 31, 10));
    expect(renderRange(range).result.current.points[0].date).toBe(day);
  });

  it('adds up holdings of part shares to the cent', () => {
    const parts = sampleHoldings().map((h) => ({ ...h, shares: h.shares / 7 + 0.333, avgCost: h.avgCost / 3 }));
    const { points, summary } = renderRange('1Y', parts).result.current;
    const cents = (key: 'value' | 'gain') =>
      parts.reduce((sum, h) => sum + Math.round(holdingTotals(h)[key] * 100), 0);
    expect(Math.round(summary.totalValue * 100)).toBe(cents('value'));
    expect(Math.round(summary.totalGain * 100)).toBe(cents('gain'));

    const [before, last] = points.slice(-2).map((point) => point.value);
    expect(last).toBe(summary.totalValue);
    expect(last - before).toBeCloseTo(summary.dailyChange, 6);
  });

  it('moves on with the date in a tab left open, with the same figures', () => {
    const { result, rerender } = renderRange('1M');
    vi.setSystemTime(new Date(2026, 1, 18, 10));
    rerender({ range: '1W' });
    const { points, summary } = result.current;
    expect(points[points.length - 1].date).toBe('2026-02-18');
    expect(points[points.length - 1].value).toBeCloseTo(summary.totalValue, 6);
  });

  it('is empty when there are no holdings', () => {
    expect(renderRange('1Y', []).result.current.points).toEqual([]);
  });
});
