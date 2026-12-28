import { CSSProperties, useState } from 'react';
import { MonthDay } from '../../utils/coverage';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import { useScrub } from './useScrub';

interface DayStripProps {
  days: MonthDay[];
  index: number;
  onChange: (index: number) => void;
}

/** Compare amounts on the same scale, including losses to the left of zero. */
const DayStrip = ({ days, index, onChange }: DayStripProps) => {
  const [pulled, setPulled] = useState(false);
  const day = days[index];
  const last = days.length - 1;
  const change = (next: number) => {
    setPulled(true);
    onChange(next);
  };
  const { track, input, cursor, handlers } = useScrub(index, last, change);
  const high = Math.max(1, ...days.map(d => Math.max(d.gain, d.spent)));
  const low = Math.min(0, ...days.map(d => d.gain));
  const length = (cents: number) => Math.abs(cents) * 100 / (high - low) + '%';
  // Numbers getting shorter must not change the length of a dollar on the chart.
  const digits = formatChange(Math.max(high, -low) / 100).length;
  const amount = (name: string, cents: number, value: string) => (
    <div className="amount-line">
      <dt>{name}</dt>
      <dd>
        <span className="measure" data-signed={low < 0 || undefined} style={{ '--zero': length(low) } as CSSProperties}>
          <i style={{ left: length(low - Math.min(0, cents)), width: length(cents) }} />
        </span>
        <b>{value}</b>
      </dd>
    </div>
  );
  const summary = day.arrived ? `${day.covered} of ${day.arrived} ${day.arrived === 1 ? 'bill' : 'bills'} covered` : 'no bills';
  const x = (i: number) => last ? 100 * i / last : 50;
  return (
    <div className="scrubber">
      <dl className="amounts" data-loss={day.gain < 0} style={{ '--digits': digits } as CSSProperties}>
        {amount('Bills', day.spent, formatCurrency(day.spent / 100))}
        {amount(day.gain < 0 ? 'Stock loss' : 'Stock gain', day.gain, formatChange(day.gain / 100))}
      </dl>
      <div className="date-ruler" {...handlers}>
        <div className="time-track" ref={track}>
          <input
            ref={input} type="range" aria-label="Day of the month" min={0} max={last} value={index} disabled={!last}
            aria-valuetext={`${shortDay(day.date)}: stocks ${formatChange(day.gain / 100)}, spent ${formatCurrency(day.spent / 100)}, ${summary}`}
            onChange={e => change(Number(e.target.value))}
            onKeyDown={e => {
              if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
              e.preventDefault();
              change(Math.max(0, Math.min(last, index + (e.key === 'PageUp' ? 7 : -7))));
            }}
          />
          {last > 0 && days.map((d, i) => (
            <span className="time-tick" aria-hidden="true" key={d.date} style={{ left: x(i) + '%' }}>
              {i === last || (i % 7 === 0 && last - i > 3) ? i + 1 : null}
            </span>
          ))}
          <div className="cursor" ref={cursor} style={{ '--position': x(index) + 'cqw' } as CSSProperties} aria-hidden="true">
            {!pulled && last > 0 && index === last && <span className="pull-hint">Drag the date
              <svg viewBox="0 0 50 20" width="43" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 5Q22 23 48 8M38 5l10 3-6 9" />
              </svg>
            </span>}
            <span className="grip">{shortDay(day.date)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DayStrip;
