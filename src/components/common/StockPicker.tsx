import { useState } from 'react';
import { SampleStock, searchStocks } from '../../data/sampleData';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import { useTradingDay } from '../../hooks/useTradingDay';
import Input from './Input';

interface StockPickerProps {
  selected: SampleStock | null;
  onSelect: (stock: SampleStock | null) => void;
  /** Why a stock cannot be picked, if it cannot */
  unavailable?: (symbol: string) => string | undefined;
}

/** Search the demo's stock list and pick one */
const StockPicker = ({ selected, onSelect, unavailable }: StockPickerProps) => {
  const [query, setQuery] = useState('');
  const { isToday } = useTradingDay();

  if (selected) {
    const changePercent = (selected.change / (selected.price - selected.change)) * 100;
    return (
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="display text-4xl">{selected.symbol}</p>
            <p className="mt-1 font-medium">{selected.name}</p>
          </div>
          <button type="button" onClick={() => onSelect(null)} className="link py-2 text-sm">Change</button>
        </div>
        <p className="mt-2 text-sm">
          Sample price: <strong>{formatCurrency(selected.price)}</strong>, {formatPercent(changePercent)} {isToday ? 'today' : 'on the latest trading day'}
        </p>
      </div>
    );
  }

  const results = searchStocks(query);
  return (
    <div>
      <Input
        label="Search Stock"
        placeholder="Search by symbol or name..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        leftIcon={
          <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M14.5 14.5L10.6 10.6M12 6.8a5.2 5.2 0 11-10.4 0 5.2 5.2 0 0110.4 0z" />
          </svg>
        }
      />
      {results.length === 0 ? (
        <p className="mt-3 bg-paper px-3 py-3 text-[15px] font-semibold">No match in the demo's stock list.</p>
      ) : (
        <ul className="mt-2 max-h-64 overflow-y-auto border-2 border-ink bg-paper" aria-label="Stocks">
          {results.map((stock) => {
            const reason = unavailable?.(stock.symbol);
            return (
              <li key={stock.symbol} className="border-b border-rule last:border-0">
                <button
                  type="button"
                  onClick={() => onSelect(stock)}
                  disabled={Boolean(reason)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left outline-offset-[-3px] enabled:hover:bg-ink enabled:hover:text-paper disabled:cursor-not-allowed disabled:bg-wash disabled:text-muted"
                >
                  <span className="min-w-0">
                    <span className="block font-extrabold">{stock.symbol}</span>
                    <span className="block truncate text-sm">{stock.name}</span>
                  </span>
                  <span className="whitespace-nowrap text-sm font-semibold">{reason ?? formatCurrency(stock.price)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default StockPicker;
