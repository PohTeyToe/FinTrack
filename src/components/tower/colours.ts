/** One flat colour per stock, on the page, in the words and in every bill it pays */
export interface Paint { fill: string; text: string }
const INK = '#1a1446';
const paints: Record<string, Paint> = {
  AAPL: { fill: '#ff5a47', text: INK },
  GOOGL: { fill: '#ffc928', text: INK },
  MSFT: { fill: '#3668f0', text: '#ffffff' },
  TSLA: { fill: '#7b3fc4', text: '#ffffff' },
  NVDA: { fill: '#23b26d', text: INK },
  AMD: { fill: '#ff9238', text: INK },
  META: { fill: '#18b7d6', text: INK },
  AMZN: { fill: '#ff8fc0', text: INK },
  NFLX: { fill: '#a81f38', text: '#ffffff' },
  DIS: { fill: '#97a3ff', text: INK },
  JPM: { fill: '#0c7a77', text: '#ffffff' },
  V: { fill: '#a9d13a', text: INK },
};
export const paintOf = (symbol: string): Paint => paints[symbol] ?? { fill: '#8a86a8', text: INK };

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mixed = new Map<string, string>();
/** A colour stepping back, from 0 to 1 */
export const fade = (hex: string, by: number, into = '#d3e8fb'): string => {
  const step = Math.round(by * 12);
  if (!step) return hex;
  const key = `${hex}${step}`;
  if (!mixed.has(key)) {
    const to = parts(into);
    mixed.set(key, `rgb(${parts(hex).map((v, i) => Math.round(v + ((to[i] - v) * step * 0.85) / 12)).join()})`);
  }
  return mixed.get(key)!;
};
