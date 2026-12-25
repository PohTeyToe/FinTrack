import { useState } from 'react';
import { SampleStock, searchStocks } from '../../data/sampleData';
import { formatCurrency, formatPercent, getChangeColor } from '../../utils/formatters';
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

  if (selected) {
    const changePercent = (selected.change / (selected.price - selected.change)) * 100;
    return (
      <div className="mb-6 p-4 bg-dark-700 rounded-xl border border-dark-500">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-accent/20 to-accent/5 flex items-center justify-center text-accent font-bold">
              {selected.symbol.slice(0, 2)}
            </div>
            <div>
              <p className="font-semibold text-white">{selected.symbol}</p>
              <p className="text-sm text-gray-400">{selected.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="px-3 py-2 text-sm text-gray-300 hover:text-white hover:bg-dark-600 rounded-lg transition-colors"
          >
            Change
          </button>
        </div>
        <div className="mt-3 flex items-center gap-4 text-sm">
          <span className="text-gray-400">Sample price:</span>
          <span className="font-medium text-white">{formatCurrency(selected.price)}</span>
          <span className={getChangeColor(changePercent)}>{formatPercent(changePercent)}</span>
        </div>
      </div>
    );
  }

  const results = searchStocks(query);
  return (
    <div className="mb-6">
      <Input
        label="Search Stock"
        placeholder="Search by symbol or name..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        leftIcon={
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        }
      />
      {results.length === 0 ? (
        <p className="mt-3 text-sm text-gray-400">No match in the demo's stock list.</p>
      ) : (
        <div className="mt-2 bg-dark-700 border border-dark-500 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
          {results.map((stock) => {
            const reason = unavailable?.(stock.symbol);
            return (
              <button
                key={stock.symbol}
                type="button"
                onClick={() => onSelect(stock)}
                disabled={Boolean(reason)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors enabled:hover:bg-dark-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="min-w-0">
                  <p className="font-medium text-white">{stock.symbol}</p>
                  <p className="text-sm text-gray-400 truncate">{stock.name}</p>
                </div>
                <span className="text-sm text-gray-400 whitespace-nowrap">
                  {reason ?? formatCurrency(stock.price)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default StockPicker;
