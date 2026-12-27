import { CATEGORY_CONFIG, ExpenseCategory } from '../../types';

// Each kind of expense is the piece of paper it would leave in your pocket
const SHAPES: Record<ExpenseCategory, JSX.Element> = {
  // till receipt
  food: <path d="M4 2h16v18l-2.7-2.2-2.6 2.2-2.7-2.2L9.3 20l-2.6-2.2L4 20z" />,
  // punched ticket
  transport: <path fillRule="evenodd" d="M4 5h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V7a2 2 0 012-2zm2.6 9a2 2 0 100-4 2 2 0 000 4z" />,
  // admission stub
  entertainment: <path d="M2 5h20v4.5a2.5 2.5 0 000 5V19H2v-4.5a2.5 2.5 0 000-5z" />,
  // statement with a tear-off slip
  bills: <path d="M4 2h16v11H4zm0 13h16v7H4z" />,
  // price tag
  other: <path fillRule="evenodd" d="M8 2h8l4 5v15H4V7zm4 7a2 2 0 100-4 2 2 0 000 4z" />,
};

const Slip = ({ category, className = 'w-6 h-6' }: { category: ExpenseCategory; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
    fill={CATEGORY_CONFIG[category].color}
    stroke="#1a1446"
    strokeWidth={1.25}
    strokeLinejoin="round"
  >
    {SHAPES[category]}
  </svg>
);

export default Slip;
