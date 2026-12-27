import { useState } from 'react';
import { ChartDataPoint, TimeRange } from '../../types';
import { formatChartDate, formatCurrency, formatDate, formatPercent } from '../../utils/formatters';
import DragStrip from '../strip/DragStrip';

interface PortfolioChartProps {
  data: ChartDataPoint[];
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
}

const timeRanges: TimeRange[] = ['1W', '1M', '3M', '1Y'];

const RANGE_LABELS: Record<TimeRange, string> = {
  '1W': 'past week',
  '1M': 'past month',
  '3M': 'past 3 months',
  '1Y': 'past year',
};

const TOP = 24;

/** Round dollar steps that give the scale about four lines */
const gridLines = (low: number, high: number): number[] => {
  const rough = (high - low) / 4 || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = power * ([1, 2, 5, 10].find((m) => m * power >= rough) ?? 10);
  const lines = [];
  for (let line = Math.ceil(low / step) * step; line <= high; line += step) lines.push(line);
  return lines;
};

const PortfolioChart = ({ data, timeRange, onTimeRangeChange }: PortfolioChartProps) => {
  const [chosen, setChosen] = useState<number | null>(null);
  const first = data[0];
  const last = data[data.length - 1];

  if (!first) return <p className="text-muted">Add a stock to see its sample price history.</p>;

  const percentChange = first.value ? ((last.value - first.value) / first.value) * 100 : 0;
  const index = Math.min(chosen ?? data.length - 1, data.length - 1);
  const point = data[index];
  const values = data.map(({ value }) => value);
  const room = (Math.max(...values) - Math.min(...values)) * 0.08 || first.value * 0.02 || 1;
  const low = Math.min(...values) - room;
  const high = Math.max(...values) + room;

  const knob = `${formatDate(point.date)}  ${formatCurrency(point.value)}`;

  // As many dates as fit a phone, both ends included
  const marks = Math.min(5, data.length);
  const ticks = Array.from({ length: marks }, (_, i) => Math.round((i * (data.length - 1)) / Math.max(1, marks - 1)))
    .map((i) => ({ index: i, text: formatChartDate(data[i].date, timeRange) }));

  return (
    <div>
      <div className="mb-5 mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <p className="narrow text-3xl font-extrabold">{formatCurrency(last.value)}</p>
            <p className={`font-bold ${percentChange >= 0 ? 'text-gain' : 'text-loss'}`}>
              {formatPercent(percentChange)} {RANGE_LABELS[timeRange]}
            </p>
          </div>
          <p className="mt-1 text-muted">
            {formatCurrency(first.value)} on {formatDate(first.date)}. Current shares at past sample prices.
          </p>
        </div>

        <div className="flex border-2 border-ink">
          {timeRanges.map((range) => (
            <button
              key={range}
              aria-pressed={timeRange === range}
              onClick={() => {
                setChosen(null);
                onTimeRangeChange(range);
              }}
              className={`h-11 min-w-[3.25rem] font-bold ${timeRange === range ? 'bg-ink text-paper' : 'hover:bg-wash'}`}
            >
              {range}
            </button>
          ))}
        </div>
      </div>

      <DragStrip
        count={data.length}
        index={index}
        onChange={setChosen}
        onHoverEnd={() => setChosen(null)}
        label="Day in the portfolio chart"
        valueText={`${formatDate(point.date)}: ${formatCurrency(point.value)}`}
        knob={knob}
        knobWidth={Math.max(168, knob.length * 7.4 + 34)}
        inset={20}
        ticks={ticks}
        className="worth-strip"
      >
        {({ x, width, floor }) => {
          const y = (value: number) => TOP + ((high - value) / (high - low)) * (floor - TOP);
          const line = data.map(({ value }, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join('');
          const start = y(first.value);
          const area = `${line}V${start}H${x(0)}Z`;
          return (
            <>
              <clipPath id="above-start"><rect x={0} y={0} width={width} height={start} /></clipPath>
              <clipPath id="below-start"><rect x={0} y={start} width={width} height={Math.max(0, floor - start)} /></clipPath>
              {gridLines(low, high).map((value) => (
                <g key={value}>
                  <line x1={0} x2={width} y1={y(value)} y2={y(value)} className="worth-grid" />
                  <text x={0} y={y(value) - 5} className="strip-tick">
                    ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                  </text>
                </g>
              ))}
              {/* Green above where the range began, pink below it */}
              <path d={area} clipPath="url(#above-start)" fill="#84e3ad" />
              <path d={area} clipPath="url(#below-start)" fill="#ff9fc6" />
              <line x1={x(0)} x2={x(data.length - 1)} y1={start} y2={start} className="strip-marked" />
              <path d={line} className="strip-line" style={{ strokeWidth: 3 }} />
              <circle cx={x(index)} cy={y(point.value)} r={7} className="strip-dot" />
            </>
          );
        }}
      </DragStrip>
    </div>
  );
};

export default PortfolioChart;
