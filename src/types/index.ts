// Core data types for FinTrack

export interface Holding {
  id: string;
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  currentPrice: number;
  dailyChange: number;
  dailyChangePercent: number;
}

export interface Expense {
  id: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  date: string;
}

export type ExpenseCategory = 'food' | 'transport' | 'entertainment' | 'bills' | 'other';

export interface WatchlistItem {
  id: string;
  symbol: string;
  name: string;
  currentPrice: number;
  dailyChange: number;
  dailyChangePercent: number;
}

export interface PortfolioSummary {
  totalValue: number;
  totalCost: number;
  totalGain: number;
  totalGainPercent: number;
  dailyChange: number;
  dailyChangePercent: number;
}

export interface ChartDataPoint {
  date: string;
  value: number;
  label?: string;
}

export interface SpendingByCategory {
  category: ExpenseCategory;
  amount: number;
  percentage: number;
  color: string;
}

export type TimeRange = '1W' | '1M' | '3M' | '1Y';

export interface ApiError {
  message: string;
  code?: string;
}

// Category display configuration. The colours are paper stock, dark enough apart to tell side by side
export const CATEGORY_CONFIG: Record<ExpenseCategory, { label: string; color: string }> = {
  food: { label: 'Food & Dining', color: '#ffd22e' },
  transport: { label: 'Transport', color: '#79c9ff' },
  entertainment: { label: 'Entertainment', color: '#c3aeff' },
  bills: { label: 'Bills & Utilities', color: '#ff9fc6' },
  other: { label: 'Other', color: '#84e3ad' },
};
