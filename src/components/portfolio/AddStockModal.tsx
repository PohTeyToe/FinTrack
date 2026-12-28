import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addHolding } from '../../store/portfolioSlice';
import { books, RootState } from '../../store/store';
import { holdingTotals, quoteOf, SAMPLE_STOCKS, SampleStock } from '../../data/sampleData';
import { formatChange, formatCurrency } from '../../utils/formatters';
import { Modal, Input, Button, StartsOwn, StockPicker } from '../common';
import { addToWatchlist } from '../../store/watchlistSlice';
import { useBook, useOwn } from '../../hooks/useOwn';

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
  const own = useOwn();
  const example = useBook() === 'example';
  const open = useSelector((state: RootState) => state.portfolio.holdings);
  // Shares added from the example join the visitor's own
  const holdings = example ? books.mine().holdings : open;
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
    own(`Added ${count} ${count === 1 ? 'share' : 'shares'} of ${stock.symbol} to your holdings.`, () => {
      if (symbol) dispatch(addToWatchlist(quoteOf(stock))); // still watched on the visitor's own page
      dispatch(addHolding({ ...quoteOf(stock), shares: count, avgCost: cost }));
    });
    onClose();
  };

  // The slip takes the color of the result: green for a gain, pink for a loss
  const tone = !totals || totals.gain === 0 ? undefined : totals.gain > 0 ? 'tone-other' : 'tone-bills';

  return (
    <form onSubmit={handleSubmit}>
      {example && <StartsOwn />}
      <div className={`form-slip ${tone ?? ''}`}>
        <StockPicker selected={stock} onSelect={handleSelect} />

        {stock && (
          <div className="mt-5 grid items-start gap-4 sm:grid-cols-2">
            <Input
              label="Number of Shares"
              type="number"
              inputMode="decimal"
              min="0.001"
              max={maxShares}
              step="0.001"
              error={count > maxShares ? `The demo holds up to ${MAX_SHARES.toLocaleString('en-US')} shares of a stock.` : undefined}
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              className="narrow text-2xl font-extrabold"
            />
            <Input
              label="Cost per Share"
              type="number"
              inputMode="decimal"
              min="0.01"
              max={MAX_COST}
              step="0.01"
              error={totals?.cost === 0
                ? 'Total cost must be at least one cent.'
                : cost > MAX_COST ? `Up to ${formatCurrency(MAX_COST)}.` : undefined}
              value={avgCost}
              onChange={(e) => setAvgCost(e.target.value)}
              leftIcon={<span className="narrow text-xl font-extrabold">$</span>}
              className="narrow text-2xl font-extrabold"
            />
          </div>
        )}

        {totals && (
          <dl className="mt-5 space-y-1.5 border-t-2 border-dashed border-ink pt-4">
            {[
              ['Total Cost', formatCurrency(totals.cost)],
              ['Current Value', formatCurrency(totals.value)],
              ['Gain/Loss', formatChange(totals.gain)],
            ].map(([name, amount]) => (
              <div key={name} className="flex items-baseline justify-between gap-4 last:text-xl last:font-extrabold">
                <dt>{name}</dt>
                <dd className="narrow font-extrabold">{amount}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {held && (
        <p className="mt-4 text-[15px]">
          You already hold {held.shares} of {held.symbol}. These shares join that row.
        </p>
      )}

      <div className="form-buttons">
        <Button variant="secondary" size="lg" onClick={onClose}>Cancel</Button>
        <Button type="submit" size="lg" disabled={!isValid}>Add to Portfolio</Button>
      </div>
    </form>
  );
};

// The form only exists while the window is open, so it starts fresh every time
const AddStockModal = ({ isOpen, onClose, symbol }: AddStockModalProps) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Add Stock to Portfolio">
    <AddStockForm onClose={onClose} symbol={symbol} />
  </Modal>
);

export default AddStockModal;
