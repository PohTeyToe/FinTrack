// The demo ends today. Prices are made up, with the latest price and year-ago price fixed.
import { ChartDataPoint, Expense, ExpenseCategory, Holding, TimeRange, WatchlistItem } from '../types';
import { sampleMoves } from './sampleMoves';
import { monthsBefore, toDayString } from '../utils/formatters';

export interface SampleStock {
  symbol: string;
  name: string;
  /** Latest sample price */
  price: number;
  /** Weekday moves in cents for the starter stocks, or just the last move for the rest. */
  moves: number[][] | number;
  /** Sample price at the start of the year of history */
  yearAgo: number;
}

export const SAMPLE_STOCKS: SampleStock[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', price: 178.72, moves: sampleMoves.AAPL, yearAgo: 142.5 },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', price: 141.8, moves: sampleMoves.GOOGL, yearAgo: 98.2 },
  { symbol: 'MSFT', name: 'Microsoft Corp.', price: 378.91, moves: sampleMoves.MSFT, yearAgo: 285 },
  { symbol: 'TSLA', name: 'Tesla Inc.', price: 251.28, moves: sampleMoves.TSLA, yearAgo: 210 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', price: 495.22, moves: sampleMoves.NVDA, yearAgo: 420 },
  { symbol: 'AMD', name: 'Advanced Micro Devices', price: 145.67, moves: 321, yearAgo: 118.4 },
  { symbol: 'META', name: 'Meta Platforms Inc.', price: 505.42, moves: -815, yearAgo: 421.1 },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', price: 185.3, moves: 245, yearAgo: 151.8 },
  { symbol: 'NFLX', name: 'Netflix Inc.', price: 478.92, moves: 1123, yearAgo: 402.55 },
  { symbol: 'DIS', name: 'The Walt Disney Company', price: 112.35, moves: -68, yearAgo: 104.2 },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', price: 198.47, moves: 112, yearAgo: 171.3 },
  { symbol: 'V', name: 'Visa Inc.', price: 276.04, moves: -45, yearAgo: 258.9 },
];

const stockBySymbol = new Map(SAMPLE_STOCKS.map((stock) => [stock.symbol, stock]));

export const searchStocks = (query: string): SampleStock[] => {
  const text = query.trim().toLowerCase();
  return SAMPLE_STOCKS.filter(
    ({ symbol, name }) => symbol.toLowerCase().includes(text) || name.toLowerCase().includes(text)
  );
};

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

// Work back from the current price. Use the same weekday sequence for a month
// whether it is in progress or complete, even when the first falls on a weekend.
function recentMoves(moves: number[][], dates: string[], today: Date): number[] {
  const first = toDayString(new Date(today.getFullYear(), today.getMonth() - 2, 1));
  const recent = dates.filter(date => date >= first);
  let weekday = 0;
  return recent.map((date, i) => {
    const month = Number(date.slice(5, 7));
    if (!i || date.slice(0, 7) !== recent[i - 1].slice(0, 7)) weekday = 0;
    return moves[(month - 1) % moves.length][weekday++];
  });
}

const buildHistory = ({ symbol, price, moves, yearAgo }: SampleStock, dates: string[], today: Date): number[] => {
  const changes = typeof moves === 'number' ? [moves] : recentMoves(moves, dates, today);
  const closes = [Math.round(price * 100)];
  for (let i = changes.length - 1; i >= 0; i--) closes.push(closes[closes.length - 1] - changes[i]);

  // Join the older random walk to the close just before the sample moves.
  const seed = [...symbol].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7);
  const last = HISTORY_LENGTH - closes.length;
  const drift = [0];
  dailyMoves(seed, 0.024).slice(0, last).forEach((move, i) => drift.push(drift[i] + move + marketMoves[i]));
  const end = closes[closes.length - 1] / 100;
  const older = drift.slice(0, last).map((value, i) => {
    const share = i / last;
    return yearAgo * Math.pow(end / yearAgo, share) * Math.exp(value - share * drift[last]);
  });
  return [...older.map(value => Math.round(value * 100) / 100), ...closes.reverse().map(cents => cents / 100)];
};

/** All charts end at the same weekday and start at the same calendar boundary. */
export const sampleDates = (today: Date, range: TimeRange): string[] => {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  while (day.getDay() === 0 || day.getDay() === 6) day.setDate(day.getDate() - 1);

  const start = range === '1W'
    ? new Date(day.getFullYear(), day.getMonth(), day.getDate() - 7)
    : monthsBefore(day, { '1M': 1, '3M': 3, '1Y': 12 }[range]);

  const days: string[] = [];
  while (day >= start && days.length < HISTORY_LENGTH) {
    if (day.getDay() !== 0 && day.getDay() !== 6) days.push(toDayString(day));
    day.setDate(day.getDate() - 1);
  }
  return days.reverse();
};

// Keep just one calendar day's prices. Every chart and quote reads the same closes.
let asOf = '';
const histories = new Map<string, number[]>();

export const priceHistory = (symbol: string, today = new Date()): number[] => {
  const key = toDayString(today);
  if (asOf !== key) {
    const dates = sampleDates(today, '1Y');
    for (const stock of SAMPLE_STOCKS) histories.set(stock.symbol, buildHistory(stock, dates, today));
    asOf = key;
  }
  return histories.get(symbol) ?? [];
};

export const quoteOf = ({ symbol, name, price }: SampleStock, today = new Date()): Omit<WatchlistItem, 'id'> => {
  const previous = priceHistory(symbol, today)[HISTORY_LENGTH - 2];
  const dailyChange = Math.round((price - previous) * 100) / 100;
  return { symbol, name, currentPrice: price, dailyChange, dailyChangePercent: (dailyChange / previous) * 100 };
};

/** A saved lot can still carry yesterday's change. Never alter the visitor's shares, cost or IDs. */
export function refreshQuote<T extends WatchlistItem>(row: T, today: Date): T {
  const stock = stockBySymbol.get(row.symbol);
  if (!stock || stock.price !== row.currentPrice) return row;
  const { dailyChange, dailyChangePercent } = quoteOf(stock, today);
  return { ...row, dailyChange, dailyChangePercent };
}

/**
 * A purchase has thousandths of a share and a price in cents. Recover that
 * integer product before rounding to cents, so 0.5 × $145.67 becomes $72.84.
 * Even the form limit (10,000 × $10,000) fits in a safe integer at this scale.
 * A weighted average also recovers the already booked cost this way.
 */
export const positionCents = (shares: number, price: number): number => {
  const thousandthsOfCent = Math.round(shares * price * 100_000);
  return Math.round(thousandthsOfCent / 1000);
};

export const holdingTotals = ({ shares, avgCost, currentPrice, dailyChange }: Omit<Holding, 'id'>) => {
  const value = positionCents(shares, currentPrice);
  const cost = positionCents(shares, avgCost);
  const gain = value - cost;
  return {
    value: value / 100,
    cost: cost / 100,
    gain: gain / 100,
    gainPercent: cost > 0 ? (gain / cost) * 100 : 0,
    dayChange: (value - positionCents(shares, currentPrice - dailyChange)) / 100,
  };
};

/** Reprice today's shares at each sample close, without assuming any trade dates. */
export const holdingsHistory = (holdings: Holding[], today: Date, range: TimeRange = '1Y'): ChartDataPoint[] => {
  const dates = sampleDates(today, range);
  const offset = HISTORY_LENGTH - dates.length;
  const prices = holdings.map(({ symbol }) => priceHistory(symbol, today));
  return dates.map((date, i) => ({
    date,
    value: holdings.reduce(
      (sum, { shares, currentPrice }, h) =>
        sum + positionCents(shares, prices[h][offset + i] ?? currentPrice),
      0
    ) / 100,
  }));
};

export interface Close {
  date: string;
  /** What the holdings were worth, in cents */
  value: number;
  /** The same per symbol */
  worth: Record<string, number>;
  /** Change from the close before, in cents */
  change: number;
  /** The holding that moved the total most in the direction it went */
  mover: { symbol: string; change: number } | null;
}

/** A year of closes, each with the holding behind most of that day's change */
export const holdingsCloses = (holdings: Holding[], today: Date): Close[] => {
  const dates = sampleDates(today, '1Y');
  const offset = HISTORY_LENGTH - dates.length;
  const worth = holdings.map(({ symbol, shares, currentPrice }) => {
    const prices = priceHistory(symbol, today);
    return dates.map((_, i) => positionCents(shares, prices[offset + i] ?? currentPrice));
  });

  return dates.map((date, i) => {
    const moves = worth.map((values) => (i ? values[i] - values[i - 1] : 0));
    const change = moves.reduce((sum, move) => sum + move, 0);
    const most = moves.reduce((best, move, h) => (move * Math.sign(change) > moves[best] * Math.sign(change) ? h : best), 0);
    return {
      date,
      value: worth.reduce((sum, values) => sum + values[i], 0),
      worth: Object.fromEntries(holdings.map(({ symbol }, h) => [symbol, worth[h][i]])),
      change,
      mover: change ? { symbol: holdings[most].symbol, change: moves[most] } : null,
    };
  });
};

// ---------- Starting state ----------

/** Bought at the first price in the history, so the gain equals the chart's change over the year */
export const sampleHoldings = (today = new Date()): Holding[] =>
  Object.entries({ AAPL: 15, GOOGL: 8, MSFT: 12, TSLA: 5, NVDA: 10 }).map(([symbol, shares], i) => {
    const stock = stockBySymbol.get(symbol)!;
    return { id: String(i + 1), shares, avgCost: stock.yearAgo, ...quoteOf(stock, today) };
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
