// Redux store with localStorage persistence
//
// Several tabs share one saved copy, so a tab never writes its own version over it. Every change is a
// small step: it shows at once, and is then applied to the newest saved copy while no other tab writes.
import { configureStore, combineReducers, createAction, Middleware, nanoid, UnknownAction } from '@reduxjs/toolkit';
import portfolioReducer, { addHolding } from './portfolioSlice';
import watchlistReducer from './watchlistSlice';
import expensesReducer from './expensesSlice';
import { CATEGORY_CONFIG, Expense, Holding, WatchlistItem } from '../types';
import { toDayString } from '../utils/formatters';
import { Changes, changesBetween, undoChanges } from './undo';

const rootReducer = combineReducers({
  portfolio: portfolioReducer,
  watchlist: watchlistReducer,
  expenses: expensesReducer,
});

// Infer root state type from root reducer
export type RootState = ReturnType<typeof rootReducer>;

// Not the older 'fintrack-state', which holds random figures that no longer match the sample prices
export const STORAGE_KEY = 'fintrack-demo';

/**
 * Two books that never mix: the example with its sample data, and what the visitor put in. One is open
 * at a time. The example starts fresh every month, your own stays until you empty it.
 */
export type BookName = 'example' | 'mine';
const MINE_KEY = 'fintrack-mine';
const OPEN_KEY = 'fintrack-open';
const keyOf = (name: BookName) => (name === 'mine' ? MINE_KEY : STORAGE_KEY);

let book: BookName = 'example';
try {
  if (localStorage.getItem(OPEN_KEY) === 'mine' && localStorage.getItem(MINE_KEY)) book = 'mine';
} catch {
  // Without storage there is only the example to open
}

const currentMonth = () => toDayString(new Date()).slice(0, 7);

// Month the data on screen belongs to
let month = currentMonth();
// Day its sample expenses run to
let sampleDay = toDayString(new Date());

// ---------- Steps ----------

/** Puts the sample data back */
export const resetDemo = createAction('store/resetDemo');
/** Empties the visitor's own book */
const clearMine = createAction('store/clearMine');
const undo = createAction<Changes>('store/undo');
/** Shows the shared data, which is not a change of this tab's own */
const show = createAction<RootState>('store/show');

const reducer: typeof rootReducer = (state, action) => {
  if (show.match(action)) return action.payload;
  if (undo.match(action) && state) return undoChanges(state as RootState, action.payload);
  if (clearMine.match(action)) return emptyBook();
  return rootReducer(resetDemo.match(action) ? undefined : state, action);
};

const sampleData = () => rootReducer(undefined, resetDemo());
function emptyBook(): RootState {
  const { portfolio, watchlist, expenses } = rootReducer(undefined, { type: 'store/empty' });
  return { portfolio: { ...portfolio, holdings: [] }, watchlist: { ...watchlist, items: [] }, expenses: { ...expenses, expenses: [] } };
}
/** What a book holds before anything is changed in it */
const blank = () => (book === 'mine' ? emptyBook() : sampleData());

interface Step {
  id: string;
  action: UnknownAction;
}

const run = (state: RootState, { action }: Step): RootState => reducer(state, action);

// ---------- The saved copy ----------

interface Copy {
  state: RootState;
  day?: string;
  /** Ids of the latest steps in it, by which a tab can tell that its own was written over. An older version keeps none */
  steps?: string[];
}

const STEPS_KEPT = 50;

const isText = (value: unknown) => typeof value === 'string';
const areNumbers = (...values: unknown[]) => values.every(Number.isFinite);
const isDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isQuote = (q: Holding | WatchlistItem) =>
  isText(q.id) && isText(q.symbol) && isText(q.name) && areNumbers(q.currentPrice, q.dailyChange, q.dailyChangePercent);

const isHolding = (h: Holding) => isQuote(h) && areNumbers(h.shares, h.avgCost);
const isExpense = (e: Expense) =>
  isText(e.id) && areNumbers(e.amount) && Object.keys(CATEGORY_CONFIG).includes(e.category) && isText(e.description) && isDay(e.date);
/** Storage can hold anything: an older version's data, or something edited by hand */
const isWhole = ({ portfolio, watchlist, expenses }: RootState) =>
  portfolio.holdings.every(isHolding) && watchlist.items.every(isQuote) && expenses.expenses.every(isExpense);

// A save from an earlier month has no expenses in this one, so it is left out and the visitor starts
// with fresh sample data. After a reset only the steps are saved, so the next visit gets sample data
// that ends on its own day.
const readCopy = (): Copy | undefined => {
  try {
    const { month: savedMonth, day, steps, moved: _, apart: __, ...state } = JSON.parse(localStorage.getItem(keyOf(book))!);
    if (book === 'example' && savedMonth !== currentMonth()) return undefined;
    const ids = Array.isArray(steps) ? steps.filter(isText) : undefined;
    if (ids && !Object.keys(state).length) {
      return { state: blank(), day: toDayString(new Date()), steps: ids };
    }
    return isWhole(state) ? { state, day: isDay(day) ? day : undefined, steps: ids } : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Until December 2026 there was one book, and what visitors added stood between the sample rows. Such
 * rows move to their own book, before the example starts a new month, and only if that worked. A tab
 * that still runs an older version can put more there later: its copies lack the mark `apart`.
 */
/** Set by the version before this one once it had moved everything */
const MOVED_KEY = 'fintrack-moved';
const SAMPLE_ID = /^(sample-\d+-\d+|\d{1,2})$/;
/** Ids of the rows that have moved. They stay in the visitor's book, so that no row can ever come twice */
let taken: string[] = [];
const TAKEN_KEPT = 300;

interface Rows { holdings: Holding[]; items: WatchlistItem[]; expenses: Expense[] }
/** Every row that can be read, also from a copy of which a part is broken */
const rowsOf = (text: string | null): Rows & { copy: Record<string, unknown> } => {
  let copy: Record<string, unknown> = {};
  try {
    copy = JSON.parse(text ?? '{}') ?? {};
  } catch {
    // Nothing in it can be read
  }
  const list = <Row,>(part: string, name: string, ok: (row: Row) => boolean): Row[] => {
    const rows = (copy[part] as Record<string, unknown> | undefined)?.[name];
    return Array.isArray(rows) ? rows.filter((row) => row && typeof row === 'object' && ok(row)) : [];
  };
  return {
    copy, holdings: list('portfolio', 'holdings', isHolding), items: list('watchlist', 'items', isQuote), expenses: list('expenses', 'expenses', isExpense),
  };
};

/** Returns whether nothing of the visitor's is left in the old copy. Until then nothing may be written over it */
const moveOwnRows = (): boolean => {
  let old: string | null, mineText: string | null, done: boolean;
  try {
    [old, mineText] = [localStorage.getItem(STORAGE_KEY), localStorage.getItem(MINE_KEY)];
    done = Boolean(localStorage.getItem(MOVED_KEY));
  } catch {
    return true; // Without storage there is nothing to lose
  }
  const from = rowsOf(old), mine = rowsOf(mineText);
  const isOwn = ({ id }: { id: string }) => !SAMPLE_ID.test(id);
  const own = [...from.holdings, ...from.items, ...from.expenses].filter(isOwn).map(({ id }) => id);
  // The version before only noted that it had moved them all. Without the other note it was closed halfway
  const marks = mine.copy.moved;
  taken = Array.isArray(marks) ? marks.filter(isText) : marks && !done ? own : [];
  if (from.copy.apart || !own.length) return true;
  const isNew = ({ id }: { id: string }) => isOwn({ id }) && !taken.includes(id);
  try {
    if (own.some((id) => isNew({ id }))) {
      const next = [...new Set([...taken, ...own])].slice(-TAKEN_KEPT);
      const { portfolio, watchlist, expenses } = emptyBook();
      // One write, with the ids in it: a page closed right after it finds that they are there
      localStorage.setItem(MINE_KEY, JSON.stringify({
        month: currentMonth(), day: toDayString(new Date()), steps: Array.isArray(mine.copy.steps) ? mine.copy.steps : [], moved: next,
        // Shares of a stock that is there already join its row, as the form does it
        portfolio: from.holdings.filter(isNew).reduce((state, payload) => portfolioReducer(state, { type: addHolding.type, payload }), { ...portfolio, holdings: mine.holdings }),
        watchlist: { ...watchlist, items: [...mine.items, ...from.items.filter((row) => isNew(row) && !mine.items.some(({ symbol }) => symbol === row.symbol))] },
        expenses: { ...expenses, expenses: [...mine.expenses, ...from.expenses.filter(isNew)].sort((a, b) => b.date.localeCompare(a.date)) },
      }));
      taken = next;
    }
    const { copy } = from, rest = (part: string, name: string, rows: { id: string }[]) => ({ ...(copy[part] as object), [name]: rows.filter((row) => !isOwn(row)) });
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...copy, apart: 1, portfolio: rest('portfolio', 'holdings', from.holdings), watchlist: rest('watchlist', 'items', from.items), expenses: rest('expenses', 'expenses', from.expenses),
    }));
    return true;
  } catch {
    // No room. The old copy stays as it is, and the next save or visit tries again
    return false;
  }
};

/** Returns whether the browser took it. Without a state, the copy stands for the plain sample data */
const writeCopy = (steps: string[], state?: RootState): boolean => {
  try {
    localStorage.setItem(keyOf(book), JSON.stringify({
      month: currentMonth(), day: sampleDay, steps,
      ...(book === 'mine' ? taken.length && { moved: taken } : state && { apart: 1 }), ...state,
    }));
    return true;
  } catch {
    if (state) return false;
  }
  try {
    localStorage.removeItem(keyOf(book));
    return true;
  } catch {
    return false;
  }
};

// Whether the browser took the last save. It refuses when its storage is full or switched off
let saved = true;
const watchers = new Set<() => void>();
const setSaved = (next: boolean) => {
  if (next === saved) return;
  saved = next;
  watchers.forEach((notify) => notify());
};

export const saving = {
  works: () => saved,
  subscribe: (notify: () => void) => {
    watchers.add(notify);
    return () => { watchers.delete(notify); };
  },
};

// ---------- One change at a time ----------

/** Steps on screen that are not in the saved copy yet */
let unsaved: Step[] = [];

// Browsers may show a tab the last write of another one a moment late, lock or not. A tab that then
// writes leaves the other's step out, and the other sees that and applies it again.
const WATCHED_FOR_MS = 5000;
let watched: { step: Step; until: number }[] = [];

/** Ids of the steps in the shared data as last seen here, for when the copy that listed them is gone */
let known: string[] = [];

/** This tab's steps that another tab left out. A copy without a list can't tell, so nothing is applied twice */
const leftOut = (copy?: Copy) =>
  copy?.steps ? watched.filter(({ step }) => !copy.steps!.includes(step.id)).map(({ step }) => step) : [];

const NOTHING: Changes = { holdings: [], items: [], expenses: [] };
let lastChanges = NOTHING;

/** The state before a press that does several things, while it does them */
let pressedAt: RootState | null = null;
/** Whatever is changed in here is taken back by one undo */
export const asOneStep = (change: () => void) => {
  pressedAt = store.getState();
  lastChanges = NOTHING;
  try {
    change();
  } finally {
    pressedAt = null;
  }
};

/** The step that takes back the last one, and leaves what other tabs did alone */
export const undoLast = () => undo(lastChanges);

const contents = ({ portfolio, watchlist, expenses }: RootState) =>
  [portfolio.holdings, watchlist.items, expenses.expenses];

const steps: Middleware<object, RootState> = ({ getState }) => (next) => (action) => {
  if (show.match(action)) return next(action);
  const before = getState();
  const result = next(action);
  const after = getState();
  const list = contents(after);
  if (resetDemo.match(action)) sampleDay = toDayString(new Date());
  else if (contents(before).every((rows, i) => rows === list[i])) {
    if (!pressedAt) lastChanges = NOTHING;
    return result;
  }
  lastChanges = changesBetween(pressedAt ?? before, after);
  unsaved.push({ id: nanoid(), action: action as UnknownAction });
  save();
  return result;
};

moveOwnRows();
const first = readCopy();
if (first?.day) sampleDay = first.day;
if (first?.steps) known = first.steps;

export const store = configureStore({
  reducer,
  preloadedState: first?.state ?? (book === 'mine' ? emptyBook() : undefined),
  middleware: (standard) => standard().concat(steps),
});

/** The shared data as this tab last knew it, without its unsaved steps */
let shared = store.getState();

// Loading flags and errors are not saved, so each tab keeps its own
const present = (state: RootState) => {
  const { portfolio, watchlist, expenses } = store.getState();
  if (JSON.stringify(contents(state)) === JSON.stringify(contents({ portfolio, watchlist, expenses }))) return;
  store.dispatch(show({
    portfolio: { ...portfolio, holdings: state.portfolio.holdings },
    watchlist: { ...watchlist, items: state.watchlist.items },
    expenses: { ...expenses, expenses: state.expenses.expenses },
  }));
};

/** Reads the newest copy, applies this tab's steps to it, saves and shows the result */
const settle = () => {
  const free = moveOwnRows() || book !== 'example';
  const copy = readCopy();
  const now = performance.now();
  watched = watched.filter(({ until }) => until > now);
  const todo = [...leftOut(copy), ...unsaved];

  // A copy that is gone or unreadable is replaced by what this tab knows, steps included
  shared = copy?.state ?? shared;
  known = copy?.steps ?? known;
  if (todo.some(({ action }) => resetDemo.match(action))) sampleDay = toDayString(new Date());
  else if (copy?.day) sampleDay = copy.day;
  const result = todo.reduce(run, shared);

  if (todo.length) {
    const ids = [...known, ...todo.map(({ id }) => id)].slice(-STEPS_KEPT);
    const { action: latest } = todo[todo.length - 1];
    const isSample = resetDemo.match(latest) || clearMine.match(latest);
    if (free && writeCopy(ids, isSample ? undefined : result)) {
      shared = result;
      known = ids;
      unsaved = [];
      watched = [...watched.filter(({ step }) => !todo.includes(step)), ...todo.map((step) => ({ step, until: now + WATCHED_FOR_MS }))]
        .filter(({ step }) => ids.includes(step.id)); // one that fell off the list would look left out
      setSaved(true);
    } else {
      // Kept on screen, and applied to the newest copy by the next save that works
      unsaved = todo;
      watched = watched.filter(({ step }) => !todo.includes(step));
      setSaved(false);
    }
  }
  // A change made after midnight on the 1st belongs to the new month
  month = currentMonth();
  present(result);
};

const LONGEST_WAIT_MS = 1000;

/** Settles while no other tab does. Without locks, or if one is held too long, the watching has to do */
function save() {
  const locks = navigator.locks as LockManager | undefined;
  if (!locks) return settle();
  const wait = new AbortController();
  const timer = setTimeout(() => wait.abort(), LONGEST_WAIT_MS);
  locks
    .request(keyOf(book), { signal: wait.signal }, () => {
      clearTimeout(timer);
      settle();
    })
    .catch(() => {
      clearTimeout(timer);
      settle();
    });
}

/** Puts the open book back to how it began */
export const resetDemoData = () => {
  store.dispatch(book === 'mine' ? clearMine() : resetDemo());
};

// ---------- Which book is open ----------

/** What could not be saved in the book that is closed now */
const waiting = new Map<BookName, { shared: RootState; known: string[]; unsaved: Step[]; sampleDay: string }>();
const readers = new Set<() => void>();
let lastMine: { text: string | null; state?: RootState } = { text: null };
const ofMine = (): RootState | undefined => {
  if (book === 'mine') return store.getState();
  const kept = waiting.get('mine');
  if (kept) return kept.unsaved.reduce(run, kept.shared);
  // Asked on every change of the page around it, so it is only read again when it was written
  let text: string | null = null;
  try {
    text = localStorage.getItem(MINE_KEY);
  } catch {
    // Nothing is kept there then
  }
  if (text !== lastMine.text) {
    const open = book;
    book = 'mine';
    lastMine = { text, state: text === null ? undefined : readCopy()?.state };
    book = open;
  }
  return lastMine.state;
};

export const books = {
  open: () => book,
  subscribe: (notify: () => void) => {
    readers.add(notify);
    return () => { readers.delete(notify); };
  },
  /** The visitor's own rows, also while the example is open */
  mine: () => {
    const state = ofMine();
    return { holdings: state?.portfolio.holdings ?? [], items: state?.watchlist.items ?? [], expenses: state?.expenses.expenses ?? [] };
  },
  turnTo: (next: BookName) => {
    if (next === book) return;
    if (unsaved.length) settle();
    if (unsaved.length) waiting.set(book, { shared, known, unsaved, sampleDay });
    book = next;
    try {
      localStorage.setItem(OPEN_KEY, next);
    } catch {
      // It opens for this visit
    }
    month = currentMonth();
    watched = [];
    const kept = waiting.get(next);
    waiting.delete(next);
    const copy = readCopy();
    shared = copy?.state ?? kept?.shared ?? blank();
    known = copy?.steps ?? kept?.known ?? [];
    sampleDay = copy?.day ?? toDayString(new Date());
    unsaved = kept?.unsaved ?? [];
    lastChanges = NOTHING;
    present(unsaved.reduce(run, shared));
    if (pressedAt) pressedAt = store.getState(); // the other book is no part of the change
    if (unsaved.length) save();
    readers.forEach((notify) => notify());
  },
};

// Another tab has saved. Show that, and apply what is still waiting here or was written over there
window.addEventListener('storage', (event) => {
  if (event.key !== keyOf(book) && event.key !== null) {
    // There may be room again, or an older tab has put something into the example that belongs here
    if (unsaved.length || event.key === STORAGE_KEY) save();
    return;
  }
  const copy = readCopy();
  if (!copy) {
    // Cleared, or reset by a tab that still runs an older version. Unreadable text is left alone.
    if (event.newValue !== null || event.oldValue === null) return;
    shared = blank();
    sampleDay = toDayString(new Date());
    if (unsaved.length) save();
    else present(shared);
    return;
  }
  if (unsaved.length || leftOut(copy).length) save();
  else settle();
});

// A lock may not come before the page is gone
window.addEventListener('pagehide', () => {
  if (unsaved.length) settle();
});

// A fresh start for a tab that stayed open into a new month, and another try for what could not be saved
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (book === 'mine' || month === currentMonth()) {
    if (unsaved.length) save();
    return;
  }
  const copy = readCopy();
  month = currentMonth();
  sampleDay = copy?.day ?? toDayString(new Date());
  shared = copy?.state ?? sampleData();
  unsaved = [];
  watched = [];
  // Not while it still holds rows of the visitor that there was no room to move
  if (!copy && moveOwnRows()) {
    try {
      localStorage.removeItem(STORAGE_KEY); // the month before's
    } catch {
      // It is left out by its month anyway
    }
  }
  setSaved(true);
  present(shared);
});

export type AppDispatch = typeof store.dispatch;
