import { memo } from 'react';
import { MonthDay } from '../../utils/coverage';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import DragStrip from '../strip/DragStrip';

interface DayStripProps {
  days: MonthDay[];
  index: number;
  onChange: (index: number) => void;
  /** Day of the picked expense */
  marked?: string;
  hint?: string;
  onPress?: () => void;
}

const TOP = 12;

/** A month's stock gain and spending on one dollar scale */
const DayStrip = ({ days, index, onChange, marked, hint, onPress }: DayStripProps) => {
  const day = days[index];
  const last = days.length - 1;
  const top = Math.max(100, ...days.map((d) => Math.max(d.gain, d.spent)));
  const low = Math.min(0, ...days.map((d) => d.gain));
  const markedIndex = marked ? days.findIndex((d) => d.date === marked) : -1;
  const ticks = days
    .map((d, i) => ({ index: i, text: shortDay(d.date) }))
    .filter(({ index: i }) => i === last || (i % 7 === 0 && last - i > 3));

  return (
    <DragStrip
      count={days.length}
      index={index}
      onChange={onChange}
      label="Day of the month"
      valueText={`${shortDay(day.date)}: stocks ${formatChange(day.gain / 100)}, spent ${formatCurrency(day.spent / 100)}, ${day.covered} of ${day.arrived} expenses covered`}
      knob={shortDay(day.date)}
      ticks={ticks}
      hint={hint}
      onPress={onPress}
      className="day-strip"
    >
      {({ x, width, step, floor }) => {
        const y = (cents: number) => TOP + ((top - cents) / (top - low)) * (floor - TOP);
        // A day's spending lies under the whole day, so the last one is as wide as any other
        const edge = (i: number) => Math.max(0, Math.min(width, x(i) + step / 2));
        const steps = (to: number) =>
          `M${Math.max(0, x(0) - step / 2)} ${y(0)}${days.slice(0, to + 1).map((d, i) => `V${y(d.spent)}H${edge(i)}`).join('')}V${y(0)}Z`;
        const line = (from: number, to: number) =>
          days.slice(from, to + 1).map((d, i) => `${i ? 'L' : 'M'}${x(from + i).toFixed(1)} ${y(d.gain).toFixed(1)}`).join('');
        return (
          <>
            <path d={steps(last)} className="strip-spent-later" />
            <path d={steps(index)} className="strip-spent" />
            {/* The hole a loss digs */}
            {low < 0 && (
              <>
                <clipPath id="below-zero"><rect x={0} y={y(0)} width={width} height={Math.max(0, floor - y(0))} /></clipPath>
                <path d={`${line(0, index)}V${y(0)}H${x(0)}Z`} clipPath="url(#below-zero)" className="strip-hole" />
              </>
            )}
            <line x1={0} x2={width} y1={y(0)} y2={y(0)} className="strip-zero" />
            {markedIndex >= 0 && <line x1={x(markedIndex)} x2={x(markedIndex)} y1={TOP} y2={floor} className="strip-marked" />}
            <path d={line(index, last)} className="strip-line-later" />
            <path d={line(0, index)} className="strip-line" />
            <circle cx={x(index)} cy={y(day.gain)} r={7} className="strip-dot" />
          </>
        );
      }}
    </DragStrip>
  );
};

export default memo(DayStrip);
