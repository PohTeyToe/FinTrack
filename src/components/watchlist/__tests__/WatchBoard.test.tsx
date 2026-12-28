import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../../App';
import { priceHistory } from '../../../data/sampleData';
import { resetDemoData, store } from '../../../store/store';
import { addToWatchlist } from '../../../store/watchlistSlice';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 27, 10));
  vi.stubGlobal('scrollTo', vi.fn());
  resetDemoData();
  window.history.replaceState(null, '', '/watchlist');
  render(<App />);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const rows = () => within(screen.getByRole('list', { name: /Best move/ })).getAllByRole('listitem');
const symbols = () => rows().map((row) => row.querySelector('p')!.textContent);

it("orders the list by the day's move and keeps every figure", () => {
  expect(symbols()).toEqual(['NFLX', 'AMD', 'AMZN', 'META']);
  expect(rows()[0]).toHaveTextContent('+2.40%');
  expect(rows()[0]).toHaveTextContent('$478.92');
  expect(rows()[3]).toHaveTextContent('-1.59%');
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('NFLX leads your watchlist, up 2.40%.');
  // The clock stands on a Sunday
  expect(screen.getByText(/On the latest trading day, Dec 25/)).toBeVisible();
  expect(document.querySelector('main')).not.toHaveTextContent(/today/i);
  expect(screen.getByText('3 up, 1 down')).toBeVisible();
  expect(screen.getByText('4 stocks')).toBeVisible();
  expect(screen.getByText('Avg. Day Change').nextElementSibling).toHaveTextContent('+1.10%');
});

it('orders it again from an earlier close', () => {
  fireEvent.change(screen.getByRole('slider', { name: 'Compare since' }), { target: { value: '0' } });
  const since = (symbol: string) => {
    const prices = priceHistory(symbol).slice(-23); // weekdays from Nov 25 to Dec 25
    return prices[22] / prices[0] - 1;
  };
  expect(symbols()).toEqual(['AMD', 'META', 'AMZN', 'NFLX'].sort((a, b) => since(b) - since(a)));
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('since Nov 25.');
});

it('offers to start a list when there is none', () => {
  for (const symbol of ['AMD', 'META', 'AMZN', 'NFLX']) {
    fireEvent.click(screen.getByRole('button', { name: `Remove ${symbol} from watchlist` }));
  }
  expect(store.getState().watchlist.items).toEqual([]);
  expect(screen.getByText('Your watchlist is empty')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Add stocks you want to track/ }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('grows gains and losses in opposite directions from one middle line', () => {
  const side = (symbol: string) => rows().find((row) => row.textContent!.startsWith(symbol))!.querySelector('[data-side]')?.getAttribute('data-side');
  expect([side('NFLX'), side('META')]).toEqual(['up', 'down']);
});

it('lists a stock without a price history last, without inventing a figure', () => {
  act(() => {
    store.dispatch(addToWatchlist({ symbol: 'ZZZ', name: 'No history', currentPrice: 10, dailyChange: 1, dailyChangePercent: 11 }));
  });
  fireEvent.change(screen.getByRole('slider', { name: 'Compare since' }), { target: { value: '3' } });
  expect(document.body.innerHTML).not.toContain('NaN');
  expect(symbols()[4]).toBe('ZZZ');
  expect(rows()[4]).toHaveTextContent('No history for this day');
});

it("says today when the day's prices are today's, here and on the dashboard", () => {
  vi.setSystemTime(new Date(2026, 11, 28, 10));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('up 2.40% today.');
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  fireEvent.click(screen.getByRole('link', { name: '5 holdings' }));
  expect(screen.getByText('Advanced Micro Devices').closest('li')).toHaveTextContent('+2.25% today');
  vi.setSystemTime(new Date(2026, 11, 26, 10));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(screen.getByText('Advanced Micro Devices').closest('li')).not.toHaveTextContent('today');
  expect(screen.getByText('Moves on the latest trading day, Dec 25.')).toBeVisible();
});
