import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '../App';
import { resetDemoData, store } from '../store/store';

describe('App navigation', () => {
  const scrollTo = vi.fn();

  beforeEach(() => {
    scrollTo.mockClear();
    vi.stubGlobal('scrollTo', scrollTo);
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

describe('changes to the demo data', () => {
  const at = (path: string) => {
    window.history.replaceState(null, '', path);
    render(<App />);
  };
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const held = () => store.getState().portfolio.holdings.map((h) => h.symbol);

  beforeEach(resetDemoData);

  it('can undo a removal', () => {
    at('/');
    click('Remove AAPL');
    expect(held()).not.toContain('AAPL');
    expect(screen.getByRole('status')).toHaveTextContent('Removed AAPL from your holdings.');
    click('Undo');
    expect(held()).toEqual(['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'NVDA']);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('puts the sample data back and saves nothing', () => {
    at('/');
    click('Remove AAPL');
    click('Remove MSFT');
    click('Reset demo data');
    expect(held()).toHaveLength(5);
    expect(localStorage.getItem('fintrack-demo')).toBeNull();
  });

  it('asks for the shares before a watched stock joins the portfolio, and keeps watching it', () => {
    at('/watchlist');
    click('Add AMD to portfolio');
    expect(held()).not.toContain('AMD');
    click('Add to Portfolio');
    expect(held()).toContain('AMD');
    expect(screen.getByRole('status')).toHaveTextContent('Added 1 share of AMD to your holdings.');
    expect(store.getState().watchlist.items.map((i) => i.symbol)).toContain('AMD');
  });

  it('shows a page for an unknown address', () => {
    at('/nothing-here');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  });
});
