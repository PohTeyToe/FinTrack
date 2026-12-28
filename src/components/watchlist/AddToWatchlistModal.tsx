import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addToWatchlist } from '../../store/watchlistSlice';
import { books, RootState } from '../../store/store';
import { useBook, useOwn } from '../../hooks/useOwn';
import { quoteOf, SampleStock } from '../../data/sampleData';
import { Modal, Button, StartsOwn, StockPicker } from '../common';

interface AddToWatchlistModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AddToWatchlistForm = ({ onClose }: { onClose: () => void }) => {
  const dispatch = useDispatch();
  const own = useOwn();
  const example = useBook() === 'example';
  const open = useSelector((state: RootState) => state.watchlist.items);
  // A stock added from the example joins the visitor's own
  const watchlist = example ? books.mine().items : open;
  const [stock, setStock] = useState<SampleStock | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stock) return;
    own(`Added ${stock.symbol} to your watchlist.`, () => dispatch(addToWatchlist(quoteOf(stock))));
    onClose();
  };

  return (
    <form onSubmit={handleSubmit}>
      {example && <StartsOwn />}
      <div className={`form-slip ${stock ? (quoteOf(stock).dailyChange < 0 ? 'tone-bills' : 'tone-other') : ''}`}>
        <StockPicker
          selected={stock}
          onSelect={setStock}
          unavailable={(symbol) => (watchlist.some((item) => item.symbol === symbol) ? 'In watchlist' : undefined)}
        />
      </div>
      <div className="form-buttons">
        <Button variant="secondary" size="lg" onClick={onClose}>Cancel</Button>
        <Button type="submit" size="lg" disabled={!stock}>Add to Watchlist</Button>
      </div>
    </form>
  );
};

// The form only exists while the window is open, so it starts fresh every time
const AddToWatchlistModal = ({ isOpen, onClose }: AddToWatchlistModalProps) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Add to Watchlist">
    <AddToWatchlistForm onClose={onClose} />
  </Modal>
);

export default AddToWatchlistModal;
