import { gainOn, paidBy, sum, TowerMonth, TowerStock } from '../../utils/tower';
import { monthName } from '../../utils/shortDay';

/** What the film can tell about a month. Everything is worked out from the figures on screen. */
export type Story =
  | { kind: 'month'; month: string; most: number; paid: number; short: number }
  | { kind: 'without'; month: string; stock: number; left: number; helper: number; more: number }
  | { kind: 'fall'; month: string; day: number; stock: number; lost: number; bill: string; back?: { day: number; stock: number } }
  | { kind: 'bill'; month: string; bill: string };

const MOST_EXTRA = 60;

const teller = (stocks: TowerStock[], today: string) => {
  const gains = (m: TowerMonth, day: number) => stocks.map(({ symbol, shares }) => gainOn(m, symbol, shares, day, today));
  const spent = (m: TowerMonth, day: number) => sum(m.bills.filter((b) => b.day <= day).map((b) => b.cents));

  const asItWas = (m: TowerMonth): Story | undefined => {
    if (!m.bills.length || !stocks.length) return undefined;
    const now = gains(m, m.days);
    const all = spent(m, m.days);
    const paid = paidBy(now, all);
    const most = paid.indexOf(Math.max(...paid));
    return { kind: 'month', month: m.month, most, paid: paid[most], short: Math.max(0, all - sum(now)) };
  };

  /** Take a stock out, then see how many more of another would make up for it */
  const without = (m: TowerMonth, rank: number): Story | undefined => {
    const now = gains(m, m.days);
    const all = spent(m, m.days);
    const paid = paidBy(now, all);
    const order = paid.map((_, i) => i).sort((a, b) => paid[b] - paid[a]);
    const stock = order[rank];
    if (stock === undefined || stocks.length < 2 || paid[stock] <= 0) return undefined;
    const rest = sum(now) - now[stock];
    const left = Math.max(0, all - rest);
    if (!left) return undefined;
    const helper = order.filter((i) => i !== stock).sort((a, b) => now[b] - now[a])[0];
    const { symbol, shares } = stocks[helper];
    for (let more = 1; more <= MOST_EXTRA; more++) {
      if (rest - now[helper] + gainOn(m, symbol, shares + more, m.days, today) >= all) {
        return { kind: 'without', month: m.month, stock, left, helper, more };
      }
    }
    return { kind: 'without', month: m.month, stock, left, helper, more: 0 };
  };

  /** The worst day on which a paid bill came loose, and who paid for it again */
  const fall = (m: TowerMonth): Story | undefined => {
    let worst: Extract<Story, { kind: 'fall' }> | undefined;
    for (let day = 2; day <= m.days; day++) {
      const before = gains(m, day - 1);
      const now = gains(m, day);
      if (sum(now) >= sum(before)) continue;
      let top = 0;
      const loose = m.bills.filter((b) => b.day < day).map((b) => ({ bill: b, top: (top += b.cents) }))
        .filter((b) => b.top <= sum(before) && b.top > sum(now))[0];
      if (!loose) continue;
      const moves = now.map((g, i) => g - before[i]);
      const stock = moves.indexOf(Math.min(...moves));
      if (worst && -moves[stock] <= worst.lost) continue;
      let back: { day: number; stock: number } | undefined;
      for (let d = day + 1; d <= m.days && !back; d++) {
        if (sum(gains(m, d)) < loose.top) continue;
        const from = gains(m, d - 1);
        const rises = gains(m, d).map((g, i) => g - from[i]);
        back = { day: d, stock: rises.indexOf(Math.max(...rises)) };
      }
      worst = { kind: 'fall', month: m.month, day, stock, lost: -moves[stock], bill: loose.bill.id, back };
    }
    return worst;
  };

  /** The smallest bill without which the month would have fitted */
  const oneBill = (m: TowerMonth): Story | undefined => {
    const short = spent(m, m.days) - sum(gains(m, m.days));
    const bill = short > 0 ? [...m.bills].sort((a, b) => a.cents - b.cents).find((b) => b.cents >= short && b.day <= m.days) : undefined;
    return bill && m.bills.length > 1 ? { kind: 'bill', month: m.month, bill: bill.id } : undefined;
  };
  return { asItWas, without, fall, oneBill };
};

/** A month that has only just begun has little to show, so the film starts with the one before */
export const mainMonth = (months: TowerMonth[]) =>
  months.find((m) => m.bills.length >= 6) ?? [...months].sort((a, b) => b.bills.length - a.bills.length)[0] ?? months[0];

/** Every round tells something else. `months` comes newest first */
export const storiesOf = (months: TowerMonth[], stocks: TowerStock[], today: string): Story[] => {
  if (!stocks.length || !months.some((m) => m.bills.length)) return [];
  const { asItWas, without, fall, oneBill } = teller(stocks, today);
  const main = mainMonth(months);
  const others = months.filter((m) => m !== main && m.bills.length);
  const shortest = others
    .map((m) => ({ m, story: asItWas(m) }))
    .filter(({ story }) => story?.kind === 'month' && story.short > 0)
    .sort((a, b) => (b.story as { short: number }).short - (a.story as { short: number }).short)
    .map(({ m }) => m);
  const [hard, next] = [...shortest, ...others.filter((m) => !shortest.includes(m))];
  return [
    asItWas(main), without(main, 0),
    hard && asItWas(hard), hard && without(hard, 0),
    fall(main), oneBill(main),
    next && asItWas(next), next && fall(next),
  ].filter((story): story is Story => Boolean(story));
};

export const monthWord = (month: string) => monthName(month);
