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

// Load state from localStorage
const loadState = (): RootState | undefined => {
  try {
    const serializedState = localStorage.getItem('fintrack-state');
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
        historicalData: state.portfolio.historicalData,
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
    localStorage.setItem('fintrack-state', serializedState);
  } catch {
    // Ignore write errors
  }
};

// Replaces everything in one step, so a half-updated state is never saved or shown
const replaceState = createAction<RootState>('store/replaceState');

const reducer: typeof rootReducer = (state, action) =>
  replaceState.match(action) ? action.payload : rootReducer(state, action);

export const store = configureStore({
  reducer,
  preloadedState: loadState(),
});

// Save every change straight away, except one that another tab has just saved
let received: RootState | undefined;
store.subscribe(() => {
  const state = store.getState();
  if (state !== received) saveState(state);
});

// Take over what another tab saved, or this tab's next save would undo it.
// Loading flags and errors are not saved, so each tab keeps its own.
window.addEventListener('storage', (event) => {
  if (event.key !== 'fintrack-state') return;
  const saved = loadState();
  if (!saved) return;

  const { portfolio, watchlist, expenses } = store.getState();
  received = {
    portfolio: {
      ...portfolio,
      holdings: saved.portfolio.holdings,
      historicalData: saved.portfolio.historicalData,
    },
    watchlist: { ...watchlist, items: saved.watchlist.items },
    expenses: { ...expenses, expenses: saved.expenses.expenses },
  };
  store.dispatch(replaceState(received));
});

export type AppDispatch = typeof store.dispatch;
