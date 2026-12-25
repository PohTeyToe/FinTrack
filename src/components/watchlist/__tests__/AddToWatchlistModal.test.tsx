import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Provider } from 'react-redux';
import { resetDemoData, store } from '../../../store/store';
import AddToWatchlistModal from '../AddToWatchlistModal';

describe('AddToWatchlistModal', () => {
  beforeEach(() => {
    resetDemoData();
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
    expect(store.getState().watchlist.items.map((i) => i.symbol)).toEqual(['AMD', 'META', 'AMZN', 'NFLX', 'JPM']);
    expect(store.getState().watchlist.items[4].currentPrice).toBe(198.47);
  });

  it('does not offer a stock that is already on the list', () => {
    expect(screen.getByRole('button', { name: /AMD.*In watchlist/ })).toBeDisabled();
  });
});
