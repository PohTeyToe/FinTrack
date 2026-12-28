import { useState } from 'react';
import { resetDemoData } from '../store/store';
import { shortDay } from '../utils/shortDay';
import { Modal, useNotice } from './common';

const DemoFooter = ({ since }: { since?: string }) => {
  const announce = useNotice();
  const [showRule, setShowRule] = useState(false);
  return (
    <footer className="fine-print">
      <span>Sample data · Made-up prices · Nothing paid or sold</span>
      <div>
        <button className="link" onClick={() => setShowRule(true)}>How it works</button>
        <button className="link" aria-label="Reset demo data"
          onClick={() => announce('The sample data is back.', resetDemoData)}>Reset</button>
      </div>
      <Modal isOpen={showRule} onClose={() => setShowRule(false)} title="How it works">
        <div className="space-y-3">
          <p>Gains since {since ? shortDay(since) : 'the last close of the previous month'} cover expenses oldest first. If prices fall, fewer expenses may be covered. A loss has to be made up first.</p>
          <p>Green shows how much of an expense the gains would cover. Yellow is what’s left. A tick means the gains would cover the whole expense.</p>
          <p>We use your current shares at made-up weekday prices. This is sample data, on paper only. No shares are sold and no expenses are paid.</p>
        </div>
      </Modal>
    </footer>
  );
};

export default DemoFooter;
