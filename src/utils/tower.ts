import { positionCents, priceHistory, sampleDates } from '../data/sampleData';
import { Expense, ExpenseCategory, Holding } from '../types';
import { parseDay, toDayString } from './formatters';

/**
 * A month as two towers of the same scale. On one side what each stock gained since the last close
 * before the month, in the order you hold them. On the other its bills, oldest at the bottom.
 * Whatever part of a bill lies beside a stock is paid by that stock. Whole cents throughout.
 */
export interface TowerStock {
  id: string;
  symbol: string;
  name: string;
  shares: number;
  /** Not held: it only shows what it would pay */
  guest?: boolean;
}

export interface TowerBill {
  id: string;
  what: string;
  category: ExpenseCategory;
  date: string;
  /** Day of the month, from 1 */
  day: number;
  cents: number;
}

export interface TowerMonth {
  /** YYYY-MM */
  month: string;
  /** The close the gains are counted from */
  base: string;
  /** How many days of it have happened */
  days: number;
  /** For day 0 (before the month began) to `days`, where that day's price is in the history */
  at: number[];
  /** Oldest first */
  bills: TowerBill[];
}

const shortName = (name: string) =>
  name === 'The Walt Disney Company' ? 'Disney' : name === 'JPMorgan Chase & Co.' ? 'JPMorgan' : name === 'Advanced Micro Devices' ? 'AMD'
    : name === 'NVIDIA Corp.' ? 'Nvidia' : name === 'Alphabet Inc.' ? 'Google' : name.split(/[ .]/)[0];

export const towerStocks = (holdings: Holding[]): TowerStock[] =>
  holdings.map(({ id, symbol, name, shares }) => ({ id, symbol, name: shortName(name), shares }));

export const towerMonth = (expenses: Expense[], month: string, today: string): TowerMonth => {
  const dates = sampleDates(parseDay(today), '1Y');
  let at = dates.findIndex((date) => date >= `${month}-01`) - 1;
  if (at === -2) at = dates.length - 1;
  const base = Math.max(0, at);
  const days = [base];
  const day = parseDay(`${month}-01`);
  for (let date = toDayString(day); date.startsWith(month) && date <= today; date = toDayString(day)) {
    while (dates[at + 1] <= date) at++; // a weekend keeps Friday's close
    days.push(Math.max(0, at));
    day.setDate(day.getDate() + 1);
  }
  const bills = expenses
    .filter(({ date }) => date.startsWith(month))
    .reverse() // stored newest first
    .map(({ id, description, category, date, amount }) => (
      { id, what: description, category, date, day: Number(date.slice(8)), cents: Math.round(amount * 100) }));
  return { month, base: dates[base], days: days.length - 1, at: days, bills };
};

/** What a number of shares gained from the start of the month to the end of a day */
export const gainOn = (month: TowerMonth, symbol: string, shares: number, day: number, today: string): number => {
  return gainFrom(priceHistory(symbol, parseDay(today)), month, shares, day);
};

export const gainFrom = (prices: number[], month: TowerMonth, shares: number, day: number): number =>
  prices.length ? positionCents(shares, prices[month.at[day]]) - positionCents(shares, prices[month.at[0]]) : 0;

export interface Band { stock: number; from: number; to: number }

/**
 * Where each stock stands. What others lost comes off the top of the stack, and only what is left
 * below that pays: a loss has to be made up first.
 */
export const bandsOf = (gains: number[]): Band[] => {
  const reach = Math.max(0, sum(gains));
  let top = 0;
  return gains.flatMap((gain, stock) => {
    if (gain <= 0) return [];
    const from = top;
    top += gain;
    return from < reach ? [{ stock, from, to: Math.min(top, reach) }] : [];
  });
};

/** How much of a bill each stock pays. The bill lies on `before` cents of older ones */
export const payersOf = (bands: Band[], before: number, cents: number): { stock: number; cents: number }[] =>
  bands
    .map(({ stock, from, to }) => ({ stock, cents: Math.max(0, Math.min(to, before + cents) - Math.max(from, before)) }))
    .filter((part) => part.cents > 0);

/** What every stock paid in all, of bills that add up to `spent` */
export const paidBy = (gains: number[], spent: number): number[] => {
  const paid = gains.map(() => 0);
  payersOf(bandsOf(gains), 0, spent).forEach(({ stock, cents }) => { paid[stock] = cents; });
  return paid;
};

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
