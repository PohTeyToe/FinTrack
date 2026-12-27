import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../../App';
import { removeHolding } from '../portfolioSlice';
import { resetDemoData, saving, store, STORAGE_KEY } from '../store';

afterEach(() => {
  vi.restoreAllMocks();
  act(resetDemoData);
});

const full = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
const held = () => store.getState().portfolio.holdings.map((h) => h.symbol);

it('says so when the browser refuses to save, until a save works again', () => {
  vi.stubGlobal('scrollTo', vi.fn());
  window.history.replaceState(null, '', '/');
  resetDemoData();
  render(<App />);
  const blocked = full();

  fireEvent.click(screen.getByRole('button', { name: 'Remove AAPL' }));
  expect(saving.works()).toBe(false);
  expect(screen.getByText(/not saving your changes/)).toBeVisible();
  expect(screen.getByText(/Removed AAPL/)).toHaveTextContent('could not save it');

  blocked.mockRestore();
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.queryByText(/not saving your changes/)).toBeNull();
  act(resetDemoData);
});

it('keeps an unsaved change when another tab saves, until the visitor chooses', () => {
  window.history.replaceState(null, '', '/');
  resetDemoData();
  store.dispatch(removeHolding('2')); // the other tab's change, as it will arrive
  const theirs = localStorage.getItem(STORAGE_KEY)!;
  resetDemoData();
  render(<App />);
  const blocked = full();
  fireEvent.click(screen.getByRole('button', { name: 'Remove AAPL' }));
  blocked.mockRestore();
  localStorage.setItem(STORAGE_KEY, theirs);
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: theirs })); });

  expect(held()).toEqual(['GOOGL', 'MSFT', 'TSLA', 'NVDA']);
  expect(screen.getByText(/Another tab has saved/)).toBeVisible();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(theirs);
  fireEvent.click(screen.getByRole('button', { name: "Use the other tab's" }));
  expect(held()).toEqual(['AAPL', 'MSFT', 'TSLA', 'NVDA']);
  expect(screen.queryByText(/Another tab has saved/)).toBeNull();
});

it('keeps the warning after a reset that could neither write nor remove', () => {
  full();
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new DOMException('off', 'SecurityError'); });
  resetDemoData();
  expect(saving.works()).toBe(false);
});
