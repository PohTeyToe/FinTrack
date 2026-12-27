const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Read from the text of a stored day: a chart asks for hundreds of these on every step of a drag

/** "Dec 14" for a YYYY-MM-DD day */
export const shortDay = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1].slice(0, 3)} ${Number(day.slice(8, 10))}`;

/** "December", or "December 2026", for a YYYY-MM month */
export const monthName = (month: string, year = false) =>
  `${MONTHS[Number(month.slice(5, 7)) - 1]}${year ? ` ${month.slice(0, 4)}` : ''}`;
