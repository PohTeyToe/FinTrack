// Formatting utilities for FinTrack

/**
 * Round halves away from zero. Binary fractions sit just beside them (1.005 is stored
 * as 1.00499...), so drop the digits a number can't hold before rounding.
 */
export const roundTo = (value: number, digits: number): number => {
  const scale = 10 ** digits;
  return Math.sign(value) * Math.round(Number((Math.abs(value) * scale).toPrecision(13))) / scale;
};

// Kept, because making a formatter takes far longer than using it
const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Format a number as currency (USD)
 */
export const formatCurrency = (value: number, compact = false): string => {
  if (compact && Math.abs(value) >= 1000000) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: 2,
    }).format(value);
  }
  
  return dollars.format(roundTo(value, 2));
};

/**
 * Format a number as percentage
 */
export const formatPercent = (value: number, includeSign = true): string => {
  const sign = includeSign && value > 0 ? '+' : '';
  return `${sign}${roundTo(value, 2).toFixed(2)}%`;
};

/**
 * Format a price change with sign
 */
export const formatChange = (value: number): string => {
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatCurrency(value)}`;
};

/**
 * Parse a stored YYYY-MM-DD day as local midnight (a bare date string is read as UTC)
 */
export const parseDay = (day: string): Date => new Date(`${day}T00:00:00`);

/**
 * Local calendar day as YYYY-MM-DD
 */
export const toDayString = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

/**
 * The same day a number of months earlier, or that month's last day if it is shorter
 */
export const monthsBefore = (date: Date, months: number): Date => {
  const month = date.getMonth() - months;
  const lastDay = new Date(date.getFullYear(), month + 1, 0).getDate();
  return new Date(date.getFullYear(), month, Math.min(date.getDate(), lastDay));
};

/**
 * Format a stored YYYY-MM-DD day
 */
export const formatDate = (dateString: string, format: 'short' | 'long' | 'relative' = 'short'): string => {
  const date = parseDay(dateString);
  
  if (format === 'relative') {
    const today = parseDay(toDayString(new Date()));
    const diffMs = today.getTime() - date.getTime();
    // Rounded because a daylight-saving change makes a day 23 or 25 hours long
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === -1) return 'Tomorrow';
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    const ago = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`;
    if (diffDays < 30) return ago(Math.floor(diffDays / 7), 'week');
    if (diffDays < 365) return ago(Math.floor(diffDays / 30), 'month');
    return ago(Math.floor(diffDays / 365), 'year');
  }
  
  if (format === 'long') {
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
  
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

/**
 * Format a large number with abbreviations
 */
export const formatNumber = (value: number): string => {
  if (Math.abs(value) >= 1000000000) {
    return `${(value / 1000000000).toFixed(2)}B`;
  }
  if (Math.abs(value) >= 1000000) {
    return `${(value / 1000000).toFixed(2)}M`;
  }
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(2)}K`;
  }
  return value.toFixed(2);
};

/**
 * Get color class based on value (positive/negative)
 */
export const getChangeColor = (value: number): string => {
  if (value > 0) return 'text-gain';
  if (value < 0) return 'text-loss';
  return 'text-muted';
};

/**
 * Get background color class based on value
 */
export const getChangeBgColor = (value: number): string => {
  if (value > 0) return 'bg-gain/10';
  if (value < 0) return 'bg-loss/10';
  return 'bg-wash';
};

/**
 * Truncate text with ellipsis
 */
export const truncateText = (text: string, maxLength: number): string => {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
};

/**
 * Format chart date labels based on time range
 */
export const formatChartDate = (dateString: string, range: string): string => {
  const date = parseDay(dateString);
  
  switch (range) {
    case '1W':
      return date.toLocaleDateString('en-US', { weekday: 'short' });
    case '1M':
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    case '3M':
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    default:
      return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }
};

