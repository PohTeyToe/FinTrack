import { CSSProperties } from 'react';
import { MonthDay } from '../../utils/coverage';
import { formatChange, formatCurrency, parseDay } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import { useScrub } from './useScrub';

interface DayStripProps {
  days: MonthDay[];
  index: number;
  onChange: (index: number) => void;
  playing?: boolean;
  control?: { label: string; toggle: () => void };
  hint?: boolean;
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DayStrip = ({ days, index, onChange, playing, control, hint }: DayStripProps) => {
  const day = days[index];
  const last = days.length - 1;
  const { track, input, cursor, handlers } = useScrub(index, last, onChange);
  const date = `${weekdays[parseDay(day.date).getDay()]} ${shortDay(day.date)}`;
  const summary = day.arrived ? `${day.covered} of ${day.arrived} ${day.arrived === 1 ? 'bill' : 'bills'} covered` : 'no bills';
  const x = (i: number) => last ? 100 * i / last : 50;
  return (
    <div className="date-controls">
      {control && (
        <button type="button" className="replay link" onClick={control.toggle}
          onKeyDown={event => {
            if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
          }}>
          {control.label}
        </button>
      )}
      <div className="date-ruler" {...handlers} onPointerDownCapture={event => {
        if (playing && event.button === 0 && event.isPrimary !== false) onChange(index);
      }}>
        <div className="time-track" ref={track}>
          <input
            ref={input} type="range" aria-label="Day of the month" min={0} max={last} value={index} disabled={!last}
            aria-valuetext={`${date}: stocks ${formatChange(day.gain / 100)}, spent ${formatCurrency(day.spent / 100)}, ${summary}`}
            onChange={e => onChange(Number(e.target.value))}
            onKeyDown={e => {
              if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
              e.preventDefault();
              onChange(Math.max(0, Math.min(last, index + (e.key === 'PageUp' ? 7 : -7))));
            }}
          />
          {last > 0 && days.map((d, i) => (
            <span className="time-tick" aria-hidden="true" key={d.date} style={{ left: x(i) + '%' }}>
              {i === last || (i % 7 === 0 && last - i > 3) ? i + 1 : null}
            </span>
          ))}
          <div className="cursor" ref={cursor} style={{ '--position': x(index) + 'cqw' } as CSSProperties}>
            <span className="grip" aria-hidden="true">{date}</span>
            {hint && last > 0 && (
              <span className="drag-hint" aria-hidden="true">
                <svg viewBox="0 0 28 12" width="28" height="12" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M7 1 2 6l5 5M2 6h24M21 1l5 5-5 5"/>
                </svg>
                Draggable
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DayStrip;
