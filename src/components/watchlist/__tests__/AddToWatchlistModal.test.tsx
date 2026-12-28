import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Provider } from 'react-redux';
import { books, resetDemoData, store } from '../../../store/store';
import { addToWatchlist } from '../../../store/watchlistSlice';
import { quoteOf, SAMPLE_STOCKS } from '../../../data/sampleData';
import AddToWatchlistModal from '../AddToWatchlistModal';

describe('AddToWatchlistModal', () => {
  beforeEach(() => {
    books.turnTo('mine');
    resetDemoData();
    store.dispatch(addToWatchlist(quoteOf(SAMPLE_STOCKS.find((s) => s.symbol === 'AMD')!)));
    render(
      <Provider store={store}>
        <AddToWatchlistModal isOpen onClose={vi.fn()} />
      </Provider>
    );
  });

  it('adds a stock from the list at its sample price', () => {
    fireEvent.change(screen.getByLabelText('Search Stock'), { target: { value: 'jpm' } });
    fireEvent.click(screen.getByText('JPM'));
    fireEvent.click(screen.getByRole('button', { name: 'Add to Watchlist' }));
    expect(store.getState().watchlist.items.map((i) => i.symbol)).toEqual(['AMD', 'JPM']);
    expect(store.getState().watchlist.items[1].currentPrice).toBe(198.47);
  });

  it('does not offer a stock that is already on the list', () => {
    expect(screen.getByRole('button', { name: /AMD.*In watchlist/ })).toBeDisabled();
  });
});
