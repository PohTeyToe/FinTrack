import { describe, expect, it } from 'vitest';
import { holdingsCloses, sampleExpenses, sampleHoldings } from '../../data/sampleData';
import { storiesOf } from '../../components/tower/stories';
import { coveredShare, monthCoverage } from '../coverage';
import { monthsBefore, toDayString } from '../formatters';
import { bandsOf, gainOn, paidBy, payersOf, sum, towerMonth, towerStocks } from '../tower';

const load = (today: Date) => {
  const holdings = sampleHoldings(today);
  const expenses = sampleExpenses(today);
  const day = toDayString(today);
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const names = [0, 1, 2].map((back) => toDayString(monthsBefore(first, back)).slice(0, 7));
  return { holdings, expenses, day, names, stocks: towerStocks(holdings), months: names.map((m) => towerMonth(expenses, m, day)) };
};

describe('who paid what', () => {
  it('stacks the gains in the order you hold the stocks', () => {
    expect(bandsOf([500, 300])).toEqual([{ stock: 0, from: 0, to: 500 }, { stock: 1, from: 500, to: 800 }]);
    expect(payersOf(bandsOf([500, 300]), 400, 250)).toEqual([{ stock: 0, cents: 100 }, { stock: 1, cents: 150 }]);
  });

  it('makes up a loss before anything is paid', () => {
    expect(paidBy([-200, 500, 100], 1000)).toEqual([0, 400, 0]);
    expect(paidBy([150, -200], 1000)).toEqual([0, 0]);
    expect(paidBy([150, -200, 70], 1000)).toEqual([20, 0, 0]);
  });

  it('leaves what is over with the stock', () => {
    expect(paidBy([500, 300], 600)).toEqual([500, 100]);
  });

  it('agrees with the coverage on the other pages, to the cent, on every day of a year', () => {
    for (let back = 0; back < 12; back += 1) {
      const today = new Date(2026, 11 - back, 28, 12);
      const { holdings, expenses, day, names, stocks, months } = load(today);
      months.forEach((month, n) => {
        const { days, items } = monthCoverage(expenses, holdingsCloses(holdings, today), names[n], day);
        expect(month.days).toBe(days.length);
        days.forEach((d, i) => {
          const gains = stocks.map((s) => gainOn(month, s.symbol, s.shares, i + 1, day));
          expect(sum(gains), d.date).toBe(d.gain);
          expect(sum(paidBy(gains, d.spent)), d.date).toBe(Math.max(0, Math.min(d.gain, d.spent)));
          items.slice(0, d.arrived).forEach((item) => {
            const parts = sum(payersOf(bandsOf(gains), item.before, item.cents).map((p) => p.cents));
            expect(parts).toBe(Math.round(coveredShare(item, d) * item.cents));
          });
        });
      });
    }
  }, 30_000);
});

describe('the rounds of the film', () => {
  it('tells the last days of 2026 as the figures have it', () => {
    const { months, stocks, day } = load(new Date(2026, 11, 31, 12));
    const [asItWas, without, hard] = storiesOf(months, stocks, day);
    expect(asItWas).toMatchObject({ kind: 'month', month: '2026-12', most: 2, paid: 32796, short: 0 });
    expect(without).toMatchObject({ kind: 'without', stock: 2, left: 92747 - (93726 - 32796) });
    expect(hard).toMatchObject({ kind: 'month', month: '2026-10', short: 97047 - 75062 });
    expect(storiesOf(months, stocks, day)).toContainEqual({
      kind: 'fall', month: '2026-12', day: 17, stock: 0, lost: 3855, bill: 'sample-0-16', back: { day: 22, stock: 4 },
    });
  });

  it('always has several different rounds, whatever day the visitor comes', () => {
    for (let d = 0; d < 366; d += 1) {
      const today = new Date(2027, 0, 1 + d, 12);
      const { months, stocks, day } = load(today);
      const stories = storiesOf(months, stocks, day);
      expect(new Set(stories.map((s) => JSON.stringify(s))).size, day).toBe(stories.length);
      expect(stories.length, day).toBeGreaterThanOrEqual(5);
      expect(stories[0].kind, day).toBe('month');
      expect(stories.some((s) => s.kind === 'month' && s.short > 0), day).toBe(true);
    }
  }, 30_000);

  it('names whoever pays most of the bill, as its card does, and not the one that rose most that day', () => {
    const { months, stocks, day } = load(new Date(2027, 0, 21, 12));
    const story = storiesOf(months, stocks, day).find((s) => s.kind === 'fall');
    if (story?.kind !== 'fall' || !story.back) throw new Error('January has a fall');
    const month = months.find((m) => m.month === story.month)!;
    const at = month.bills.findIndex((b) => b.id === story.bill);
    const bands = bandsOf(stocks.map((s) => gainOn(month, s.symbol, s.shares, story.back!.day, day)));
    const payers = payersOf(bands, sum(month.bills.slice(0, at).map((b) => b.cents)), month.bills[at].cents);
    expect(stocks[payers.sort((a, b) => b.cents - a.cents)[0].stock].symbol).toBe(stocks[story.back.stock].symbol);
  });

  it('has stocks offer themselves while nobody pays: just enough shares, never one too many', () => {
    const { months, day } = load(new Date(2026, 11, 28, 12));
    const all = sum(months[0].bills.map((b) => b.cents));
    const offers = storiesOf(months, [], day, true);
    expect(offers).toHaveLength(3);
    offers.forEach((o) => {
      if (o.kind !== 'try') throw new Error('An offer was expected');
      expect(gainOn(months[0], o.symbol, o.shares, months[0].days, day)).toBeGreaterThanOrEqual(all);
      expect(gainOn(months[0], o.symbol, o.shares - 1, months[0].days, day)).toBeLessThan(all);
    });
  });

  it('has nothing to tell without bills', () => {
    const { months, stocks, day } = load(new Date(2026, 11, 28, 12));
    expect(storiesOf(months.map((m) => ({ ...m, bills: [] })), stocks, day)).toEqual([]);
  });
});
