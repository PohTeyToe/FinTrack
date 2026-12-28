import { memo } from 'react';

/** The same single ink impression on the desk and in the expense list. */
export const Stamp = memo(() => (
  <svg viewBox="0 0 206 62" className="stamp" aria-hidden="true">
    <rect x="3" y="3" width="200" height="56" rx="6" fill="none" stroke="currentColor" strokeWidth="6" />
    <text x="103" y="46" textAnchor="middle" textLength="180" lengthAdjust="spacingAndGlyphs" fill="currentColor" fontSize="43" fontWeight="900">COVERED</text>
  </svg>
));
