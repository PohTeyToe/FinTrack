import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ChartDataPoint, TimeRange } from '../../types';
import { formatCurrency, formatChartDate, formatDate, formatPercent } from '../../utils/formatters';

interface PortfolioChartProps {
  data: ChartDataPoint[];
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
  isLoading?: boolean;
}

const timeRanges: TimeRange[] = ['1W', '1M', '3M', '1Y'];

const RANGE_LABELS: Record<TimeRange, string> = {
  '1W': 'past week',
  '1M': 'past month',
  '3M': 'past 3 months',
  '1Y': 'past year',
};

const PortfolioChart = ({
  data,
  timeRange,
  onTimeRangeChange,
  isLoading = false,
}: PortfolioChartProps) => {
  const first = data[0];
  const last = data[data.length - 1];
  const percentChange = first?.value ? ((last.value - first.value) / first.value) * 100 : 0;
  const isPositive = percentChange >= 0;
  const chartColor = isPositive ? '#00d395' : '#ff5252';

  // Custom tooltip
  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartDataPoint }> }) => {
    if (active && payload && payload.length) {
      const point = payload[0].payload;
      return (
        <div className="bg-dark-700 border border-dark-500 rounded-lg px-3 py-2 shadow-xl">
          <p className="text-xs text-gray-400">{formatDate(point.date)}</p>
          <p className="text-sm font-semibold text-white">{formatCurrency(point.value)}</p>
        </div>
      );
    }
    return null;
  };

  if (isLoading) {
    return (
      <div className="h-[300px] flex items-center justify-center">
        <div className="animate-pulse text-gray-500">Loading chart...</div>
      </div>
    );
  }

  if (!first) {
    return <p className="text-gray-400">Add a stock to see its sample price history.</p>;
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* Value display */}
      <div className="mb-6">
        <p className="text-4xl font-bold text-white mb-1">
          {formatCurrency(last.value)}
        </p>
        <p className={`text-sm font-medium ${isPositive ? 'text-gain' : 'text-loss'}`}>
          {formatPercent(percentChange)} {RANGE_LABELS[timeRange]}
        </p>
        <p className="mt-2 text-sm text-gray-400">
          {formatCurrency(first.value)} on {formatDate(first.date)}. Current shares at past sample prices.
        </p>
      </div>

      {/* Time range buttons */}
      <div className="flex gap-2 mb-4">
        {timeRanges.map((range) => (
          <button
            key={range}
            aria-pressed={timeRange === range}
            onClick={() => onTimeRangeChange(range)}
            className={`
              px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-200
              ${
                timeRange === range
                  ? 'bg-accent text-white'
                  : 'text-gray-400 hover:text-white hover:bg-dark-600'
              }
            `}
          >
            {range}
          </button>
        ))}
      </div>

      {/* Chart */}
      <div className="relative flex-1 min-h-[250px]">
        {/* Focusing the chart selects its first day, so a press must not focus it. Tab still does. */}
        <div className="absolute inset-0" onMouseDown={(event) => event.preventDefault()}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} accessibilityLayer>
              <defs>
                <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={chartColor} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={chartColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#2a2a38"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#6b7280', fontSize: 11 }}
                tickFormatter={(date) => formatChartDate(date, timeRange)}
                interval="preserveStartEnd"
                minTickGap={50}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#6b7280', fontSize: 11 }}
                tickFormatter={(value) => formatCurrency(value, true)}
                domain={['auto', 'auto']}
                width={70}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="value"
                stroke={chartColor}
                strokeWidth={2}
                fill="url(#colorValue)"
                animationDuration={750}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default PortfolioChart;

