import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '../App';
import { quoteOf, SAMPLE_STOCKS } from '../data/sampleData';
import { books, resetDemoData, store } from '../store/store';
import { addToWatchlist } from '../store/watchlistSlice';

describe('App navigation', () => {
  const scrollTo = vi.fn();

  beforeEach(() => {
    scrollTo.mockClear();
    vi.stubGlobal('scrollTo', scrollTo);
    window.history.replaceState(null, '', '/#holdings');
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
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  const move = async (direction: -1 | 1) => {
    await act(async () => {
      const popped = new Promise<void>(resolve => window.addEventListener('popstate', () => resolve(), { once: true }));
      window.history.go(direction);
      await popped;
    });
  };

  it('leaves the scroll position alone on Back', async () => {
    render(<App />);
    fireEvent.click(screen.getAllByText('View all →')[1]);
    scrollTo.mockClear();

    await move(-1);
    expect(screen.getByRole('heading', { level: 1, name: /As high as your stocks climb/ })).toBeInTheDocument();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('returns to Holdings on Back and Forward after closing it on the dashboard', async () => {
    let paint: FrameRequestCallback;
    vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => { paint = draw; return 1; });
    window.history.replaceState(null, '', '/');
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Holdings' }));
    vi.stubGlobal('scrollY', 766);
    paint!(16);
    vi.stubGlobal('scrollY', 0); // the shorter dashboard clamps the scroll position
    fireEvent.click(screen.getByRole('link', { name: 'Back to the towers' }));
    for (const direction of [-1, 1] as const) {
      scrollTo.mockClear();
      await move(direction);
      paint!(32);
      expect(window.location.hash).toBe('#holdings');
      expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 766, behavior: 'instant' });
      vi.stubGlobal('scrollY', 766);
      fireEvent.scroll(window);
      if (direction === -1) {
        await move(-1);
        vi.stubGlobal('scrollY', 0);
      }
    }
  });

  it('restores a position below the end of the shorter page on Back to Holdings', async () => {
    let paint: FrameRequestCallback;
    vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => { paint = draw; return 1; });
    render(<App />);
    paint!(16);
    vi.stubGlobal('scrollY', 2791);
    fireEvent.scroll(window);
    vi.stubGlobal('scrollY', 0); // a shorter page can clamp this before cleanup
    fireEvent.click(screen.getAllByText('View all →')[1]);
    vi.stubGlobal('scrollY', 2047);
    scrollTo.mockClear();

    await move(-1);
    paint!(32);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 2791, behavior: 'instant' });
  });
});

describe('changes to the demo data', () => {
  const at = (path: string) => {
    window.history.replaceState(null, '', path);
    render(<App />);
  };
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const held = () => store.getState().portfolio.holdings.map((h) => h.symbol);

  beforeEach(() => {
    for (const book of ['mine', 'example'] as const) {
      books.turnTo(book);
      resetDemoData();
    }
  });

  it('can undo a removal', () => {
    at('/#holdings');
    click('Remove AAPL');
    expect(held()).not.toContain('AAPL');
    expect(screen.getByRole('status')).toHaveTextContent('Removed AAPL from your holdings.');
    click('Undo');
    expect(held()).toEqual(['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'NVDA']);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('puts the sample data back and saves nothing', () => {
    at('/#holdings');
    click('Remove AAPL');
    click('Remove MSFT');
    click('Reset demo data');
    expect(held()).toHaveLength(5);
    // Only which steps were taken, so the next visit gets sample data that ends on its own day
    expect(Object.keys(JSON.parse(localStorage.getItem('fintrack-demo')!))).toEqual(['month', 'day', 'steps']);
  });

  it('asks for the shares before a watched stock joins the portfolio, and keeps watching it', () => {
    at('/watchlist');
    click('Add AMD to portfolio');
    expect(held()).not.toContain('AMD');
    click('Add to Portfolio');
    // On the visitor's own page. The example is as it was
    expect(held()).toEqual(['AMD']);
    expect(books.open()).toBe('mine');
    expect(screen.getByRole('status')).toHaveTextContent('Added 1 share of AMD to your holdings.');
    expect(store.getState().watchlist.items.map((i) => i.symbol)).toContain('AMD');
    click('Undo');
    expect(books.open()).toBe('example');
    expect(held()).toEqual(['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'NVDA']);
  });

  it('takes back everything one press did when a watched stock is bought from the example', () => {
    at('/watchlist');
    click('Add AMD to portfolio');
    click('Add to Portfolio');
    expect(books.mine()).toMatchObject({ holdings: [{ symbol: 'AMD' }], items: [{ symbol: 'AMD' }] });
    click('Undo');
    expect(books.mine()).toEqual({ holdings: [], items: [], expenses: [] });
    // Also in what a reload would find
    const saved = JSON.parse(localStorage.getItem('fintrack-mine')!);
    expect([saved.portfolio.holdings, saved.watchlist.items]).toEqual([[], []]);
    expect(screen.queryByRole('button', { name: 'See yours' })).toBeNull();
  });

  it('leaves a stock watched that was watched before it was bought', () => {
    books.turnTo('mine');
    store.dispatch(addToWatchlist(quoteOf(SAMPLE_STOCKS.find((s) => s.symbol === 'AMD')!)));
    at('/watchlist');
    click('Add AMD to portfolio');
    click('Add to Portfolio');
    click('Undo');
    expect(books.mine()).toMatchObject({ holdings: [], items: [{ symbol: 'AMD' }] });
  });

  it('moves the focus to the next row after a removal, and back to the page after an undo', () => {
    at('/#holdings');
    screen.getByRole('button', { name: 'Remove AAPL' }).focus();
    click('Remove AAPL');
    expect(screen.getByRole('button', { name: 'Remove GOOGL' })).toHaveFocus();
    click('Remove NVDA');
    expect(screen.getByRole('button', { name: 'Remove TSLA' })).toHaveFocus();
    click('Undo');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('moves every part of the page to the new day at midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 28, 23, 59, 58));
    try {
      resetDemoData();
      at('/#holdings');
      const range = screen.getByRole('slider', { name: 'Day of the month' });
      expect(range).toHaveAttribute('max', '27');
      act(() => { vi.advanceTimersByTime(3000); });
      expect(range).toHaveAttribute('max', '28');
      expect(screen.getByRole('slider', { name: 'Day in the portfolio chart' })).toHaveAttribute('aria-valuetext', expect.stringContaining('Dec 29, 2026'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows a page for an unknown address', () => {
    at('/nothing-here');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  });
});
