import { useState } from 'react';
import { AddToWatchlistModal, WatchBoard } from '../components/watchlist';

const Watchlist = () => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  return (
    <>
      <h1 className="sr-only">Watchlist</h1>
      <div className="min-h-[calc(100svh-68px)] bg-table">
        <div className="page">
          <WatchBoard onAddStock={() => setIsAddModalOpen(true)} />
        </div>
      </div>
      <AddToWatchlistModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
    </>
  );
};

export default Watchlist;
