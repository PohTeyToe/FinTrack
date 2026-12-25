// The demo's made-up data. Everything here is fixed, so the same figures show on every load:
// only the dates move, so that the sample always ends at the current day.
import { ChartDataPoint, Expense, ExpenseCategory, Holding, WatchlistItem } from '../types';
import { toCents, toDayString } from '../utils/formatters';

export interface SampleStock {
  symbol: string;
  name: string;
  /** Latest sample price */
  price: number;
  /** Change from the sample price one trading day earlier */
  change: number;
  /** Sample price at the start of the year of history */
  yearAgo: number;
}

export const SAMPLE_STOCKS: SampleStock[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', price: 178.72, change: 2.34, yearAgo: 142.5 },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', price: 141.8, change: -1.25, yearAgo: 98.2 },
  { symbol: 'MSFT', name: 'Microsoft Corp.', price: 378.91, change: 4.56, yearAgo: 285 },
  { symbol: 'TSLA', name: 'Tesla Inc.', price: 251.28, change: -8.42, yearAgo: 210 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', price: 495.22, change: 12.85, yearAgo: 420 },
  { symbol: 'AMD', name: 'Advanced Micro Devices', price: 145.67, change: 3.21, yearAgo: 118.4 },
  { symbol: 'META', name: 'Meta Platforms Inc.', price: 505.42, change: -8.15, yearAgo: 421.1 },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', price: 185.3, change: 2.45, yearAgo: 151.8 },
  { symbol: 'NFLX', name: 'Netflix Inc.', price: 478.92, change: 11.23, yearAgo: 402.55 },
  { symbol: 'DIS', name: 'The Walt Disney Company', price: 112.35, change: -0.68, yearAgo: 104.2 },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', price: 198.47, change: 1.12, yearAgo: 171.3 },
  { symbol: 'V', name: 'Visa Inc.', price: 276.04, change: -0.45, yearAgo: 258.9 },
];

const stockBySymbol = new Map(SAMPLE_STOCKS.map((stock) => [stock.symbol, stock]));

export const searchStocks = (query: string): SampleStock[] => {
  const text = query.trim().toLowerCase();
  return SAMPLE_STOCKS.filter(
    ({ symbol, name }) => symbol.toLowerCase().includes(text) || name.toLowerCase().includes(text)
  );
};

/** The price fields a holding or watchlist entry carries */
export const quoteOf = ({ symbol, name, price, change }: SampleStock): Omit<WatchlistItem, 'id'> => ({
  symbol,
  name,
  currentPrice: price,
  dailyChange: change,
  dailyChangePercent: (change / (price - change)) * 100,
});

// ---------- Price history ----------

/** 52 weeks of weekdays, both ends included */
export const HISTORY_LENGTH = 261;

const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const dailyMoves = (seed: number, size: number): number[] => {
  const random = mulberry32(seed);
  return Array.from({ length: HISTORY_LENGTH - 2 }, () => (random() + random() + random() - 1.5) * size);
};

// Shared by every stock, so the portfolio moves as a market does instead of averaging out
const marketMoves = dailyMoves(2026, 0.014);

const buildHistory = ({ symbol, price, change, yearAgo }: SampleStock): number[] => {
  const seed = [...symbol].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7);
  const ownMoves = dailyMoves(seed, 0.024);
  const drift = [0];
  ownMoves.forEach((move, i) => drift.push(drift[i] + move + marketMoves[i]));

  // Bend the walk so it starts at yearAgo and reaches yesterday's price, then add today's
  const last = drift.length - 1;
  const yesterday = price - change;
  const prices = drift.map((value, i) => {
    const share = i / last;
    return yearAgo * Math.pow(yesterday / yearAgo, share) * Math.exp(value - share * drift[last]);
  });
  return [...prices, price];
};

const histories = new Map(SAMPLE_STOCKS.map((stock) => [stock.symbol, buildHistory(stock)]));

/** Sample prices for the last 52 weeks, oldest first */
export const priceHistory = (symbol: string): number[] => histories.get(symbol) ?? [];

/** The most recent weekdays up to and including `today`, oldest first */
const recentWeekdays = (today: Date, count: number): string[] => {
  const days: string[] = [];
  for (let back = 0; days.length < count; back++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    if (day.getDay() !== 0 && day.getDay() !== 6) days.unshift(toDayString(day));
  }
  return days;
};

/** What a holding is worth and cost. Each figure is in whole cents, so the rows add up to the totals */
export const holdingTotals = ({ shares, avgCost, currentPrice, dailyChange }: Omit<Holding, 'id'>) => {
  const value = toCents(shares * currentPrice);
  const cost = toCents(shares * avgCost);
  const gain = toCents(value - cost);
  return {
    value,
    cost,
    gain,
    gainPercent: cost > 0 ? (gain / cost) * 100 : 0,
    dayChange: toCents(value - toCents(shares * (currentPrice - dailyChange))),
  };
};

/** What the given holdings were worth on each of the last 52 weeks' trading days */
export const holdingsHistory = (holdings: Holding[], today: Date): ChartDataPoint[] =>
  recentWeekdays(today, HISTORY_LENGTH).map((date, i) => ({
    date,
    value: toCents(holdings.reduce(
      (sum, { symbol, shares, currentPrice }) => sum + toCents(shares * (priceHistory(symbol)[i] ?? currentPrice)),
      0
    )),
  }));

// ---------- Starting state ----------

/** Bought at the first price in the history, so the gain equals the chart's change over the year */
export const sampleHoldings = (): Holding[] =>
  Object.entries({ AAPL: 15, GOOGL: 8, MSFT: 12, TSLA: 5, NVDA: 10 }).map(([symbol, shares], i) => {
    const stock = stockBySymbol.get(symbol)!;
    return { id: String(i + 1), shares, avgCost: stock.yearAgo, ...quoteOf(stock) };
  });

export const sampleWatchlist = (): WatchlistItem[] =>
  ['AMD', 'META', 'AMZN', 'NFLX'].map((symbol, i) => ({
    id: String(i + 1),
    ...quoteOf(stockBySymbol.get(symbol)!),
  }));

type SampleExpense = [day: number, amount: number, category: ExpenseCategory, description: string];

const SAMPLE_MONTHS: SampleExpense[][] = [
  [
    [1, 45, 'bills', 'Phone bill'],
    [2, 86.42, 'food', 'Grocery shopping'],
    [3, 128.15, 'transport', 'Monthly transit pass'],
    [5, 17.99, 'entertainment', 'Streaming subscription'],
    [6, 6.75, 'food', 'Coffee shop'],
    [8, 74.5, 'bills', 'Internet bill'],
    [9, 64.18, 'food', 'Grocery shopping'],
    [11, 58.3, 'food', 'Restaurant dinner'],
    [12, 91.26, 'bills', 'Electric bill'],
    [14, 31.5, 'entertainment', 'Movie tickets'],
    [15, 42.87, 'other', 'Home supplies'],
    [16, 92.05, 'food', 'Grocery shopping'],
    [18, 16.4, 'food', 'Lunch takeout'],
    [20, 55, 'other', 'Gift'],
    [22, 38.64, 'bills', 'Water bill'],
    [23, 71.33, 'food', 'Grocery shopping'],
    [25, 27.98, 'entertainment', 'Books'],
    [27, 22.15, 'transport', 'Ride share'],
  ],
  [
    [1, 45, 'bills', 'Phone bill'],
    [3, 128.15, 'transport', 'Monthly transit pass'],
    [4, 78.91, 'food', 'Grocery shopping'],
    [5, 17.99, 'entertainment', 'Streaming subscription'],
    [7, 14.85, 'food', 'Lunch takeout'],
    [8, 74.5, 'bills', 'Internet bill'],
    [10, 96.37, 'food', 'Grocery shopping'],
    [12, 84.02, 'bills', 'Electric bill'],
    [13, 68, 'entertainment', 'Concert tickets'],
    [15, 47.6, 'food', 'Restaurant dinner'],
    [17, 59.24, 'food', 'Grocery shopping'],
    [19, 89.5, 'other', 'Clothes'],
    [21, 18.7, 'transport', 'Ride share'],
    [22, 36.1, 'bills', 'Water bill'],
    [24, 82.66, 'food', 'Grocery shopping'],
    [26, 7.25, 'food', 'Coffee shop'],
    [28, 24.3, 'other', 'Personal care'],
  ],
  [
    [1, 45, 'bills', 'Phone bill'],
    [2, 71.58, 'food', 'Grocery shopping'],
    [3, 128.15, 'transport', 'Monthly transit pass'],
    [5, 17.99, 'entertainment', 'Streaming subscription'],
    [6, 52.45, 'food', 'Restaurant dinner'],
    [8, 74.5, 'bills', 'Internet bill'],
    [9, 88.14, 'food', 'Grocery shopping'],
    [11, 34.99, 'entertainment', 'Video game'],
    [12, 102.73, 'bills', 'Electric bill'],
    [14, 5.95, 'food', 'Coffee shop'],
    [16, 67.29, 'food', 'Grocery shopping'],
    [18, 61.8, 'other', 'Home supplies'],
    [20, 25.4, 'transport', 'Ride share'],
    [22, 41.07, 'bills', 'Water bill'],
    [23, 90.83, 'food', 'Grocery shopping'],
    [26, 19.6, 'food', 'Lunch takeout'],
  ],
];

/** This month up to `today` and the two months before it, newest first */
export const sampleExpenses = (today: Date): Expense[] =>
  [0, 1, 2]
    .flatMap((monthsBack) => {
      const month = new Date(today.getFullYear(), today.getMonth() - monthsBack, 1);
      // Picked by calendar month, so a month keeps its figures once the next one starts
      const entries = SAMPLE_MONTHS[(month.getFullYear() * 12 + month.getMonth()) % SAMPLE_MONTHS.length];
      return entries.map(([day, amount, category, description]) => ({
        id: `sample-${monthsBack}-${day}`,
        amount,
        category,
        description,
        date: toDayString(new Date(month.getFullYear(), month.getMonth(), day)),
      }));
    })
    .filter(({ date }) => date <= toDayString(today))
    .sort((a, b) => b.date.localeCompare(a.date));
