import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '../App';

describe('App navigation', () => {
  const scrollTo = vi.fn();

  beforeEach(() => {
    scrollTo.mockClear();
    vi.stubGlobal('scrollTo', scrollTo);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['Watchlist', '/watchlist', 0],
    ['Spending Tracker', '/spending', 1],
  ])('opens %s from "View all" at the top, without a reload', (heading, path, index) => {
    render(<App />);
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByText('View all →')[index]);
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('leaves the scroll position alone on Back', async () => {
    render(<App />);
    fireEvent.click(screen.getAllByText('View all →')[1]);
    scrollTo.mockClear();

    act(() => window.history.back());
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
