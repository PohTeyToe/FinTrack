import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { PortfolioSummary, ChartDataPoint, TimeRange, Holding } from '../types';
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
 * Hook for filtering historical data based on time range.
 * The stored history is made-up sample data, so it is scaled and dated to end today at the current total.
 */
export function usePortfolioHistory(timeRange: TimeRange): ChartDataPoint[] {
  const storedHistory = useSelector((state: RootState) => state.portfolio.historicalData);
  const { totalValue } = usePortfolioSummary();
  const today = toDayString(new Date()); // a dependency below, so a tab left open moves on with the date

  const historicalData = useMemo((): ChartDataPoint[] => {
    const lastIndex = storedHistory.length - 1;
    if (lastIndex < 0 || totalValue === 0) return [];

    const end = parseDay(today);
    return storedHistory.map((point: ChartDataPoint, i: number) => ({
      date: toDayString(new Date(end.getFullYear(), end.getMonth(), end.getDate() - (lastIndex - i))),
      value: totalValue * (point.value / storedHistory[lastIndex].value),
    }));
  }, [storedHistory, totalValue, today]);

  return useMemo(() => {
    if (historicalData.length === 0) return [];

    const now = new Date();
    let startDate: Date;

    switch (timeRange) {
      case '1W':
        startDate = new Date(now);
        startDate.setDate(now.getDate() - 7);
        break;
      case '1M':
        startDate = new Date(now);
        startDate.setMonth(now.getMonth() - 1);
        break;
      case '3M':
        startDate = new Date(now);
        startDate.setMonth(now.getMonth() - 3);
        break;
      case '1Y':
        startDate = new Date(now);
        startDate.setFullYear(now.getFullYear() - 1);
        break;
      case 'ALL':
      default:
        return historicalData;
    }

    return historicalData.filter((point: ChartDataPoint) => parseDay(point.date) >= startDate);
  }, [historicalData, timeRange]);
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
