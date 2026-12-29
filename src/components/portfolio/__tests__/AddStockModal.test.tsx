import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Provider } from 'react-redux';
import { resetDemoData, store } from '../../../store/store';
import AddStockModal from '../AddStockModal';

const open = (symbol?: string) => {
  const onClose = vi.fn();
  render(
    <Provider store={store}>
      <AddStockModal isOpen onClose={onClose} symbol={symbol} />
    </Provider>
  );
  return onClose;
};

const add = () => fireEvent.click(screen.getByRole('button', { name: 'Add to Portfolio' }));
const holding = (symbol: string) => store.getState().portfolio.holdings.find((h) => h.symbol === symbol);

describe('AddStockModal', () => {
  beforeEach(resetDemoData);

  it('adds a stock from the list at its sample price', () => {
    const onClose = open();
    expect(screen.getByRole('button', { name: 'Add to Portfolio' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Search Stock'), { target: { value: 'disney' } });
    fireEvent.click(screen.getByText('DIS'));
    fireEvent.change(screen.getByLabelText('Number of Shares'), { target: { value: '4' } });
    add();

    expect(holding('DIS')).toMatchObject({ shares: 4, avgCost: 112.35, currentPrice: 112.35 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('joins shares of a stock already held, at the average cost', () => {
    open('AAPL');
    expect(screen.getByText(/You already hold 15 of AAPL/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Number of Shares'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Cost per Share'), { target: { value: '182.50' } });
    add();

    expect(store.getState().portfolio.holdings).toHaveLength(5);
    expect(holding('AAPL')).toMatchObject({ shares: 20, avgCost: 152.5 });
  });

  it('says so when nothing matches', () => {
    open();
    fireEvent.change(screen.getByLabelText('Search Stock'), { target: { value: 'zzz' } });
    expect(screen.getByText(/No match/)).toBeInTheDocument();
  });

  it('stops at 10,000 shares of a stock, counting the ones already held', () => {
    open('AAPL');
    const shares = screen.getByLabelText('Number of Shares');
    fireEvent.change(shares, { target: { value: '9986' } });
    expect(screen.getByText(/up to 10,000 shares/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to Portfolio' })).toBeDisabled();
    fireEvent.change(shares, { target: { value: '9985' } });
    expect(screen.getByRole('button', { name: 'Add to Portfolio' })).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Cost per Share'), { target: { value: '10000.01' } });
    expect(screen.getByText('Up to $10,000.00.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to Portfolio' })).toBeDisabled();
  });

  it.each(['0', '-1', ''])('does not accept %j shares', (shares) => {
    open('DIS');
    fireEvent.change(screen.getByLabelText('Number of Shares'), { target: { value: shares } });
    expect(screen.getByRole('button', { name: 'Add to Portfolio' })).toBeDisabled();
  });
});

it('does not book a purchase that rounds to zero cents', () => {
  resetDemoData();
  open('AMD');
  fireEvent.change(screen.getByLabelText('Number of Shares'), { target: { value: '0.001' } });
  fireEvent.change(screen.getByLabelText('Cost per Share'), { target: { value: '0.01' } });
  expect(screen.getByRole('button', { name: 'Add to Portfolio' })).toBeDisabled();
  expect(screen.getByText(/at least one cent/)).toBeVisible();
});
