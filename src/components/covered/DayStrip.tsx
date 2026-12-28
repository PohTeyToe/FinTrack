import { ReactNode, useMemo, useState } from 'react';
import { MonthDay } from '../../utils/coverage';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import { useScrub } from './useScrub';

interface DayStripProps {
  days: MonthDay[];
  index: number;
  onChange: (index: number) => void;
  onPress?: () => void;
  marked?: string;
  children?: ReactNode;
}

const width = 1000;
const floor = 112;
const top = 12;

/** A month's stock gain and spending on one dollar scale. The papers share the same pull. */
const DayStrip = ({ days, index, onChange, marked, onPress, children }: DayStripProps) => {
  const [pulled, setPulled] = useState(false);
  const day = days[index];
  const last = days.length - 1;
  const { track, input, cursor, handlers } = useScrub(index, last, onChange, () => {
    setPulled(true);
    onPress?.();
  });
  const ticks = useMemo(() => days.map((d, i) => ({
    date: d.date, position: last ? i / last * 100 : 50,
    label: i === last || (i % 7 === 0 && last - i > 3) ? i + 1 : null,
  })), [days, last]);
  const high = Math.max(100, ...days.map(d => Math.max(d.gain, d.spent)));
  const low = Math.min(0, ...days.map(d => d.gain));
  const step = width / (last || 1);
  const x = (i: number) => last ? i * step : width / 2;
  const y = (cents: number) => top + (high - cents) / (high - low) * (floor - top);
  const steps = (to: number) =>
    `M0 ${y(0)}${days.slice(0, to + 1).map((d, i) => `V${y(d.spent)}H${Math.min(width, x(i) + step / 2)}`).join('')}V${y(0)}Z`;
  const line = (from: number, to: number) =>
    days.slice(from, to + 1).map((d, i) => `${i ? 'L' : 'M'}${x(from + i)} ${y(d.gain)}`).join('');
  const marker = days.findIndex(d => d.date === marked);
  return (
    <div className="scrubber" {...handlers}>
      {children}
      <div className="time-chart">
        <div className="time-track" ref={track}>
          <input
            ref={input} type="range" aria-label="Day of the month" min={0} max={last} value={index}
            aria-valuetext={`${shortDay(day.date)}: stocks ${formatChange(day.gain / 100)}, spent ${formatCurrency(day.spent / 100)}, ${day.covered} of ${day.arrived} ${day.arrived === 1 ? 'expense' : 'expenses'} covered`}
            onChange={e => { setPulled(true); onChange(Number(e.target.value)); }}
            onKeyDown={e => {
              if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
              e.preventDefault();
              onChange(Math.max(0, Math.min(last, index + (e.key === 'PageUp' ? 7 : -7))));
            }}
          />
          <svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
            <path d={steps(last)} className="strip-spent-later" />
            <path d={steps(index)} className="strip-spent" />
            <path d={`M0 ${y(0)}H1000`} className="strip-zero" />
            {marker >= 0 && <path d={`M${x(marker)} 0V120`} className="strip-marked" />}
            <path d={line(index, last)} className="strip-line-later" />
            <path d={line(0, index)} className="strip-line" />
          </svg>
          {ticks.map(({ position, date, label }) => (
            <span className="time-tick" aria-hidden="true" key={date}
              style={{ left: `${position}%`, '--away': label ? Math.abs(position - ticks[index].position) : undefined } as React.CSSProperties}>
              {label}
            </span>
          ))}
          <div className="cursor" ref={cursor} style={{ '--position': `${x(index) / 10}%` } as React.CSSProperties} aria-hidden="true">
            <i style={{ top: `${y(day.gain) / 1.2}%` }} />
            {!pulled && last > 0 && (
              <span className={`pull-hint ${index < last / 2 ? 'after' : ''}`}>
                Drag
                <svg viewBox="0 0 50 20" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 5Q22 23 48 8M38 5l10 3-6 9" />
                </svg>
              </span>
            )}
            <span className="grip">{shortDay(day.date)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DayStrip;
