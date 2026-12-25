import { renderHook } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import portfolioReducer from '../../store/portfolioSlice';
import { Holding, TimeRange } from '../../types';
import { usePortfolioHistory } from '../usePortfolio';

const holding: Holding = {
  id: '1', symbol: 'AAPL', name: 'Apple Inc.', shares: 10, avgCost: 150,
  currentPrice: 178.72, dailyChange: 1, dailyChangePercent: 0.5,
};

// Saved on 2026-01-05, as localStorage would hold it for a returning visitor
const savedHistory = Array.from({ length: 366 }, (_, i) => ({
  date: new Date(Date.UTC(2025, 0, 5 + i)).toISOString().split('T')[0],
  value: 40000 + i * 10,
}));

function renderHistory(range: TimeRange, holdings: Holding[] = [holding]) {
  const store = configureStore({
    reducer: { portfolio: portfolioReducer },
    preloadedState: { portfolio: { holdings, historicalData: savedHistory, isLoading: false, error: null } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>;
  return renderHook((props: { range: TimeRange }) => usePortfolioHistory(props.range), { wrapper, initialProps: { range } });
}

const history = (range: TimeRange, holdings?: Holding[]) => renderHistory(range, holdings).result.current;

describe('usePortfolioHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 1, 10, 10));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ends today at the current portfolio total', () => {
    const points = history('1M');
    expect(points[points.length - 1]).toEqual({ date: '2026-02-10', value: 1787.2 });
  });

  it('still has points for a visitor whose saved history is weeks old', () => {
    expect(history('1W')).toHaveLength(7);
    expect(history('1M')[0].date).toBe('2026-01-11');
  });

  it('moves on with the date in a tab left open', () => {
    const { result, rerender } = renderHistory('1M');
    vi.setSystemTime(new Date(2026, 1, 18, 10));
    rerender({ range: '1W' });
    expect(result.current).toHaveLength(7);
    expect(result.current[6]).toEqual({ date: '2026-02-18', value: 1787.2 });
  });

  it('keeps the shape of the saved history', () => {
    const all = history('ALL');
    expect(all).toHaveLength(366);
    expect(all[0].value / all[365].value).toBeCloseTo(40000 / 43650, 10);
  });

  it('is empty when there are no holdings', () => {
    expect(history('ALL', [])).toEqual([]);
  });
});
