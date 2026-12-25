import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { PortfolioSummary, ChartDataPoint, TimeRange, Holding } from '../types';
import { holdingsHistory, holdingTotals } from '../data/sampleData';
import { monthsBefore, parseDay, toCents, toDayString } from '../utils/formatters';

/**
 * Hook for computing portfolio summary statistics
 */
export function usePortfolioSummary(): PortfolioSummary {
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);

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
    const sum = (key: 'value' | 'cost' | 'dayChange') => toCents(totals.reduce((total, h) => total + h[key], 0));

    const totalValue = sum('value');
    const totalCost = sum('cost');
    const totalGain = toCents(totalValue - totalCost);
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
  const today = toDayString(new Date()); // a dependency below, so a tab left open moves on with the date

  return useMemo(() => {
    if (holdings.length === 0) return [];
    const history = holdingsHistory(holdings, parseDay(today));

    const end = parseDay(history[history.length - 1].date);
    const start = {
      '1W': new Date(end.getFullYear(), end.getMonth(), end.getDate() - 7),
      '1M': monthsBefore(end, 1),
      '3M': monthsBefore(end, 3),
      '1Y': monthsBefore(end, 12),
    }[timeRange];
    return history.filter((point) => parseDay(point.date) >= start);
  }, [holdings, timeRange, today]);
}

/**
 * Hook for getting top gainers and losers
 */
export function usePortfolioMovers() {
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);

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
