// Redux store with localStorage persistence
import { configureStore, combineReducers, createAction } from '@reduxjs/toolkit';
import portfolioReducer from './portfolioSlice';
import watchlistReducer from './watchlistSlice';
import expensesReducer from './expensesSlice';

const rootReducer = combineReducers({
  portfolio: portfolioReducer,
  watchlist: watchlistReducer,
  expenses: expensesReducer,
});

// Infer root state type from root reducer
export type RootState = ReturnType<typeof rootReducer>;

// Not the older 'fintrack-state', which holds random figures that no longer match the sample prices
export const STORAGE_KEY = 'fintrack-demo';

// Load state from localStorage
const loadState = (): RootState | undefined => {
  try {
    const serializedState = localStorage.getItem(STORAGE_KEY);
    if (serializedState === null) {
      return undefined;
    }
    return JSON.parse(serializedState) as RootState;
  } catch {
    return undefined;
  }
};

// Save state to localStorage
const saveState = (state: RootState) => {
  try {
    const serializedState = JSON.stringify({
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
  } catch {
    // Ignore write errors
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
  store.dispatch(resetDemo());
  localStorage.removeItem(STORAGE_KEY);
};

// Save every change straight away, except one that another tab has just saved
let received: RootState | undefined;
store.subscribe(() => {
  const state = store.getState();
  if (state !== received) saveState(state);
});

// Take over what another tab saved, or this tab's next save would undo it.
// Loading flags and errors are not saved, so each tab keeps its own.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  const saved = loadState();
  if (!saved) return;

  const { portfolio, watchlist, expenses } = store.getState();
  received = {
    portfolio: { ...portfolio, holdings: saved.portfolio.holdings },
    watchlist: { ...watchlist, items: saved.watchlist.items },
    expenses: { ...expenses, expenses: saved.expenses.expenses },
  };
  store.dispatch(replaceState(received));
});

export type AppDispatch = typeof store.dispatch;
