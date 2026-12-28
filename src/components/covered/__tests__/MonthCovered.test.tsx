import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../../App';
import { addExpense, removeExpense, setExpenses } from '../../../store/expensesSlice';
import { updateHolding } from '../../../store/portfolioSlice';
import { resetDemoData, store } from '../../../store/store';

const at = (date: Date) => {
  vi.setSystemTime(date);
  resetDemoData();
  window.history.replaceState(null, '', '/');
  render(<App />);
};
const dec27 = new Date(2026, 11, 27, 10);
const headline = () => within(screen.getByRole('region', { name: 'What stock gains would cover' })).getByRole('heading');
const details = () => fireEvent.click(screen.getByRole('link', { name: 'Holdings' }));
const slider = () => screen.getByRole('slider', { name: 'Day of the month' });
const month = () => screen.getByRole('combobox', { name: 'Month' });
const goToMonth = (value: string) => fireEvent.change(month(), { target: { value } });
const goTo = (day: number) => fireEvent.change(slider(), { target: { value: String(day - 1) } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps each expense in its place through gains, losses and dates before its arrival', () => {
  at(dec27);
  const wall = screen.getByRole('group', { name: 'Expenses, oldest first' });
  const original = Array.from(wall.children);
  expect(original).toHaveLength(16);
  expect(headline()).toHaveTextContent('This month’s stock gains would cover 14 of 16 expenses');
  expect(original[14]).toHaveAccessibleName(/Grocery shopping.*42% covered/);
  expect(original[15]).toHaveAccessibleName(/Lunch takeout.*not covered/);
  expect(original[1]).toHaveTextContent('Groceries');
  expect(original[2]).toHaveTextContent('Transit');
  expect(original[3]).toHaveTextContent('Streaming');

  goTo(21);
  expect(headline()).toHaveTextContent('This month’s stock gains would cover 10 of 13 expenses');
  expect(original[10]).toHaveAccessibleName(/Grocery shopping.*57% covered/);
  expect(wall.querySelectorAll('[data-full]')).toHaveLength(10);
  expect(wall.children).toHaveLength(13);
  expect(within(wall).getAllByRole('img')).toHaveLength(13);
  goTo(22);
  expect(original[10]).toHaveAccessibleName(/Grocery shopping.*covered since Dec 22/);
  goTo(23);
  expect(headline()).toHaveTextContent('This month’s stock gains would cover 12 of 15 expenses');
  goTo(18);
  expect(headline()).toHaveTextContent('This month’s stock gains would cover 9 of 12 expenses');
  goTo(16);
  expect(headline()).toHaveTextContent('This month’s stock gains would cover 11 of 11 expenses');
  goTo(1);
  expect(wall.children).toHaveLength(1);
  goTo(27);
  expect(wall.children[0]).toBe(original[0]);
  expect(wall.children[15]).toHaveAccessibleName(/Lunch takeout/);
});

it('shows the weekday even when weekend prices stay flat', () => {
  at(dec27);
  expect(screen.getByText('Sun Dec 27')).toBeVisible();
  goTo(26);
  expect(screen.getByText('Sat Dec 26')).toBeVisible();
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('Sat Dec 26: stocks +$856.09'));
  goTo(25);
  expect(screen.getByText('Fri Dec 25')).toBeVisible();
  expect(screen.getByText('+$856.09')).toBeVisible();
});

it('says it is a gain on paper, and never that anything was paid', () => {
  at(dec27);
  expect(screen.getByText(/Sample data · Made-up prices/)).toHaveTextContent('Nothing paid or sold');
  expect(screen.getByRole('region', { name: 'What stock gains would cover' })).not.toHaveTextContent(/\bpaid\b/i);
  fireEvent.click(screen.getByRole('button', { name: 'How it works' }));
  expect(screen.getByText(/on paper only/)).toHaveTextContent('No shares are sold and no expenses are paid');
});

it('shows what the portfolio was worth that day and what moved it', () => {
  at(dec27);
  goTo(27);
  details();
  expect(screen.getByText('MSFT +$46.32')).toBeVisible();
  expect(screen.getByText('Latest prices · Dec 25')).toBeVisible();
  expect(screen.getByText('+$58.63')).toBeVisible();
  goTo(17);
  expect(screen.getByText(/^-\$65\.88 \(-0\.\d\d%\)/)).toHaveTextContent('on Dec 17');
  expect(screen.getByText(/^[A-Z]+ -\$\d+\.\d\d$/)).toBeVisible();
  expect(screen.getByRole('link', { name: /Holdings/ })).toHaveAttribute('href', '/#holdings');
});

it('keeps the day when opening and closing the original holdings address', () => {
  at(dec27);
  expect(screen.queryByText('Total Value')).not.toBeInTheDocument();
  goTo(23);
  details();
  expect(window.location.hash).toBe('#holdings');
  expect(screen.getByText('Dec 23 snapshot')).toBeVisible();
  expect(screen.getByText('$145.69')).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Back to expenses' }));
  expect(window.location.hash).toBe('');
  expect(screen.getByRole('link', { name: 'Holdings' })).toHaveFocus();
  expect(screen.queryByText('Total Value')).not.toBeInTheDocument();
  expect(slider()).toHaveAttribute('aria-valuetext', 'Wed Dec 23: stocks +$762.18, spent $907.87, 12 of 15 expenses covered');
});

// A larger position in the stock that fell on Oct 1 puts the portfolio at a loss.
function startWithLoss() {
  at(dec27);
  const stock = store.getState().portfolio.holdings.find(h => h.symbol === 'MSFT')!;
  act(() => { store.dispatch(updateHolding({ ...stock, shares: stock.shares + 100 })); });
  goToMonth('2026-10');
  goTo(1);
}

it('puts a loss in front of the expenses and says how far short the month is', () => {
  startWithLoss();
  expect(headline()).toHaveTextContent('Stocks are down and would cover 0 of 1 expense.');
  expect(slider()).toHaveAttribute('aria-valuetext', 'Thu Oct 1: stocks -$108.05, spent $45.00, 0 of 1 expense covered');
  details();
  expect(screen.getByText(/Your stocks are down/)).toHaveTextContent(/\$\d+\.\d\d since Sep 30/);
  expect(screen.getByText('Still to cover').nextElementSibling).toHaveTextContent('$153.05');
});

it('itemizes a deep loss by stock, and the items add up to it', () => {
  startWithLoss();
  details();
  const cents = (text: string) => Math.round(Number(text.replace(/[^\d.-]/g, '')) * 100);
  const items = within(screen.getByRole('list', { name: 'Change by stock' })).getAllByRole('listitem');
  const total = items.reduce((sum, item) => sum + cents(item.querySelector('b')!.textContent!), 0);
  expect(items).toHaveLength(5);
  expect(-total).toBe(cents(screen.getByText(/Your stocks are down/).querySelector('b')!.textContent!));
});

it('covers nothing without holdings, and says what to do', () => {
  at(dec27);
  details();
  for (const symbol of ['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'NVDA']) {
    fireEvent.click(screen.getByRole('button', { name: `Remove ${symbol}` }));
  }
  expect(headline()).toHaveTextContent('This month’s stock gains would cover 0 of 16 expenses');
  expect(screen.getByText(/You hold no stocks/)).toBeInTheDocument();
});

it('has something to say about a month without expenses', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([])); });
  expect(headline()).toHaveTextContent('No expenses');
  expect(screen.queryByText(/0 of 0/)).toBeNull();
  expect(slider().getAttribute('aria-valuetext')).not.toContain('0 of 0');
  expect(screen.getByRole('link', { name: 'Add an expense' })).toHaveAttribute('href', '/spending?month=2026-12');
});

it('reaches back to an older month once it has an expense', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([{ id: 'x', amount: 5, category: 'food', description: 'Old lunch', date: '2026-07-10' }])); });
  goToMonth('2026-07');
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Fri Jul 31: .* of 1 expense covered/));
});

it.each([
  [2026, 11, 27], [2026, 11, 28], [2026, 11, 30], [2027, 0, 1], [2027, 0, 2], [2027, 0, 20],
])('shows the latest calendar day without motion (%i, month index %i, day %i)', (year, month, day) => {
  at(new Date(year, month, day, 10));
  const date = month ? 'Dec' : 'Jan';
  expect(slider()).toHaveValue(String(day - 1));
  expect(slider().getAttribute('aria-valuetext')).toMatch(new RegExp(`^[A-Z][a-z]{2} ${date} ${day}:`));
});

it('keeps the day when a stock is removed before the date is touched', () => {
  at(dec27);
  details();
  fireEvent.click(screen.getByRole('button', { name: 'Remove AAPL' }));
  expect(slider()).toHaveValue('26');
  expect(screen.getByText('Dec 27 snapshot')).toBeVisible();
  expect(slider().getAttribute('aria-valuetext')).not.toContain('+$856.09');
});

it('enters Holdings on the first phone tap and skips to content without closing it', () => {
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('innerHeight', 844);
  let paint: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { paint = callback; return 1; });
  const scroll = vi.fn();
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = scroll;
  try {
    at(dec27);
    const link = screen.getByRole('link', { name: 'Holdings' });
    fireEvent.pointerDown(link, { pointerType: 'touch' });
    fireEvent.pointerUp(link, { pointerType: 'touch' });
    fireEvent.click(link);
    const holdings = document.getElementById('holdings');
    expect(holdings).toHaveFocus();
    expect(scroll).not.toHaveBeenCalled();
    paint?.(16);
    expect(scroll.mock.contexts).toContain(holdings);
    expect(scroll).toHaveBeenCalledWith({ behavior: 'instant', block: 'start' });
    fireEvent.click(screen.getByRole('link', { name: 'Skip to content' }));
    expect(screen.getByRole('main')).toHaveFocus();
    expect(window.location.hash).toBe('#holdings');
    expect(holdings).toBeInTheDocument();
  } finally {
    HTMLElement.prototype.scrollIntoView = original;
  }
});

it('stays on this month once the visitor has added or deleted something in it', () => {
  at(new Date(2027, 0, 2, 10));
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Sat Jan 2:/));
  act(() => { store.dispatch(addExpense({ amount: 5, category: 'food', description: 'Mine', date: '2027-01-02' })); });
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Sat Jan 2:/));
  act(resetDemoData);
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Sat Jan 2:/));
  act(() => { store.dispatch(removeExpense(store.getState().expenses.expenses[0].id)); });
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Sat Jan 2:/));
});

it('opens the empty month it was asked from on the spending page', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses(store.getState().expenses.expenses.filter(({ date }) => date > '2026-11'))); });
  goToMonth('2026-10');
  expect(headline()).toHaveTextContent('No expenses');
  fireEvent.click(screen.getByRole('link', { name: 'Add an expense' }));
  expect(screen.getByRole('combobox')).toHaveValue('2026-10');
});

it.each([
  [new Date(2026, 11, 31, 10), 'Jan 30'], // the 31st is a Saturday
  [new Date(2024, 11, 31, 10), 'Jan 31'],
])('offers no month without a close before it, on %s', (today, close) => {
  at(today);
  const year = today.getFullYear();
  act(() => {
    store.dispatch(setExpenses(['02', '01'].map((month) => (
      { id: month, amount: 5, category: 'food', description: 'Old lunch', date: `${year}-${month}-10` }))));
  });
  goToMonth(Array.from((month() as HTMLSelectElement).options).at(-1)!.value);
  fireEvent.click(screen.getByRole('button', { name: 'How it works' }));
  expect(screen.getByText(/^Gains since/)).toHaveTextContent(`Gains since ${close}`);
});

it('keeps the chosen date across a visit to Spending', () => {
  at(dec27);
  goToMonth('2026-11');
  goTo(14);
  const snapshot = slider().getAttribute('aria-valuetext');
  expect(snapshot).toMatch(/^Sat Nov 14:/);
  fireEvent.click(screen.getByRole('link', { name: 'Spending' }));
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  expect(slider()).toHaveAttribute('aria-valuetext', snapshot);
});

it('leaves space before the first expense and distinguishes a month without expenses', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([{ id: 'x', amount: 6, category: 'food', description: 'Lunch', date: '2026-12-07' }])); });
  goTo(1);
  expect(headline()).toHaveTextContent('No expenses yet');
  expect(document.querySelector('.paper-wall')).toBeEmptyDOMElement();
  goTo(7);
  expect(document.querySelector('.paper')).toHaveAccessibleName(/Lunch/);
  goToMonth('2026-11');
  expect(headline()).toHaveTextContent('No expenses');
  expect(document.querySelector('.paper')).toBeNull();
  expect(screen.getByRole('link', { name: 'Add an expense' })).toHaveAttribute('href', '/spending?month=2026-11');
});

it('fills three expenses in order and reverses from the visible level without a jump', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const now = vi.spyOn(performance, 'now').mockReturnValue(0);
  let advance: FrameRequestCallback;
  const schedule = vi.fn((callback: FrameRequestCallback) => { advance = callback; return 1; });
  vi.stubGlobal('requestAnimationFrame', schedule);
  const cancel = vi.fn();
  vi.stubGlobal('cancelAnimationFrame', cancel);
  const ticks = () => {
    const count = document.querySelectorAll('.wash[data-full]').length;
    expect(headline()).toHaveTextContent(`This month’s stock gains would cover ${count} of`);
    return count;
  };
  const fills = () => Array.from(document.querySelectorAll<HTMLElement>('.wash'), el => el.style.transform);
  try {
    at(dec27);
    // Take over before testing manual changes of direction.
    goTo(27);
    advance!(300);
    goTo(22);
    advance!(300);
    expect(ticks()).toBe(11);
    now.mockReturnValue(300);
    goTo(25);
    expect(ticks()).toBe(11);
    advance!(340);
    expect(document.querySelector('[data-almost]')).toBeNull();
    advance!(400);
    expect(ticks()).toBe(12);
    advance!(500);
    expect(ticks()).toBe(13);
    const midway = fills();
    now.mockReturnValue(500);
    goTo(22);
    expect(cancel).toHaveBeenCalled();
    expect(fills()).toEqual(midway.slice(0, 14)); // the fifteenth expense has yet to arrive
    advance!(800);
    expect(ticks()).toBe(11);
    now.mockReturnValue(800);
    goTo(25);
    advance!(1100);
    expect(ticks()).toBe(14);
  } finally {
    now.mockRestore();
  }
});
