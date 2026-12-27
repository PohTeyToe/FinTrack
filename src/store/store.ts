// Redux store with localStorage persistence
import { configureStore, combineReducers, createAction } from '@reduxjs/toolkit';
import portfolioReducer from './portfolioSlice';
import watchlistReducer from './watchlistSlice';
import expensesReducer from './expensesSlice';
import { CATEGORY_CONFIG, Holding, WatchlistItem } from '../types';
import { toDayString } from '../utils/formatters';

const rootReducer = combineReducers({
  portfolio: portfolioReducer,
  watchlist: watchlistReducer,
  expenses: expensesReducer,
});

// Infer root state type from root reducer
export type RootState = ReturnType<typeof rootReducer>;

// Not the older 'fintrack-state', which holds random figures that no longer match the sample prices
export const STORAGE_KEY = 'fintrack-demo';

const currentMonth = () => toDayString(new Date()).slice(0, 7);

// Month the data on screen belongs to
let month = currentMonth();
// Day its sample expenses run to
let sampleDay = toDayString(new Date());

/** The day the sample expenses on screen run to, to tell them from the visitor's own changes */
export const sampledUntil = () => sampleDay;

type Saved = RootState & { month?: string; day?: string };

const isText = (value: unknown) => typeof value === 'string';
const areNumbers = (...values: unknown[]) => values.every(Number.isFinite);
const isDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isQuote = (q: Holding | WatchlistItem) =>
  isText(q.id) && isText(q.symbol) && isText(q.name) && areNumbers(q.currentPrice, q.dailyChange, q.dailyChangePercent);

/** Storage can hold anything: an older version's data, or something edited by hand */
const isWhole = ({ portfolio, watchlist, expenses }: RootState) =>
  portfolio.holdings.every((h) => isQuote(h) && areNumbers(h.shares, h.avgCost)) &&
  watchlist.items.every(isQuote) &&
  expenses.expenses.every((e) =>
    isText(e.id) && areNumbers(e.amount) && Object.keys(CATEGORY_CONFIG).includes(e.category) && isText(e.description) && isDay(e.date));

// Load state from localStorage. A save from an earlier month has no expenses in this one, so it is
// left out and the visitor starts with fresh sample data
const loadState = (): RootState | undefined => {
  try {
    const serializedState = localStorage.getItem(STORAGE_KEY);
    if (serializedState === null) {
      return undefined;
    }
    const { month: savedMonth, day, ...saved } = JSON.parse(serializedState) as Saved;
    if (savedMonth !== currentMonth() || !isWhole(saved)) return undefined;
    if (isDay(day)) sampleDay = day!;
    return saved;
  } catch {
    return undefined;
  }
};

// Whether this tab's changes are saved. 'failed' is a browser whose storage is full or switched off;
// 'conflict' is another tab that saved in the meantime, so saving now would undo its change
type SaveStatus = 'saved' | 'failed' | 'conflict';
let status: SaveStatus = 'saved';
const watchers = new Set<() => void>();
const setStatus = (next: SaveStatus) => {
  if (next === status) return;
  status = next;
  watchers.forEach((notify) => notify());
};

export const saving = {
  status: () => status,
  works: () => status === 'saved',
  subscribe: (notify: () => void) => {
    watchers.add(notify);
    return () => { watchers.delete(notify); };
  },
  /** Settles a conflict: write this tab's data over the other's, or take the other's */
  settle: (keep: 'mine' | 'theirs') => {
    const theirs = keep === 'theirs' ? loadState() : undefined;
    if (theirs) {
      takeOver(theirs);
      setStatus('saved');
    } else {
      status = 'failed';
      saveState(store.getState());
    }
  },
};

// Save state to localStorage
const saveState = (state: RootState) => {
  if (status === 'conflict') return;
  // A change made after midnight on the 1st belongs to the new month, or a reload would drop it
  month = currentMonth();
  try {
    const serializedState = JSON.stringify({
      month,
      day: sampleDay,
      portfolio: {
        holdings: state.portfolio.holdings,
        isLoading: false,
        error: null,
      },
      watchlist: {
        items: state.watchlist.items,
        isLoading: false,
        error: null,
      },
      expenses: {
        expenses: state.expenses.expenses,
        isLoading: false,
        error: null,
      },
    });
    localStorage.setItem(STORAGE_KEY, serializedState);
    setStatus('saved');
  } catch {
    setStatus('failed'); // the page says so, and keeps the change until it closes
  }
};

// Replaces everything in one step, so a half-updated state is never saved or shown
export const replaceState = createAction<RootState>('store/replaceState');

// Puts the sample data back
export const resetDemo = createAction('store/resetDemo');

const reducer: typeof rootReducer = (state, action) => {
  if (replaceState.match(action)) return action.payload;
  return rootReducer(resetDemo.match(action) ? undefined : state, action);
};

export const store = configureStore({
  reducer,
  preloadedState: loadState(),
});

// Nothing stays saved after a reset, so the next visit gets sample data that ends on its own day
export const resetDemoData = () => {
  month = currentMonth();
  sampleDay = toDayString(new Date());
  store.dispatch(resetDemo());
  try {
    localStorage.removeItem(STORAGE_KEY);
    setStatus('saved'); // the sample data needs no saving
  } catch {
    // The reset still works on screen, but what was saved before may come back with a reload
  }
};

// Save every change straight away, except while taking over what another tab has just saved.
// Undo can bring that same state back later, and then it does have to be saved.
let receiving = false;
store.subscribe(() => {
  if (!receiving) saveState(store.getState());
});

const receive = (state: RootState) => {
  receiving = true;
  store.dispatch(replaceState(state));
  receiving = false;
};

// Loading flags and errors are not saved, so each tab keeps its own
const takeOver = (saved: RootState) => {
  month = currentMonth();
  const { portfolio, watchlist, expenses } = store.getState();
  receive({
    portfolio: { ...portfolio, holdings: saved.portfolio.holdings },
    watchlist: { ...watchlist, items: saved.watchlist.items },
    expenses: { ...expenses, expenses: saved.expenses.expenses },
  });
};

// Take over what another tab saved, or this tab's next save would undo it. Changes of its own that
// could not be saved are not thrown away for it: the visitor chooses.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  if (status !== 'saved') {
    if (event.newValue !== null) setStatus('conflict');
    return;
  }
  const saved = loadState();
  if (saved) return takeOver(saved);
  // Reset removes the saved state. Ignore stale removal events after a newer save.
  if (event.newValue === null && event.oldValue !== null) {
    month = currentMonth();
    sampleDay = toDayString(new Date());
    receive(rootReducer(undefined, resetDemo()));
  }
});

// The same fresh start for a tab that stayed open into a new month
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && month !== currentMonth()) resetDemoData();
});

export type AppDispatch = typeof store.dispatch;
