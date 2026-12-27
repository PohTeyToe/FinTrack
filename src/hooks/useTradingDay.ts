import { useMemo } from 'react';
import { sampleDates } from '../data/sampleData';
import { parseDay } from '../utils/formatters';
import { useToday } from './useToday';

/** The day of the latest prices, which on a weekend is not today */
export const useTradingDay = () => {
  const today = useToday();
  return useMemo(() => {
    const [date] = sampleDates(parseDay(today), '1W').slice(-1);
    return { date, isToday: date === today };
  }, [today]);
};
