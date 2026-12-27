// Redux store with localStorage persistence
import { configureStore, combineReducers, createAction } from '@reduxjs/toolkit';
import portfolioReducer from './portfolioSlice';
import watchlistReducer from './watchlistSlice';
import expensesReducer from './expensesSlice';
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

// Load state from localStorage. A save from an earlier month has no expenses in this one, so it is
// left out and the visitor starts with fresh sample data
const loadState = (): RootState | undefined => {
  try {
    const serializedState = localStorage.getItem(STORAGE_KEY);
    if (serializedState === null) {
      return undefined;
    }
    const { month: savedMonth, ...saved } = JSON.parse(serializedState) as RootState & { month?: string };
    return savedMonth === currentMonth() ? saved : undefined;
  } catch {
    return undefined;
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

// Save state to localStorage
const saveState = (state: RootState) => {
  // A change made after midnight on the 1st belongs to the new month, or a reload would drop it
  month = currentMonth();
  try {
    const serializedState = JSON.stringify({
      month,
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
    setSaved(true);
  } catch {
    setSaved(false); // the page says so, and keeps the change until it closes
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
  store.dispatch(resetDemo());
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The in-memory reset still works when browser storage is disabled.
  }
  setSaved(true); // the sample data needs no saving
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

// Take over what another tab saved, or this tab's next save would undo it.
// Loading flags and errors are not saved, so each tab keeps its own.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  const saved = loadState();
  if (!saved) {
    // Reset removes the saved state. Ignore stale removal events after a newer save.
    if (event.newValue === null && event.oldValue !== null) {
      month = currentMonth();
      receive(rootReducer(undefined, resetDemo()));
    }
    return;
  }
  month = currentMonth();

  const { portfolio, watchlist, expenses } = store.getState();
  receive({
    portfolio: { ...portfolio, holdings: saved.portfolio.holdings },
    watchlist: { ...watchlist, items: saved.watchlist.items },
    expenses: { ...expenses, expenses: saved.expenses.expenses },
  });
});

// The same fresh start for a tab that stayed open into a new month
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && month !== currentMonth()) resetDemoData();
});

export type AppDispatch = typeof store.dispatch;
