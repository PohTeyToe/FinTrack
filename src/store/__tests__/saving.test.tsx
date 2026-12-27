import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../../App';
import { resetDemoData, saving } from '../store';

afterEach(() => vi.restoreAllMocks());

it('says so when the browser refuses to save, until a save works again', () => {
  vi.stubGlobal('scrollTo', vi.fn());
  window.history.replaceState(null, '', '/');
  resetDemoData();
  render(<App />);
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });

  fireEvent.click(screen.getByRole('button', { name: 'Remove AAPL' }));
  expect(saving.works()).toBe(false);
  expect(screen.getByText(/not saving your changes/)).toBeVisible();
  expect(screen.getByText(/Removed AAPL/)).toHaveTextContent('could not save it');

  full.mockRestore();
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.queryByText(/not saving your changes/)).toBeNull();
  act(resetDemoData);
});
