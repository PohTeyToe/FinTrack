import { priceHistory, sampleDates } from '../../data/sampleData';
import { useToday } from '../../hooks/useToday';
import { formatPercent, parseDay } from '../../utils/formatters';

const WIDTH = 100;
const HEIGHT = 40;

interface StockMiniChartProps {
  symbol: string;
  className?: string;
}

/** The stock's sample price over the last month, green when it ended higher than it began */
const StockMiniChart = ({ symbol, className = 'w-20 h-10' }: StockMiniChartProps) => {
  const prices = priceHistory(symbol).slice(-sampleDates(parseDay(useToday()), '1M').length);
  if (prices.length === 0) return <div className={className} />;

  const change = (prices[prices.length - 1] / prices[0] - 1) * 100;
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const points = prices
    .map((price, i) => {
      const x = (i / (prices.length - 1)) * WIDTH;
      const y = HEIGHT - 3 - ((price - low) / (high - low)) * (HEIGHT - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      className={`${className} ${change >= 0 ? 'text-gain' : 'text-loss'}`}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${symbol} over the last month: ${formatPercent(change)}`}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};

export default StockMiniChart;
