import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchStockQuote } from '../../utils/api';
import { StockQuote } from '../../types';
import { useStockData } from '../useStockData';

vi.mock('../../utils/api', () => ({
  fetchStockQuote: vi.fn(),
  searchStocks: vi.fn(),
}));

type Reply = { resolve: (quote: StockQuote) => void; reject: (error: Error) => void };

const makeQuote = (symbol: string, price: number) => ({ symbol, price }) as StockQuote;

describe('useStockData', () => {
  let replies: Record<string, Reply>;

  // Each request stays open until the test answers it
  beforeEach(() => {
    replies = {};
    vi.mocked(fetchStockQuote).mockImplementation(
      (symbol) =>
        new Promise((resolve, reject) => {
          replies[symbol] = { resolve, reject };
        })
    );
  });

  const renderQuote = (symbol: string | null) =>
    renderHook((props: { symbol: string | null }) => useStockData(props.symbol), {
      initialProps: { symbol },
    });

  it('returns the quote for the selected symbol', async () => {
    const { result } = renderQuote('AAPL');
    expect(result.current.isLoading).toBe(true);

    await act(async () => replies.AAPL.resolve(makeQuote('AAPL', 178.72)));
    expect(result.current.quote?.price).toBe(178.72);
    expect(result.current.isLoading).toBe(false);
  });

  it('ignores an earlier symbol that answers first', async () => {
    const { result, rerender } = renderQuote('AAPL');
    rerender({ symbol: null });
    rerender({ symbol: 'NVDA' });

    await act(async () => replies.AAPL.resolve(makeQuote('AAPL', 178.72)));
    expect(result.current.quote).toBeNull();
    expect(result.current.isLoading).toBe(true);

    await act(async () => replies.NVDA.resolve(makeQuote('NVDA', 495.22)));
    expect(result.current.quote?.symbol).toBe('NVDA');
    expect(result.current.isLoading).toBe(false);
  });

  it('ignores an earlier symbol that answers or fails last', async () => {
    const { result, rerender } = renderQuote('AAPL');
    rerender({ symbol: 'TSLA' });
    rerender({ symbol: 'NVDA' });
    await act(async () => replies.NVDA.resolve(makeQuote('NVDA', 495.22)));

    await act(async () => replies.AAPL.resolve(makeQuote('AAPL', 178.72)));
    await act(async () => replies.TSLA.reject(new Error('TSLA failed')));
    expect(result.current.quote?.symbol).toBe('NVDA');
    expect(result.current.error).toBeNull();
  });

  it('clears the old quote while the next symbol loads', async () => {
    const { result, rerender } = renderQuote('AAPL');
    await act(async () => replies.AAPL.resolve(makeQuote('AAPL', 178.72)));

    rerender({ symbol: 'NVDA' });
    expect(result.current.quote).toBeNull();
    expect(result.current.isLoading).toBe(true);
  });

  it('clears loading and error when the symbol is cleared', async () => {
    const { result, rerender } = renderQuote('AAPL');
    rerender({ symbol: null });
    expect(result.current.isLoading).toBe(false);

    rerender({ symbol: 'NVDA' });
    await act(async () => replies.NVDA.reject(new Error('NVDA failed')));
    expect(result.current.error).toBe('NVDA failed');

    rerender({ symbol: null });
    expect(result.current.error).toBeNull();
  });
});
