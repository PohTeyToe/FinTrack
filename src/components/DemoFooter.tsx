import { useState } from 'react';
import { books, resetDemoData } from '../store/store';
import { useBook } from '../hooks/useOwn';
import { shortDay } from '../utils/shortDay';
import { Modal, useNotice } from './common';

const DemoFooter = ({ since, ground = false }: { since?: string; ground?: boolean }) => {
  const announce = useNotice();
  const mine = useBook() === 'mine';
  const own = mine ? null : books.mine();
  const [showRule, setShowRule] = useState(false);
  return (
    <footer className={`fine-print ${ground ? 'on-ground' : ''}`}>
      <span>Made-up prices. Nothing is sold.</span>
      <div>
        {/* On the dashboard this stands among the tools of the picture */}
        {!ground && (mine || own!.holdings.length + own!.items.length + own!.expenses.length > 0) && (
          <button className="link" onClick={() => books.turnTo(mine ? 'example' : 'mine')}>{mine ? 'See the example' : 'See yours'}</button>
        )}
        <button className="link" onClick={() => setShowRule(true)}>How it works</button>
        <button className="link" aria-label={mine ? 'Empty your page' : 'Reset demo data'}
          onClick={() => announce(mine ? 'Your page is empty again.' : 'The sample data is back.', resetDemoData)}>Reset</button>
      </div>
      <Modal isOpen={showRule} onClose={() => setShowRule(false)} title="How it works">
        <div className="space-y-3">
          <p>Both towers have the same scale: a dollar is as tall on the left as on the right. Each stock is as tall as its gain since {since ? shortDay(since) : 'the last close of the previous month'}. Bills lie in the order they came.</p>
          <p>The part of a bill beside a stock counts as paid by that stock. Stocks stand in the order you hold them. One that is down takes its loss off the top of the stack, and only what is left below pays.</p>
          <p>What you put in stays in this browser, apart from the example. Prices are made up, and this is on paper only. No shares are sold and no bills are paid.</p>
        </div>
      </Modal>
    </footer>
  );
};

export default DemoFooter;
