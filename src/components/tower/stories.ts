import { bandsOf, gainOn, paidBy, payersOf, sum, TowerMonth, TowerStock } from '../../utils/tower';

/** What the film can tell about a month. Everything is worked out from the figures on screen. */
export type Story =
  | { kind: 'month'; month: string; most: number; paid: number; short: number }
  | { kind: 'without'; month: string; stock: number; left: number; helper: number; more: number }
  | { kind: 'fall'; month: string; day: number; stock: number; lost: number; bill: string; back?: { day: number; stock: number } }
  | { kind: 'bill'; month: string; bill: string }
  | { kind: 'before'; month: string; gained: number }
  | { kind: 'try'; month: string; symbol: string; name: string; shares: number }
  | { kind: 'enough'; month: string; stock: number; shares: number; more: number }
  | { kind: 'best'; month: string; stock: number; day: number; gained: number };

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
  const without = (m: TowerMonth): Story | undefined => {
    const now = gains(m, m.days);
    const all = spent(m, m.days);
    const paid = paidBy(now, all);
    const order = paid.map((_, i) => i).sort((a, b) => paid[b] - paid[a]);
    const [stock] = order;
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
        // Whoever pays most of the bill that day, as its card says too
        const payers = payersOf(bandsOf(gains(m, d)), loose.top - loose.bill.cents, loose.bill.cents);
        back = { day: d, stock: payers.sort((a, b) => b.cents - a.cents)[0].stock };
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
  /** What the same shares did in a month without bills */
  const before = (m: TowerMonth): Story => ({ kind: 'before', month: m.month, gained: sum(gains(m, m.days)) });
  /** How many shares of the largest stock are just enough for the month: more than you hold, or fewer */
  const enough = (m: TowerMonth): Story | undefined => {
    const now = gains(m, m.days), all = spent(m, m.days), stock = now.indexOf(Math.max(...now));
    if (!all || !(now[stock] > 0)) return undefined;
    const { symbol, shares } = stocks[stock], need = all - (sum(now) - now[stock]);
    const pays = (n: number) => gainOn(m, symbol, n, m.days, today) >= need;
    const each = now[stock] / shares;
    if (need < each * 2) return undefined; // the others nearly manage without it
    let n = Math.max(1, Math.floor(need / each) - 2);
    for (let tries = 0; tries < 8 && !pays(n); tries++) n++;
    const more = n - shares;
    return pays(n) && n <= 10_000 && Math.abs(more) >= 1 ? { kind: 'enough', month: m.month, stock, shares: n, more } : undefined;
  };
  /** The day on which one stock gained the most */
  const best = (m: TowerMonth): Story | undefined => {
    let top: Extract<Story, { kind: 'best' }> | undefined;
    for (let day = 1; day <= m.days; day++) {
      const before = gains(m, day - 1);
      gains(m, day).forEach((g, stock) => {
        if (g - before[stock] > (top?.gained ?? 0)) top = { kind: 'best', month: m.month, stock, day, gained: g - before[stock] };
      });
    }
    return top;
  };
  return { asItWas, without, fall, oneBill, enough, best, before };
};

/** A month that has only just begun has little to show, so the film starts with the one before */
export const mainMonth = (months: TowerMonth[]) =>
  months.find((m) => m.bills.length >= 6) ?? [...months].sort((a, b) => b.bills.length - a.bills.length)[0] ?? months[0];

/** Bills nobody pays for yet: how many shares of one stock would. Those that need the fewest come first */
const offers = (m: TowerMonth, today: string): Story[] => {
  const all = sum(m.bills.filter((b) => b.day <= m.days).map((b) => b.cents));
  if (!all) return [];
  const { symbols, names } = SHOWN;
  return symbols.flatMap((symbol, i) => {
    const each = gainOn(m, symbol, 1000, m.days, today) / 1000;
    if (each <= 0) return [];
    let shares = Math.max(1, Math.floor(all / each));
    while (gainOn(m, symbol, shares, m.days, today) < all) shares++;
    return shares <= 10_000 ? [{ kind: 'try' as const, month: m.month, symbol, name: names[i], shares }] : [];
  }).sort((a, b) => a.shares - b.shares).slice(0, 3);
};
const SHOWN = { symbols: ['NVDA', 'MSFT', 'AAPL', 'GOOGL', 'TSLA'], names: ['Nvidia', 'Microsoft', 'Apple', 'Google', 'Tesla'] };

/** Every round tells something else. `months` comes newest first */
export const storiesOf = (months: TowerMonth[], stocks: TowerStock[], today: string, own = false): Story[] => {
  if (!months.some((m) => m.bills.length)) return [];
  if (!stocks.length) return offers(mainMonth(months), today);
  const { asItWas, without, fall, oneBill, enough, best, before } = teller(stocks, today);
  const main = mainMonth(months);
  // A month that has only just begun is no round of its own
  const others = months.filter((m) => m !== main && m.bills.length >= Math.min(6, main.bills.length));
  const shortest = others
    .map((m) => ({ m, story: asItWas(m) }))
    .filter(({ story }) => story?.kind === 'month' && story.short > 0)
    .sort((a, b) => (b.story as { short: number }).short - (a.story as { short: number }).short)
    .map(({ m }) => m);
  const [hard, next] = [...shortest, ...others.filter((m) => !shortest.includes(m))];
  // The month itself comes first. One that has little to tell gets help from the others
  const first = (tell: (m: TowerMonth) => Story | undefined) => [main, hard, next].reduce<Story | undefined>((found, m) => found ?? (m && tell(m)), undefined);
  const stories = [
    asItWas(main), without(main),
    hard && asItWas(hard),
    first(fall), first(oneBill),
  ].filter((story): story is Story => Boolean(story));
  const last = months[months.indexOf(main) + 1];
  const more = [enough(main), last && !last.bills.length ? before(last) : undefined, best(main)].filter((story): story is Story => Boolean(story));
  // A small page of one's own gets rounds that are true for it. The example only when it has little to tell
  stories.push(...(own ? more : more.slice(0, Math.max(0, 5 - stories.length))));
  return stories;
};
