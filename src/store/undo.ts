import { Expense, Holding, WatchlistItem } from '../types';
import { positionCents } from '../data/sampleData';
import type { RootState } from './store';

/** One row before and after a change; a row that was added has no `was`, one that was removed no `is` */
interface RowChange<Row> {
  was?: Row;
  is?: Row;
  /** Ids of the rows that came after it before the change, to find its place again */
  next: string[];
}

export interface Changes {
  holdings: RowChange<Holding>[];
  items: RowChange<WatchlistItem>[];
  expenses: RowChange<Expense>[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const compare = <Row extends { id: string }>(before: Row[], after: Row[]): RowChange<Row>[] => {
  const now = new Map(after.map((row) => [row.id, row]));
  const then = new Set(before.map(({ id }) => id));
  return [
    ...before.map((was, i) => ({ was, is: now.get(was.id), next: before.slice(i + 1).map(({ id }) => id) })).filter(({ was, is }) => !same(was, is)),
    ...after.filter(({ id }) => !then.has(id)).map((is) => ({ is, next: [] })),
  ];
};

export const changesBetween = (before: RootState, after: RootState): Changes => ({
  holdings: compare(before.portfolio.holdings, after.portfolio.holdings),
  items: compare(before.watchlist.items, after.watchlist.items),
  expenses: compare(before.expenses.expenses, after.expenses.expenses),
});

/** Takes the shares of one version of a row away and adds those of another, whatever joined it since */
const shift = (now: Holding, away: Holding | undefined, back: Holding | undefined): Holding | undefined => {
  const shares = Number((now.shares - (away?.shares ?? 0) + (back?.shares ?? 0)).toFixed(3));
  const cents = (row?: Holding) => (row ? positionCents(row.shares, row.avgCost) : 0);
  const cost = cents(now) - cents(away) + cents(back);
  return shares > 0 && cost > 0 ? { ...now, shares, avgCost: cost / 100 / shares } : undefined;
};

/** Turns the changed rows back and leaves every other row as it is now, also in a list that has moved on */
const turnBack = <Row extends { id: string; symbol?: string }>(
  list: Row[],
  changes: RowChange<Row>[],
  mix?: (now: Row, away: Row | undefined, back: Row | undefined) => Row | undefined
): Row[] => {
  const rows = [...list];
  // From the end, so that a removed row finds the removed row after it
  for (const { was, is, next } of [...changes].reverse()) {
    const { id, symbol } = (is ?? was)!;
    // Another tab may have bought the same stock into a row of its own
    let place = rows.findIndex((row) => row.id === id);
    if (place < 0 && symbol) place = rows.findIndex((row) => row.symbol === symbol);
    const now = rows[place];

    if (!is) {
      if (!now) {
        const after = rows.findIndex((row) => next.includes(row.id));
        rows.splice(after < 0 ? rows.length : after, 0, was!);
      }
      if (now && now.id !== id && mix) rows[place] = mix(now, undefined, was) ?? now;
    } else if (now) {
      const back = same(now, is) || !mix ? was : mix(now, is, was);
      if (back) rows[place] = back;
      else rows.splice(place, 1);
    }
  }
  return rows;
};

export const undoChanges = (state: RootState, { holdings, items, expenses }: Changes): RootState => ({
  portfolio: { ...state.portfolio, holdings: turnBack(state.portfolio.holdings, holdings, shift) },
  watchlist: { ...state.watchlist, items: turnBack(state.watchlist.items, items) },
  expenses: {
    ...state.expenses,
    expenses: turnBack(state.expenses.expenses, expenses).sort((a, b) => b.date.localeCompare(a.date)),
  },
});
