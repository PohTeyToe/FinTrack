import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import expensesReducer from '../../../store/expensesSlice';
import portfolioReducer from '../../../store/portfolioSlice';
import watchlistReducer from '../../../store/watchlistSlice';
import AddToWatchlistModal from '../AddToWatchlistModal';

describe('AddToWatchlistModal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows a message when the quote cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = configureStore({
      reducer: {
        expenses: expensesReducer,
        portfolio: portfolioReducer,
        watchlist: watchlistReducer,
      },
    });
    render(
      <Provider store={store}>
        <AddToWatchlistModal isOpen onClose={vi.fn()} />
      </Provider>
    );

    fireEvent.change(screen.getByPlaceholderText('Search by symbol or name...'), {
      target: { value: 'JPM' },
    });
    fireEvent.click(await screen.findByText('JPM'));

    expect(await screen.findByText(/Market data unavailable for JPM/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to Watchlist' })).toBeDisabled();
  });
});
