import { MonthDay } from '../../utils/coverage';

// Give the first three arrivals a full second each. Price drops need a little
// more time than ordinary days. Keep short months short and cap the whole run.
export function dayDurations(days: MonthDay[]) {
  const weights = days.map((day, i) => {
    const previous = days[i - 1];
    const before = previous?.arrived ?? 0;
    if (day.arrived > before && before < 3) return 0;
    if (day.covered < previous?.covered) return 2.5;
    if (day.arrived > before) return 1.5;
    return day.gain === previous?.gain ? .5 : 1;
  });
  const slow = weights.filter(weight => !weight).length;
  const total = weights.reduce<number>((sum, weight) => sum + weight, 0);
  const unit = Math.min(320, (8200 - slow * 1000) / Math.max(1, total));
  return weights.map(weight => weight ? weight * unit : 1000);
}
