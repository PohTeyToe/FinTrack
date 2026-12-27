import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TimeRange } from '../types';
import { useCovers, usePortfolioHistory } from '../hooks/usePortfolio';
import { PortfolioChart } from '../components/charts';
import { PortfolioSummary, HoldingsList, AddStockModal } from '../components/portfolio';
import { WatchPreview } from '../components/watchlist';
import { ExpenseList } from '../components/spending';
import MonthCovered from '../components/covered/MonthCovered';

const Dashboard = () => {
  const [timeRange, setTimeRange] = useState<TimeRange>('1Y');
  const [isAddStockModalOpen, setIsAddStockModalOpen] = useState(false);
  const historicalData = usePortfolioHistory(timeRange);
  const covers = useCovers();

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      <div className="bg-table">
        <div className="page">
          <MonthCovered />
        </div>
      </div>

      <div className="page space-y-14 pb-20 pt-12">
        <PortfolioSummary />

        <HoldingsList onAddStock={() => setIsAddStockModalOpen(true)} />

        <section className="receipt">
          <h2 className="display text-3xl">The longer view</h2>
          <p className="mt-2">Your whole portfolio over time. Spending plays no part here.</p>
          <PortfolioChart data={historicalData} timeRange={timeRange} onTimeRangeChange={setTimeRange} />
        </section>

        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="display text-2xl sm:text-3xl">Watchlist</h2>
              <Link to="/watchlist" className="link shrink-0 whitespace-nowrap text-sm">View all →</Link>
            </div>
            <WatchPreview />
          </section>
          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="display text-2xl sm:text-3xl">Recent expenses</h2>
              <Link to="/spending" className="link shrink-0 whitespace-nowrap text-sm">View all →</Link>
            </div>
            <ExpenseList limit={2} showDelete={false} covers={covers} />
          </section>
        </div>
      </div>

      <AddStockModal isOpen={isAddStockModalOpen} onClose={() => setIsAddStockModalOpen(false)} />
    </>
  );
};

export default Dashboard;
