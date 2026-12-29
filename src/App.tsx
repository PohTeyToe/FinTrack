import { useEffect, useRef, useSyncExternalStore } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigationType } from 'react-router-dom';
import { Provider } from 'react-redux';
import { saving, store } from './store/store';
import { NoticeProvider } from './components/common';
import DemoFooter from './components/DemoFooter';
import Dashboard from './pages/Dashboard';
import Spending from './pages/Spending';
import Watchlist from './pages/Watchlist';
import NotFound from './pages/NotFound';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', title: 'FinTrack: which expenses would stock gains cover?' },
  { to: '/spending', label: 'Spending', title: 'Spending · FinTrack' },
  { to: '/#holdings', label: 'Holdings', title: 'Holdings · FinTrack' },
  { to: '/watchlist', label: 'Watchlist', title: 'Watchlist · FinTrack' },
];

const Navigation = ({ page }: { page: string }) => {
  return (
    <header className="bg-table">
      <div className="page site-menu">
        <Link to="/" className="flex items-center gap-1 sm:gap-2.5" aria-label="FinTrack, dashboard">
          <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
            <path d="M5 2h22v28l-3.7-3-3.6 3-3.7-3-3.7 3-3.6-3L5 30z" fill="#1a1446" />
            <path d="M10 14.5l4.4 4.6L22.5 9" fill="none" stroke="#ffd22e" strokeWidth="3.6" />
          </svg>
          <span className="display text-[18px] min-[370px]:text-[22px]">FinTrack</span>
        </Link>

        <nav aria-label="Pages">
          {NAV_ITEMS.map(({ to, label }) => (
            <Link key={to} to={to} id={to === '/#holdings' ? 'holdings-link' : undefined}
              aria-current={page === to ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
};

const Layout = ({ children }: { children: React.ReactNode }) => {
  const { pathname, hash } = useLocation();
  const page = pathname === '/' && hash === '#holdings' ? '/#holdings' : pathname.replace(/(.)\/$/, '$1');
  const navigationType = useNavigationType();
  const saved = useSyncExternalStore(saving.subscribe, saving.works);

  // An unfinished smooth scroll can move the previous page after a quick Back.
  useEffect(() => {
    if (navigationType === 'PUSH' && !hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash, navigationType]);

  useEffect(() => {
    document.title = NAV_ITEMS.find(({ to }) => to === page)?.title ?? 'Page not found · FinTrack';
  }, [page]);

  return (
    <div className="min-h-screen pb-[var(--dock,0px)]">
      <a href="#main" className="skip-link" onClick={event => {
        // The hash also opens Holdings. Skip without changing that address or adding history.
        event.preventDefault();
        const main = document.getElementById('main')!;
        main.focus({ preventScroll: true });
        main.scrollIntoView?.({ behavior: 'instant' });
      }}>Skip to content</a>
      <Navigation page={page} />
      {!saved && (
        <p role="status" className="bg-ink py-2.5 text-[15px] font-medium text-paper">
          <span className="page block">
            This browser is not saving your changes. Its storage is full or switched off, so they last until you close or reload the page.
          </span>
        </p>
      )}
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      {pathname !== '/' && <DemoFooter />}
    </div>
  );
};

function App() {
  // Play on the first visit to the dashboard, even when another page opened first.
  const calendar = useRef({ month: null, day: null, auto: true });
  return (
    <Provider store={store}>
      <Router>
        <NoticeProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<Dashboard calendar={calendar} />} />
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
