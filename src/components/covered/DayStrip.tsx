import { CSSProperties, useState } from 'react';
import { MonthDay } from '../../utils/coverage';
import { formatChange, formatCurrency, parseDay } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import { useScrub } from './useScrub';

interface DayStripProps {
  days: MonthDay[];
  index: number;
  onChange: (index: number) => void;
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DayStrip = ({ days, index, onChange }: DayStripProps) => {
  const [pulled, setPulled] = useState(false);
  const day = days[index];
  const last = days.length - 1;
  const change = (next: number) => {
    setPulled(true);
    onChange(next);
  };
  const { track, input, cursor, handlers } = useScrub(index, last, change);
  const date = `${weekdays[parseDay(day.date).getDay()]} ${shortDay(day.date)}`;
  const summary = day.arrived ? `${day.covered} of ${day.arrived} ${day.arrived === 1 ? 'bill' : 'bills'} covered` : 'no bills';
  const x = (i: number) => last ? 100 * i / last : 50;
  return (
    <div className="date-ruler" {...handlers}>
      <div className="time-track" ref={track}>
        <input
          ref={input} type="range" aria-label="Day of the month" min={0} max={last} value={index} disabled={!last}
          aria-valuetext={`${date}: stocks ${formatChange(day.gain / 100)}, spent ${formatCurrency(day.spent / 100)}, ${summary}`}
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
          <span className="grip">{date}</span>
        </div>
      </div>
    </div>
  );
};

export default DayStrip;
