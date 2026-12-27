import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addHolding } from '../../store/portfolioSlice';
import { RootState } from '../../store/store';
import { holdingTotals, quoteOf, SAMPLE_STOCKS, SampleStock } from '../../data/sampleData';
import { formatChange, formatCurrency, getChangeColor } from '../../utils/formatters';
import { Modal, Input, Button, StockPicker, useNotice } from '../common';

interface AddStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Stock to start with, so only the shares and cost are left to fill in */
  symbol?: string;
}

// Far above any real holding, and small enough that the figures fit on a phone
const MAX_SHARES = 10_000;
const MAX_COST = 10_000;

const AddStockForm = ({ onClose, symbol }: Omit<AddStockModalProps, 'isOpen'>) => {
  const dispatch = useDispatch();
  const announce = useNotice();
  const holdings = useSelector((state: RootState) => state.portfolio.holdings);
  const [stock, setStock] = useState<SampleStock | null>(
    () => SAMPLE_STOCKS.find((s) => s.symbol === symbol) ?? null
  );
  const [shares, setShares] = useState('1');
  const [avgCost, setAvgCost] = useState(stock ? stock.price.toFixed(2) : '');

  const held = holdings.find((h) => h.symbol === stock?.symbol);
  const count = parseFloat(shares);
  const cost = parseFloat(avgCost);
  const maxShares = (MAX_SHARES * 1000 - Math.round((held?.shares ?? 0) * 1000)) / 1000;
  const inRange = stock !== null && count > 0 && count <= maxShares && cost > 0 && cost <= MAX_COST;
  const totals = inRange ? holdingTotals({ ...quoteOf(stock), shares: count, avgCost: cost }) : null;

  const isValid = inRange && totals !== null && totals.cost > 0;

  const handleSelect = (next: SampleStock | null) => {
    setStock(next);
    setAvgCost(next ? next.price.toFixed(2) : '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    announce(`Added ${count} ${count === 1 ? 'share' : 'shares'} of ${stock.symbol} to your holdings.`, () =>
      dispatch(addHolding({ ...quoteOf(stock), shares: count, avgCost: cost }))
    );
    onClose();
  };

  return (
    <form onSubmit={handleSubmit}>
      <StockPicker selected={stock} onSelect={handleSelect} />

      {stock && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          <Input
            label="Number of Shares"
            type="number"
            min="0.001"
            max={maxShares}
            step="0.001"
            error={count > maxShares ? `The demo holds up to ${MAX_SHARES.toLocaleString('en-US')} shares of a stock.` : undefined}
            value={shares}
            onChange={(e) => setShares(e.target.value)}
          />
          <Input
            label="Cost per Share"
            type="number"
            min="0.01"
            max={MAX_COST}
            step="0.01"
            error={totals?.cost === 0
              ? 'Total cost must be at least one cent.'
              : cost > MAX_COST ? `Up to ${formatCurrency(MAX_COST)}.` : undefined}
            value={avgCost}
            onChange={(e) => setAvgCost(e.target.value)}
            leftIcon={<span className="text-gray-500">$</span>}
          />
        </div>
      )}

      {totals && (
        <div className="mb-6 p-4 bg-dark-700/50 rounded-xl space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Total Cost</span>
            <span className="text-white">{formatCurrency(totals.cost)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Current Value</span>
            <span className="text-white">{formatCurrency(totals.value)}</span>
          </div>
          <div className="flex justify-between text-sm pt-2 border-t border-dark-500">
            <span className="text-gray-400">Gain/Loss</span>
            <span className={getChangeColor(totals.gain)}>{formatChange(totals.gain)}</span>
          </div>
        </div>
      )}

      {held && (
        <p className="mb-6 text-sm text-gray-400">
          You already hold {held.shares} of {held.symbol}. These shares join that row.
        </p>
      )}

      <div className="flex gap-3">
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" className="flex-1" disabled={!isValid}>
          Add to Portfolio
        </Button>
      </div>
    </form>
  );
};

// The form only exists while the window is open, so it starts fresh every time
const AddStockModal = ({ isOpen, onClose, symbol }: AddStockModalProps) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Add Stock to Portfolio" size="md">
    <AddStockForm onClose={onClose} symbol={symbol} />
  </Modal>
);

export default AddStockModal;
