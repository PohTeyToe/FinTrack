import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { RootState } from '../store/store';
import { TimeRange } from '../types';
import { usePortfolioHistory } from '../hooks/usePortfolio';
import { Card, CardHeader, CardTitle } from '../components/common';
import { PortfolioChart, SpendingPieChart } from '../components/charts';
import { PortfolioSummary, HoldingsList, AddStockModal } from '../components/portfolio';
import { WatchlistCard } from '../components/watchlist';
import { ExpenseList } from '../components/spending';
import { inMonth, spendingByCategory } from '../utils/spending';
import { toDayString } from '../utils/formatters';

const Dashboard = () => {
  const [timeRange, setTimeRange] = useState<TimeRange>('1M');
  const [isAddStockModalOpen, setIsAddStockModalOpen] = useState(false);
  const historicalData = usePortfolioHistory(timeRange);
  const expenses = useSelector((state: RootState) => state.expenses.expenses);

  const month = toDayString(new Date()).slice(0, 7);
  const breakdown = useMemo(() => spendingByCategory(inMonth(expenses, month)), [expenses, month]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Dashboard</h1>
          <p className="text-gray-400 mt-1">Track your investments and spending</p>
        </div>
      </div>

      {/* Portfolio Summary Cards */}
      <PortfolioSummary />

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Portfolio Chart - Takes 2 columns */}
        <div className="lg:col-span-2">
          <Card variant="default" padding="md" className="h-full flex flex-col">
            <CardHeader>
              <CardTitle>Portfolio Performance</CardTitle>
            </CardHeader>
            <PortfolioChart
              data={historicalData}
              timeRange={timeRange}
              onTimeRangeChange={setTimeRange}
            />
          </Card>
        </div>

        {/* Spending Overview */}
        <div>
          <Card variant="default" padding="md" className="h-full">
            <CardHeader>
              <CardTitle>Monthly Spending</CardTitle>
            </CardHeader>
            {breakdown.length > 0 ? (
              <SpendingPieChart data={breakdown} />
            ) : (
              <div className="flex items-center justify-center h-[300px]">
                <p className="text-gray-500">No spending this month</p>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Holdings and Watchlist */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Holdings List - Takes 2 columns */}
        <div className="xl:col-span-2">
          <HoldingsList onAddStock={() => setIsAddStockModalOpen(true)} />
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Watchlist Preview */}
          <Card variant="default" padding="md">
            <CardHeader>
              <CardTitle>Watchlist</CardTitle>
              <Link
                to="/watchlist"
                className="text-sm text-accent hover:text-accent-light transition-colors"
              >
                View all →
              </Link>
            </CardHeader>
            <WatchlistCard compact />
          </Card>

          {/* Recent Transactions */}
          <Card variant="default" padding="md">
            <CardHeader>
              <CardTitle>Recent Expenses</CardTitle>
              <Link
                to="/spending"
                className="text-sm text-accent hover:text-accent-light transition-colors"
              >
                View all →
              </Link>
            </CardHeader>
            <ExpenseList limit={2} showDelete={false} />
          </Card>
        </div>
      </div>

      {/* Add Stock Modal */}
      <AddStockModal
        isOpen={isAddStockModalOpen}
        onClose={() => setIsAddStockModalOpen(false)}
      />
    </div>
  );
};

export default Dashboard;
