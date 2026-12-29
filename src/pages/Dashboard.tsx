import { useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { shortDay } from '../utils/shortDay';
import { Link } from 'react-router-dom';
import { TimeRange } from '../types';
import { useCovers, usePortfolioHistory } from '../hooks/usePortfolio';
import { PortfolioChart } from '../components/charts';
import { PortfolioSummary, HoldingsList, AddStockModal } from '../components/portfolio';
import { WatchPreview } from '../components/watchlist';
import { ExpenseList } from '../components/spending';
import MonthCovered, { DashboardProps } from '../components/covered/MonthCovered';

const Portfolio = ({ through }: { through: string }) => {
  const [timeRange, setTimeRange] = useState<TimeRange>('1Y');
  const [isAddStockModalOpen, setIsAddStockModalOpen] = useState(false);
  const historicalData = usePortfolioHistory(timeRange);
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const recent = expenses.filter(bill => bill.date <= through);
  const covers = useCovers(through);

  return (
    <>
      <div className="space-y-12">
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
              <h2 className="display text-2xl sm:text-3xl">Expenses through {shortDay(through)}</h2>
              <Link to="/spending" className="link shrink-0 whitespace-nowrap text-sm">View all →</Link>
            </div>
            <ExpenseList expenses={recent} limit={2} showDelete={false} covers={covers} />
          </section>
        </div>
      </div>

      <AddStockModal isOpen={isAddStockModalOpen} onClose={() => setIsAddStockModalOpen(false)} />
    </>
  );
};

const Dashboard = (props: DashboardProps) => (
  <>
    <h1 className="sr-only">Dashboard</h1>
    <MonthCovered {...props}>{date => <Portfolio through={date} />}</MonthCovered>
  </>
);

export default Dashboard;
