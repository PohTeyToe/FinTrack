import { MonthDay } from '../../utils/coverage';

export const playbackLimit = 10900;

// Spend the longest beats on the first three expenses and the days a tick
// disappears. Reserve time at the closing price before the next date moves.
export function dayTimings(days: MonthDay[]) {
  const beats = days.map((day, i) => {
    const previous = days[i - 1];
    const before = previous?.arrived ?? 0;
    if (day.covered < previous?.covered) return 'fall';
    if (day.arrived > before && before < 3) return 'first';
    if (day.arrived > before) return 1.5;
    return day.gain === previous?.gain ? .5 : 1;
  });
  const falls = beats.filter(beat => beat === 'fall').length;
  const first = beats.filter(beat => beat === 'first').length;
  const weight = beats.reduce<number>((total, beat) => total + (typeof beat === 'number' ? beat : 0), 0);
  // Let the high point register before the first decline.
  const peak = beats.indexOf('fall') - 1;
  const available = 10100 - first * 1000 - (peak >= 0 ? 350 : 0);
  // If a custom portfolio falls often, shorten the pauses to fit every date.
  const fall = Math.min(1850, (available - weight * 65) / Math.max(1, falls));
  const unit = Math.min(360, (available - falls * fall) / Math.max(1, weight));
  return beats.map((beat, i) => {
    if (beat === 'fall') return { duration: fall, move: fall - Math.min(1050, fall * .65) };
    const duration = beat === 'first' ? 1000 : beat * unit;
    // The closing cents should be visible for at least a frame even on fast days.
    const move = duration - Math.max(duration * .22, Math.min(32, duration / 2));
    return { duration: duration + (i === peak ? 350 : 0), move };
  });
}
