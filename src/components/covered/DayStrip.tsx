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
  replay?: () => void;
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DayStrip = ({ days, index, onChange, playing, replay }: DayStripProps) => {
  const day = days[index];
  const last = days.length - 1;
  const { track, input, cursor, handlers } = useScrub(index, last, onChange);
  const date = `${weekdays[parseDay(day.date).getDay()]} ${shortDay(day.date)}`;
  const summary = day.arrived ? `${day.covered} of ${day.arrived} ${day.arrived === 1 ? 'bill' : 'bills'} covered` : 'no bills';
  const x = (i: number) => last ? 100 * i / last : 50;
  const stop = playing ? () => onChange(index) : undefined;
  return (
    <div className="date-ruler" {...handlers} onPointerDownCapture={stop}>
      <div className="time-track" ref={track}>
        <input
          ref={input} type="range" aria-label="Day of the month" min={0} max={last} value={index} disabled={!last}
          aria-valuetext={`${date}: stocks ${formatChange(day.gain / 100)}, spent ${formatCurrency(day.spent / 100)}, ${summary}`}
          onFocus={stop}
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
          {replay && (
            <button type="button" className="replay link" data-right={index < last / 2 || undefined}
              onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onClick={replay}>
              Play again
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default DayStrip;
