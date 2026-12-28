import { useLatestQuotes } from '../../hooks/usePortfolio';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../../store/store';
import { removeHolding } from '../../store/portfolioSlice';
import { holdingTotals } from '../../data/sampleData';
import { Holding } from '../../types';
import { formatChange, formatCurrency, formatPercent, getChangeColor } from '../../utils/formatters';
import { keepFocus } from '../../utils/keepFocus';
import { Button, useNotice } from '../common';
import { StockMiniChart } from '../charts';

interface HoldingsListProps {
  onAddStock: () => void;
}

const COLUMNS =
  'grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_auto_2.75rem] sm:grid-cols-[minmax(0,1fr)_3.5rem_6rem_11rem_2.75rem] lg:grid-cols-[minmax(0,1.1fr)_6rem_3.5rem_6rem_minmax(0,1.3fr)_11rem_2.75rem]';

const HoldingRow = ({ holding, widest, onRemove }: { holding: Holding; widest: number; onRemove: (button: HTMLElement) => void }) => {
  const { value, cost, gain, gainPercent } = holdingTotals(holding);
  const share = (amount: number) => `${(amount / widest) * 100}%`;

  return (
    <li className={`${COLUMNS} bg-paper py-3 pl-4 pr-1 sm:pl-5`}>
      {/* On a phone this also carries the shares and price */}
      <div className="min-w-0">
        <p className="truncate text-lg font-extrabold leading-tight">{holding.symbol}</p>
        <p className="truncate text-sm text-muted">{holding.name}</p>
        <p className="truncate text-sm text-muted sm:hidden">
          {holding.shares} × {formatCurrency(holding.currentPrice)}
        </p>
      </div>
      <div className="hidden lg:block">
        <StockMiniChart symbol={holding.symbol} />
      </div>
      <p className="hidden text-right font-semibold sm:block">{holding.shares}</p>
      <div className="hidden text-right sm:block">
        <p className="font-semibold">{formatCurrency(holding.currentPrice)}</p>
        <p className={`text-sm font-semibold ${getChangeColor(holding.dailyChange)}`}>
          {formatPercent(holding.dailyChangePercent)}
        </p>
      </div>
      {/* Cost and gain, every row on the same scale */}
      <div className="hidden h-6 gap-[2px] pl-4 lg:flex" aria-hidden="true">
        <span className="bg-ink" style={{ width: share(Math.min(cost, value)) }} />
        <span className={gain >= 0 ? 'bg-gain' : 'border-2 border-dashed border-loss'} style={{ width: share(Math.abs(gain)) }} />
      </div>
      <div className="text-right">
        <p className="font-extrabold">{formatCurrency(value)}</p>
        <p className={`text-sm font-semibold ${getChangeColor(gain)}`}>
          {formatChange(gain)} <span className="block sm:inline">({formatPercent(gainPercent)})</span>
        </p>
      </div>
      <button
        onClick={(event) => onRemove(event.currentTarget)}
        className="remove"
        aria-label={`Remove ${holding.symbol}`}
        title="Remove holding"
      >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3l10 10M13 3L3 13" />
        </svg>
      </button>
    </li>
  );
};

const HoldingsList = ({ onAddStock }: HoldingsListProps) => {
  const holdings = useLatestQuotes(useSelector((state: RootState) => state.portfolio.holdings));
  const dispatch = useDispatch();
  const announce = useNotice();
  const widest = Math.max(...holdings.map((h) => Math.max(holdingTotals(h).value, holdingTotals(h).cost)));

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="display text-3xl">Holdings</h2>
        <Button data-add onClick={onAddStock}>Add Stock</Button>
      </div>

      {holdings.length === 0 ? (
        <div className="border-2 border-dashed border-ink px-6 py-12 text-center">
          <p className="mb-2 text-lg font-bold">No holdings yet</p>
          <button onClick={onAddStock} className="link">Add your first stock →</button>
        </div>
      ) : (
        <>
          <div className={`${COLUMNS} pb-2 pl-4 pr-1 text-sm sm:pl-5 font-semibold text-muted`} aria-hidden="true">
            <span>Stock</span>
            <span className="hidden lg:block">1 month</span>
            <span className="hidden text-right sm:block">Shares</span>
            <span className="hidden text-right sm:block">Price</span>
            <span className="hidden pl-4 lg:block">Cost and gain</span>
            <span className="text-right">Total Value</span>
            <span />
          </div>
          <ul className="space-y-1.5">
            {holdings.map((holding: Holding) => (
              <HoldingRow
                key={holding.id}
                holding={holding}
                widest={widest}
                onRemove={(button) =>
                  keepFocus(button, () =>
                    announce(`Removed ${holding.symbol} from your holdings.`, () => dispatch(removeHolding(holding.id))))
                }
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

export default HoldingsList;
