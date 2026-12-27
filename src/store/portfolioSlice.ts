// Portfolio state management with Redux Toolkit
import { createSlice, nanoid, PayloadAction } from '@reduxjs/toolkit';
import { Holding } from '../types';
import { positionCents, sampleHoldings } from '../data/sampleData';

interface PortfolioState {
  holdings: Holding[];
  isLoading: boolean;
  error: string | null;
}

const initialState: PortfolioState = {
  holdings: sampleHoldings(),
  isLoading: false,
  error: null,
};

const portfolioSlice = createSlice({
  name: 'portfolio',
  initialState,
  reducers: {
    // More of a stock already held joins its row, at the average cost of both
    // The id comes with the action, so the same step gives the same row in every tab
    addHolding: {
      prepare: (holding: Omit<Holding, 'id'>) => ({ payload: { ...holding, id: nanoid() } }),
      reducer: (state, action: PayloadAction<Holding>) => {
        const held = state.holdings.find(h => h.symbol === action.payload.symbol);
        if (held) {
          const shares = Number((held.shares + action.payload.shares).toFixed(3)); // the form allows thousandths
          const previousCost = positionCents(held.shares, held.avgCost);
          const purchaseCost = positionCents(action.payload.shares, action.payload.avgCost);
          held.avgCost = (previousCost + purchaseCost) / 100 / shares;
          held.shares = shares;
          return;
        }
        state.holdings.push(action.payload);
      },
    },
    updateHolding: (state, action: PayloadAction<Holding>) => {
      const index = state.holdings.findIndex(h => h.id === action.payload.id);
      if (index !== -1) {
        state.holdings[index] = action.payload;
      }
    },
    removeHolding: (state, action: PayloadAction<string>) => {
      state.holdings = state.holdings.filter(h => h.id !== action.payload);
    },
    updatePrices: (state, action: PayloadAction<{ symbol: string; price: number; change: number; changePercent: number }[]>) => {
      action.payload.forEach(update => {
        const holding = state.holdings.find(h => h.symbol === update.symbol);
        if (holding) {
          holding.currentPrice = update.price;
          holding.dailyChange = update.change;
          holding.dailyChangePercent = update.changePercent;
        }
      });
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    setHoldings: (state, action: PayloadAction<Holding[]>) => {
      state.holdings = action.payload;
    },
  },
});

export const {
  addHolding,
  updateHolding,
  removeHolding,
  updatePrices,
  setLoading,
  setError,
  setHoldings,
} = portfolioSlice.actions;

export default portfolioSlice.reducer;

