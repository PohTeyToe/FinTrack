import { usePortfolioSummary } from '../../hooks/usePortfolio';
import { formatCurrency, formatPercent, formatChange, getChangeColor } from '../../utils/formatters';

/** The four totals, with a bar that shows how the first is made of the other two */
const PortfolioSummary = () => {
  const { totalValue, totalCost, totalGain, totalGainPercent, dailyChange, dailyChangePercent } = usePortfolioSummary();
  const widest = Math.max(totalValue, totalCost) || 1;
  const kept = (Math.min(totalValue, totalCost) / widest) * 100;

  const figure = 'mt-1 text-xl font-extrabold narrow sm:text-3xl';
  return (
    <section aria-label="Portfolio totals" className="receipt">
      <div className="grid grid-cols-3 items-end gap-x-4 sm:gap-x-6 gap-y-6 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
        <div className="col-span-3 lg:col-span-1">
          <p className="text-sm font-semibold text-muted sm:text-base">Total Value</p>
          <p className="display mt-1 text-5xl sm:text-6xl">{formatCurrency(totalValue)}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-muted sm:text-base">Total Invested</p>
          <p className={figure}>{formatCurrency(totalCost)}</p>
          <p>&nbsp;</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-muted sm:text-base">Total Gain/Loss</p>
          <p className={`${figure} ${getChangeColor(totalGain)}`}>{formatCurrency(totalGain)}</p>
          <p className={`font-semibold ${getChangeColor(totalGain)}`}>{formatPercent(totalGainPercent)}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-muted sm:text-base">Day Change</p>
          <p className={`${figure} ${getChangeColor(dailyChange)}`}>{formatChange(dailyChange)}</p>
          <p className={`font-semibold ${getChangeColor(dailyChange)}`}>{formatPercent(dailyChangePercent)}</p>
        </div>
      </div>
      {totalCost > 0 && (
        <div className="mt-6" aria-hidden="true">
          <div className="flex h-7 gap-[3px]">
            <div className="bg-ink" style={{ width: `${kept}%` }} />
            <div className={totalGain >= 0 ? 'flex-1 bg-gain' : 'flex-1 border-2 border-dashed border-loss'} />
          </div>
          <div className="mt-1.5 flex justify-between text-sm font-semibold">
            <span>{totalGain >= 0 ? 'What it cost' : 'What it is worth'}</span>
            <span className={getChangeColor(totalGain)}>{totalGain >= 0 ? 'What it gained' : 'What it lost'}</span>
          </div>
        </div>
      )}
    </section>
  );
};

export default PortfolioSummary;
