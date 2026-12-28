import { ReactNode, useId, useMemo, useState } from 'react';
import { MonthDay } from '../../utils/coverage';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import { useScrub } from './useScrub';

interface DayStripProps {
  days: MonthDay[];
  index: number;
  onChange: (index: number) => void;
  onPress?: () => (() => void) | void;
  marked?: string;
  rolling?: boolean;
  children?: ReactNode;
}

const width = 1000;
const floor = 112;
const top = 12;

/** A month's stock gain and spending on one dollar scale. The papers share the same pull. */
const DayStrip = ({ days, index, onChange, marked, onPress, rolling, children }: DayStripProps) => {
  const [pulled, setPulled] = useState(false);
  const day = days[index];
  const last = days.length - 1;
  const { track, trackWidth, input, cursor, handlers } = useScrub(index, last, onChange, () => {
    setPulled(true);
    return onPress?.();
  });
  const billMask = useId();
  // The month stays fixed during a drag. Only the split between past and future changes.
  const { ticks, spent, gains, line, x, y } = useMemo(() => {
    const high = Math.max(100, ...days.map(d => Math.max(d.gain, d.spent)));
    const low = Math.min(0, ...days.map(d => d.gain));
    const step = width / (last || 1);
    const x = (i: number) => last ? i * step : width / 2;
    const y = (cents: number) => top + (high - cents) / (high - low) * (floor - top);
    const ticks = days.map((d, i) => ({
      date: d.date, position: x(i) / 10,
      label: i === last || (i % 7 === 0 && last - i > 3) ? i + 1 : null,
    }));
    const points = days.map((d, i) => `${x(i)} ${y(d.gain)}`);
    const line = (from: number, to: number) => 'M' + points.slice(from, to + 1).join('L');
    const steps = days.map((d, i) => `V${y(d.spent)}H${Math.min(width, x(i) + step / 2)}`);
    const spent = `M0 ${y(0)}${steps.join('')}V${y(0)}Z`;
    // Only the overlap between the gain and the spending steps is covered.
    const gains = last ? line(0, last) : `M0 ${y(days[0].gain)}H${width}`;
    return { ticks, spent, gains, line, x, y };
  }, [days, last]);
  const marker = days.findIndex(d => d.date === marked);
  const hint = !pulled && last > 0;
  const showTick = (position: number) => {
    const offset = (position - ticks[index].position) * trackWidth / 100;
    const nearHint = hint && (index < last / 2 ? offset > 0 : offset < 0);
    return Math.abs(offset) > (nearHint ? (trackWidth < 450 ? 135 : 182) : 80);
  };
  const summary = day.arrived ? `${day.covered} of ${day.arrived} ${day.arrived === 1 ? 'bill' : 'bills'} covered` : 'no bills';
  return (
    <div className="scrubber" data-rolling={rolling} {...handlers}>
      {children}
      <div className="time-chart">
        <div className="time-track" ref={track}>
          <input
            ref={input} type="range" aria-label="Day of the month" min={0} max={last} value={index}
            aria-valuetext={`${shortDay(day.date)}: stocks ${formatChange(day.gain / 100)}, spent ${formatCurrency(day.spent / 100)}, ${summary}`}
            onChange={e => { setPulled(true); onChange(Number(e.target.value)); }}
            onKeyDown={e => {
              if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
              e.preventDefault();
              onChange(Math.max(0, Math.min(last, index + (e.key === 'PageUp' ? 7 : -7))));
            }}
          />
          <svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
            <clipPath id={billMask}><path d={spent} /></clipPath>
            <path d={spent} className="strip-spent" />
            <path d={`${gains}V${y(0)}H0Z`} clipPath={`url(#${billMask})`} className="strip-covered" />
            <path d={`M0 ${y(0)}H1000`} className="strip-zero" />
            {marker >= 0 && <path d={`M${x(marker)} 0V120`} className="strip-marked" />}
            <path d={line(index, last)} className="strip-line-later" />
            <path d={line(0, index)} className="strip-line" />
          </svg>
          {ticks.map(({ position, date, label }) => (
            <span className="time-tick" aria-hidden="true" key={date}
              style={{ left: `${position}%` }}>
              {label && showTick(position) ? label : null}
            </span>
          ))}
          <div className="cursor" ref={cursor} style={{ '--position': `${x(index) / 10}%` } as React.CSSProperties} aria-hidden="true">
            <i style={{ top: `${y(day.gain) / 1.2}%` }} />
            {hint && (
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
