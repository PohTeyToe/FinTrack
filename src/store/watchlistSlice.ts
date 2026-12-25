// Watchlist state management
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { WatchlistItem } from '../types';
import { sampleWatchlist } from '../data/sampleData';

interface WatchlistState {
  items: WatchlistItem[];
  isLoading: boolean;
  error: string | null;
}

const initialState: WatchlistState = {
  items: sampleWatchlist(),
  isLoading: false,
  error: null,
};

const watchlistSlice = createSlice({
  name: 'watchlist',
  initialState,
  reducers: {
    addToWatchlist: (state, action: PayloadAction<Omit<WatchlistItem, 'id'>>) => {
      const exists = state.items.some(item => item.symbol === action.payload.symbol);
      if (!exists) {
        state.items.push({
          ...action.payload,
          id: Date.now().toString(),
        });
      }
    },
    removeFromWatchlist: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter(item => item.id !== action.payload);
    },
    updateWatchlistPrices: (state, action: PayloadAction<{ symbol: string; price: number; change: number; changePercent: number }[]>) => {
      action.payload.forEach(update => {
        const item = state.items.find(i => i.symbol === update.symbol);
        if (item) {
          item.currentPrice = update.price;
          item.dailyChange = update.change;
          item.dailyChangePercent = update.changePercent;
        }
      });
    },
    setWatchlistLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setWatchlistError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    setWatchlist: (state, action: PayloadAction<WatchlistItem[]>) => {
      state.items = action.payload;
    },
  },
});

export const {
  addToWatchlist,
  removeFromWatchlist,
  updateWatchlistPrices,
  setWatchlistLoading,
  setWatchlistError,
  setWatchlist,
} = watchlistSlice.actions;

export default watchlistSlice.reducer;

