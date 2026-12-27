import { Close } from '../data/sampleData';
import { Expense } from '../types';
import { parseDay, toDayString } from './formatters';

/**
 * Sets a month's stock gain against the same month's expenses.
 * The gain is counted from the last close before the month and covers the oldest expense first.
 * Everything is in whole cents.
 */
export interface MonthDay {
  date: string;
  /** The latest close on or before this day */
  close: Close | null;
  /** Change in the holdings' value since the last close before the month */
  gain: number;
  /** Expenses dated up to and including this day */
  spent: number;
  arrived: number;
  covered: number;
}

export interface MonthItem {
  expense: Expense;
  cents: number;
  /** Total of the older expenses, which are covered first */
  before: number;
}

export interface MonthCoverage {
  /** Oldest first */
  items: MonthItem[];
  days: MonthDay[];
  /** The close the gain is counted from */
  base: Close | null;
}

export const monthCoverage = (
  expenses: Expense[],
  closes: Close[],
  month: string,
  today: string
): MonthCoverage => {
  let before = 0;
  const items = expenses
    .filter(({ date }) => date.slice(0, 7) === month)
    .reverse() // stored newest first
    .map((expense) => {
      const cents = Math.round(expense.amount * 100);
      const item = { expense, cents, before };
      before += cents;
      return item;
    });

  let at = closes.findIndex(({ date }) => date >= `${month}-01`) - 1;
  if (at === -2) at = closes.length - 1;
  const base = closes[Math.max(at, 0)] ?? null;

  const days: MonthDay[] = [];
  const day = parseDay(`${month}-01`);
  for (let date = toDayString(day); date.startsWith(month) && date <= today; date = toDayString(day)) {
    while (closes[at + 1]?.date <= date) at++;
    // A weekend keeps Friday's close
    const close = closes[at] ?? null;
    const gain = close ? close.value - base.value : 0;
    const here = items.filter(({ expense }) => expense.date <= date);
    days.push({
      date,
      close,
      gain,
      spent: here.reduce((sum, item) => sum + item.cents, 0),
      arrived: here.length,
      covered: here.filter((item) => item.before + item.cents <= gain).length,
    });
    day.setDate(day.getDate() + 1);
  }
  return { items, days, base };
};

/** How much of one expense the gain reaches on a day, from 0 to 1 */
export const coveredShare = ({ cents, before }: MonthItem, { gain }: MonthDay): number =>
  cents === 0 ? 0 : Math.min(1, Math.max(0, (gain - before) / cents));

/** First day of the unbroken run of days, up to this one, on which the gain covers the whole expense */
export const coveredSince = (item: MonthItem, days: MonthDay[], index: number): string | null => {
  let since: string | null = null;
  for (let i = index; i >= 0; i--) {
    if (days[i].date < item.expense.date || days[i].gain < item.before + item.cents) break;
    since = days[i].date;
  }
  return since;
};
