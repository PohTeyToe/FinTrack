import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addToWatchlist } from '../../store/watchlistSlice';
import { RootState } from '../../store/store';
import { quoteOf, SampleStock } from '../../data/sampleData';
import { Modal, Button, StockPicker, useNotice } from '../common';

interface AddToWatchlistModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AddToWatchlistForm = ({ onClose }: { onClose: () => void }) => {
  const dispatch = useDispatch();
  const announce = useNotice();
  const watchlist = useSelector((state: RootState) => state.watchlist.items);
  const [stock, setStock] = useState<SampleStock | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stock) return;
    announce(`Added ${stock.symbol} to your watchlist.`, () => dispatch(addToWatchlist(quoteOf(stock))));
    onClose();
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className={`form-slip ${stock ? (stock.change < 0 ? 'tone-bills' : 'tone-other') : ''}`}>
        <StockPicker
          selected={stock}
          onSelect={setStock}
          unavailable={(symbol) => (watchlist.some((item) => item.symbol === symbol) ? 'In watchlist' : undefined)}
        />
      </div>
      <div className="mt-6 flex gap-3">
        <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>Cancel</Button>
        <Button type="submit" size="lg" className="flex-1" disabled={!stock}>Add to Watchlist</Button>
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
