import { MutableRefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { shortDay } from '../utils/shortDay';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { TimeRange } from '../types';
import { useCloses, useCovers, usePortfolioHistory } from '../hooks/usePortfolio';
import { useToday } from '../hooks/useToday';
import { monthCoverage } from '../utils/coverage';
import { PortfolioChart } from '../components/charts';
import { PortfolioSummary, HoldingsList, AddStockModal } from '../components/portfolio';
import { WatchPreview } from '../components/watchlist';
import { ExpenseList } from '../components/spending';
import DayDetails from '../components/portfolio/DayDetails';
import DemoFooter from '../components/DemoFooter';
import Tower, { TowerProps } from '../components/tower/Tower';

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

/** A historical snapshot of the chosen day, above the latest portfolio */
const Snapshot = ({ date }: { date: string }) => {
  const expenses = useSelector((state: RootState) => state.expenses.expenses);
  const closes = useCloses();
  const today = useToday();
  const { days, base } = useMemo(() => monthCoverage(expenses, closes, date.slice(0, 7), today), [expenses, closes, date, today]);
  const day = days.find((d) => d.date === date) ?? days[days.length - 1];
  return day ? <DayDetails day={day} base={base} latest={closes[closes.length - 1]} /> : null;
};

export interface DashboardProps {
  calendar: MutableRefObject<TowerProps['calendar']['current']>;
}

const Dashboard = ({ calendar }: DashboardProps) => {
  const { hash, key } = useLocation();
  const navigation = useNavigationType();
  const portfolio = hash === '#holdings';
  const details = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const today = useToday();
  const [chosen, setChosen] = useState<{ date: string; base: string } | null>(null);
  // Until the towers have said which day they show, so that Holdings has its height from the start
  const shown = chosen ?? { date: today, base: '' };
  const onDate = useCallback((date: string, base: string) =>
    setChosen((was) => (was?.date === date && was.base === base ? was : { date, base })), []);

  useLayoutEffect(() => {
    if (!portfolio && wasOpen.current) document.getElementById('holdings-link')?.focus({ preventScroll: true });
    wasOpen.current = portfolio;
    if (!portfolio) return;
    details.current?.focus({ preventScroll: true });
    // On Back the browser can only scroll as far as the previous, shorter
    // page allowed. Restore this entry once Holdings has its full height.
    const saved = calendar.current.holdingsScroll;
    const remember = () => {
      // Closing the section can clamp scrollY to zero before effect cleanup.
      if (details.current && details.current.getBoundingClientRect().top <= 1) {
        calendar.current.holdingsScroll = { key, top: window.scrollY };
      }
    };
    const frame = requestAnimationFrame(() => {
      const section = details.current;
      if (!section) return;
      const top = section.getBoundingClientRect().top + window.scrollY;
      if (navigation === 'POP' && saved?.key === key && saved.top >= top) {
        if (window.scrollY !== saved.top) window.scrollTo({ top: saved.top, behavior: 'instant' });
      } else {
        section.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      }
      remember();
      window.addEventListener('scroll', remember, { passive: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', remember);
    };
  }, [calendar, navigation, portfolio, key]);

  return (
    <>
      <Tower calendar={calendar} still={portfolio} onDate={onDate} />
      {portfolio && (
        <div id="holdings" ref={details} tabIndex={-1} className="bg-table outline-none">
          <div className="page space-y-6 pb-16 pt-5">
            <Link className="link" to="/">Back to the towers</Link>
            <Snapshot date={shown.date} />
            <Portfolio through={shown.date} />
          </div>
        </div>
      )}
      <DemoFooter since={shown.base || undefined} ground={!portfolio} />
    </>
  );
};

export default Dashboard;
