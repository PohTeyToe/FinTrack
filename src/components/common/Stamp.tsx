import { shortDay } from '../../utils/shortDay';

/** Smallest width at which the date in it can still be read */
export const DATED_STAMP = 96;

/** The rubber stamp on a covered expense, with the day it was covered where there is room */
export const Stamp = ({ since, width = DATED_STAMP }: { since: string; width?: number }) =>
  width >= DATED_STAMP ? (
    <svg className="stamp" viewBox="0 0 150 74" width={width} height={(width * 74) / 150} aria-hidden="true">
      <rect x="4" y="4" width="142" height="66" rx="8" fill="none" stroke="currentColor" strokeWidth="6" />
      <text x="75" y="40" textAnchor="middle" textLength="120" lengthAdjust="spacingAndGlyphs" className="stamp-word">COVERED</text>
      <text x="75" y="61" textAnchor="middle" className="stamp-day">{shortDay(since).toUpperCase()}</text>
    </svg>
  ) : (
    <svg className="stamp is-undated" viewBox="0 0 100 34" width={68} height={23} aria-hidden="true">
      <rect x="2.5" y="2.5" width="95" height="29" rx="6" fill="none" stroke="currentColor" strokeWidth="5" />
      <text x="50" y="25" textAnchor="middle" textLength="80" lengthAdjust="spacingAndGlyphs" className="stamp-word">COVERED</text>
    </svg>
  );
