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
  window.history.replaceState(null, '', '/#holdings');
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

it('adds an unsaved change to what another tab saves, without a question', () => {
  window.history.replaceState(null, '', '/#holdings');
  resetDemoData();
  store.dispatch(removeHolding('2')); // the other tab's change, as it will arrive
  const theirs = localStorage.getItem(STORAGE_KEY)!;
  resetDemoData();
  render(<App />);
  const blocked = full();
  fireEvent.click(screen.getByRole('button', { name: 'Remove AAPL' }));
  expect(screen.getByText(/not saving your changes/)).toBeVisible();
  blocked.mockRestore();
  localStorage.setItem(STORAGE_KEY, theirs);
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: theirs })); });

  expect(held()).not.toContain('AAPL');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).steps.length).toBeGreaterThan(0);
  expect(screen.queryByText(/not saving your changes/)).toBeNull();
  expect(screen.queryByText(/other tab/i)).toBeNull();
});

it('keeps the warning after a reset that could neither write nor remove', () => {
  full();
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new DOMException('off', 'SecurityError'); });
  resetDemoData();
  expect(saving.works()).toBe(false);
});
