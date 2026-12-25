import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { PortfolioSummary, ChartDataPoint, TimeRange, Holding } from '../types';
import { holdingsHistory } from '../data/sampleData';
import { parseDay, toDayString } from '../utils/formatters';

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

    const totalValue = holdings.reduce(
      (sum: number, h: Holding) => sum + h.currentPrice * h.shares,
      0
    );

    const totalCost = holdings.reduce(
      (sum: number, h: Holding) => sum + h.avgCost * h.shares,
      0
    );

    const totalGain = totalValue - totalCost;
    const totalGainPercent = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;

    const dailyChange = holdings.reduce(
      (sum: number, h: Holding) => sum + h.dailyChange * h.shares,
      0
    );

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

    const start = parseDay(history[history.length - 1].date);
    if (timeRange === '1W') start.setDate(start.getDate() - 7);
    if (timeRange === '1M') start.setMonth(start.getMonth() - 1);
    if (timeRange === '3M') start.setMonth(start.getMonth() - 3);
    if (timeRange === '1Y') start.setFullYear(start.getFullYear() - 1);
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
    const totalValue = holdings.reduce(
      (sum: number, h: Holding) => sum + h.currentPrice * h.shares,
      0
    );

    return holdings.map((holding: Holding) => ({
      symbol: holding.symbol,
      name: holding.name,
      value: holding.currentPrice * holding.shares,
      percentage: totalValue > 0 
        ? ((holding.currentPrice * holding.shares) / totalValue) * 100 
        : 0,
    })).sort((a: AllocationItem, b: AllocationItem) => b.value - a.value);
  }, [holdings]);
}

export default usePortfolioSummary;
