import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BrowserRouter as Router, Routes, Route, NavLink, useLocation, useNavigationType } from 'react-router-dom';
import { Provider } from 'react-redux';
import { resetDemoData, saving, store } from './store/store';
import { NoticeProvider, useNotice } from './components/common';
import Dashboard from './pages/Dashboard';
import Spending from './pages/Spending';
import Watchlist from './pages/Watchlist';
import NotFound from './pages/NotFound';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', title: 'FinTrack: what your stocks covered' },
  { to: '/spending', label: 'Spending', title: 'Spending · FinTrack' },
  { to: '/watchlist', label: 'Watchlist', title: 'Watchlist · FinTrack' },
];

const Navigation = () => {
  const announce = useNotice();

  return (
    <header className="bg-table">
      <div className="page flex flex-wrap items-center justify-between gap-x-1 pb-1 pt-2 md:h-[68px] md:gap-x-6 md:py-3 md:flex-nowrap">
        <NavLink to="/" className="flex items-center gap-1 sm:gap-2.5" aria-label="FinTrack, dashboard">
          <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
            <path d="M5 2h22v28l-3.7-3-3.6 3-3.7-3-3.7 3-3.6-3L5 30z" fill="#1a1446" />
            <path d="M10 14.5l4.4 4.6L22.5 9" fill="none" stroke="#ffd22e" strokeWidth="3.6" />
          </svg>
          <span className="display text-[18px] min-[370px]:text-[22px]">FinTrack</span>
        </NavLink>

        <nav aria-label="Pages" className="order-last -mx-3 flex w-full md:order-none md:mx-0 md:w-auto md:flex-1">
          {NAV_ITEMS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `px-3 py-2.5 font-semibold underline-offset-[7px] decoration-[3px] ${isActive ? 'underline' : 'hover:underline'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        {/* The one label that covers every page, and the way back to it */}
        <div className="flex items-center gap-1 text-[13px] font-semibold sm:gap-3 sm:text-sm">
          <span className="whitespace-nowrap" title="Prices, holdings and spending are made up">
            Sample data
          </span>
          <button
            onClick={() => announce('The sample data is back.', resetDemoData)}
            className="whitespace-nowrap rounded-full border-2 border-ink px-2.5 py-1.5 hover:bg-ink hover:text-paper"
          >
            Reset <span className="sr-only sm:not-sr-only">demo data</span>
          </button>
        </div>
      </div>
    </header>
  );
};

const Layout = ({ children }: { children: React.ReactNode }) => {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const saved = useSyncExternalStore(saving.subscribe, saving.works);

  // Start a newly opened page at the top; Back and Forward are left to the browser
  useEffect(() => {
    if (navigationType === 'PUSH' && !hash) window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);

  useEffect(() => {
    document.title = NAV_ITEMS.find(({ to }) => to === pathname.replace(/(.)\/$/, '$1'))?.title ?? 'Page not found · FinTrack';
  }, [pathname]);

  return (
    <div className="min-h-screen pb-[var(--dock,0px)]">
      <a href="#main" className="skip-link" onClick={event => {
        // The hash also opens Holdings. Skip without changing that address or adding history.
        event.preventDefault();
        const main = document.getElementById('main')!;
        main.focus({ preventScroll: true });
        main.scrollIntoView?.({ behavior: 'instant' });
      }}>Skip to content</a>
      <Navigation />
      {!saved && (
        <p role="status" className="bg-ink py-2.5 text-[15px] font-medium text-paper">
          <span className="page block">
            This browser is not saving your changes. Its storage is full or switched off, so they last until you close or reload the page.
          </span>
        </p>
      )}
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
    </div>
  );
};

function App() {
  // Only a dashboard mounted with the app can introduce the date control.
  const [opening, setOpening] = useState(true);
  // Retain a chosen date across routes, but always start a new visit on today.
  const calendar = useRef({ month: null, day: null });
  useEffect(() => setOpening(false), []);
  return (
    <Provider store={store}>
      <Router>
        <NoticeProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<Dashboard opening={opening} calendar={calendar} />} />
              <Route path="/spending" element={<Spending />} />
              <Route path="/watchlist" element={<Watchlist />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Layout>
        </NoticeProvider>
      </Router>
    </Provider>
  );
}

export default App;
