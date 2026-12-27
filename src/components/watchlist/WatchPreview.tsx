import { useSelector } from 'react-redux';
import { RootState } from '../../store/store';
import { formatCurrency, formatPercent, getChangeColor } from '../../utils/formatters';

const SHOWN = 4;

/** The first few watched stocks, for the dashboard */
const WatchPreview = () => {
  const items = useSelector((state: RootState) => state.watchlist.items);
  if (!items.length) {
    return <p className="border-2 border-dashed border-ink px-6 py-10 text-center text-lg font-bold">No stocks in watchlist</p>;
  }
  return (
    <ul className="border-b border-rule">
      {items.slice(0, SHOWN).map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-4 border-t border-rule py-3">
          <div className="min-w-0">
            <p className="font-extrabold leading-tight">{item.symbol}</p>
            <p className="truncate text-sm text-muted">{item.name}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="narrow text-lg font-extrabold leading-tight">{formatCurrency(item.currentPrice)}</p>
            <p className={`text-sm font-semibold ${getChangeColor(item.dailyChange)}`}>
              {formatPercent(item.dailyChangePercent)} <span className="text-muted">today</span>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
};

export default WatchPreview;
