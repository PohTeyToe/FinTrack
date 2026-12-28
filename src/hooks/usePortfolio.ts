import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { PortfolioSummary, ChartDataPoint, TimeRange, Holding, WatchlistItem } from '../types';
import { holdingsCloses, holdingsHistory, holdingTotals, refreshQuote } from '../data/sampleData';
import { coverEach } from '../utils/coverage';
import { parseDay } from '../utils/formatters';
import { useToday } from './useToday';

/** Keep old saves and tabs left open overnight in step with the sample history. */
export function useLatestQuotes<T extends WatchlistItem>(rows: T[]) {
  const today = useToday();
  return useMemo(() => {
    const date = parseDay(today);
    return rows.map(row => refreshQuote(row, date));
  }, [rows, today]);
}

/**
 * Hook for computing portfolio summary statistics
 */
export function usePortfolioSummary(): PortfolioSummary {
  const holdings = useLatestQuotes(useSelector((state: RootState) => state.portfolio.holdings));

  return useMemo(() => {
    if (holdings.length === 0) {
      return {
        totalValue: 0,
        totalCost: 0,
        totalGain: 0,
        totalGainPercent: 0,
        dailyChange: 0,
        dailyChangePercent: 0,
      };
    }

    const totals = holdings.map(holdingTotals);
    const sum = (key: 'value' | 'cost' | 'gain' | 'dayChange') =>
      totals.reduce((total, h) => total + Math.round(h[key] * 100), 0) / 100;

    const totalValue = sum('value');
    const totalCost = sum('cost');
    const totalGain = sum('gain');
    const totalGainPercent = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;
    const dailyChange = sum('dayChange');

    const previousValue = totalValue - dailyChange;
    const dailyChangePercent = previousValue > 0 ? (dailyChange / previousValue) * 100 : 0;

    return {
      totalValue,
      totalCost,
      totalGain,
      totalGainPercent,
      dailyChange,
      dailyChangePercent,
    };
  }, [holdings]);
}

/**
 * What the current holdings were worth over the chosen range, from the sample price history.
 * The last point is the current total and the step before it is the day change.
 */
export function usePortfolioHistory(timeRange: TimeRange): ChartDataPoint[] {
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);
  const today = useToday();

  return useMemo(() => {
    if (holdings.length === 0) return [];
    return holdingsHistory(holdings, parseDay(today), timeRange);
  }, [holdings, timeRange, today]);
}

/** A year of the holdings' closes, up to today */
export function useCloses() {
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);
  const today = useToday();
  return useMemo(() => holdingsCloses(holdings, parseDay(today)), [holdings, today]);
}

/** Which expenses the holdings' gain covered, by id */
export function useCovers(through?: string) {
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const closes = useCloses();
  const today = useToday();
  const end = through ?? today;
  return useMemo(() => coverEach(expenses, closes, end), [expenses, closes, end]);
}

/**
 * Hook for getting top gainers and losers
 */
export function usePortfolioMovers() {
  const holdings = useLatestQuotes(useSelector((state: RootState) => state.portfolio.holdings));

  return useMemo(() => {
    const sorted = [...holdings].sort(
      (a, b) => b.dailyChangePercent - a.dailyChangePercent
    );

    return {
      topGainers: sorted.filter(h => h.dailyChangePercent > 0).slice(0, 3),
      topLosers: sorted.filter(h => h.dailyChangePercent < 0).slice(-3).reverse(),
    };
  }, [holdings]);
}

interface AllocationItem {
  symbol: string;
  name: string;
  value: number;
  percentage: number;
}

/**
 * Hook for portfolio allocation breakdown
 */
export function usePortfolioAllocation(): AllocationItem[] {
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);

  return useMemo(() => {
    const items = holdings.map((h: Holding) => ({ symbol: h.symbol, name: h.name, value: holdingTotals(h).value }));
    const totalValue = items.reduce((sum, item) => sum + item.value, 0);

    return items
      .map((item) => ({ ...item, percentage: totalValue > 0 ? (item.value / totalValue) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [holdings]);
}

export default usePortfolioSummary;
