import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../../App';
import { addExpense, removeExpense, setExpenses } from '../../../store/expensesSlice';
import { resetDemoData, store } from '../../../store/store';

const at = (date: Date) => {
  vi.setSystemTime(date);
  resetDemoData();
  window.history.replaceState(null, '', '/');
  render(<App />);
};
const dec27 = new Date(2026, 11, 27, 10);
const headline = () => within(screen.getByRole('region', { name: 'What your stocks covered' })).getByRole('heading');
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

it('shows the top of the pile, the oldest open bill and the next one through a gain and loss', () => {
  at(dec27);
  expect(headline()).toHaveTextContent('Stocks covered 14 of 16 bills');
  expect(screen.getByRole('img', { name: /Grocery shopping.*98% covered/ })).toHaveAttribute('data-slot', '0');
  expect(screen.getByRole('img', { name: /Lunch takeout.*not covered/ })).toHaveAttribute('data-slot', '1');
  goTo(21);
  expect(headline()).toHaveTextContent('Stocks covered 11 of 13 bills');
  const supplies = screen.getByRole('img', { name: /Home supplies.*62% covered/ });
  expect(supplies.querySelector('.wash')).toHaveStyle({ transform: `scaleY(${3891 / 6180})` });
  expect(screen.getByRole('img', { name: /Ride share.*not covered/ })).toBeVisible();
  goTo(22);
  expect(screen.getByRole('img', { name: /Home supplies.*covered since Dec 22/ })).toHaveAttribute('data-slot', '-1');
  goTo(23);
  expect(headline()).toHaveTextContent('Stocks covered 14 of 15 bills');
  expect(screen.getAllByRole('img')).toHaveLength(2);
  goTo(24);
  expect(screen.getByRole('img', { name: /Home supplies.*83% covered/ })).toHaveAttribute('data-slot', '0');
  goTo(10);
  expect(headline()).toHaveTextContent('Stocks covered 7 of 7 bills');
  expect(screen.getAllByRole('img')).toHaveLength(1);
  goTo(1);
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('1 of 1 bill covered'));
});

it('says it is a gain on paper, and never that anything was paid', () => {
  at(dec27);
  expect(screen.getByText(/On paper only/)).toHaveTextContent('Nothing sold');
  expect(document.body.innerHTML).not.toMatch(/\bpaid\b/i);
});

it('shows what the portfolio was worth that day and what moved it', () => {
  at(dec27);
  goTo(27);
  details();
  expect(screen.getByText('NVDA +$128.50')).toBeVisible();
  expect(screen.getByText('Latest prices · Dec 25')).toBeVisible();
  expect(screen.getByText('+$166.22')).toBeVisible();
  goTo(14);
  expect(screen.getByText(/^-\$1\d\d\.\d\d \(-1\.\d\d%\)/)).toHaveTextContent('on Dec 14');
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
  expect(screen.getByText('$45.87')).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Back to bills' }));
  expect(window.location.hash).toBe('');
  expect(screen.getByRole('link', { name: 'Holdings' })).toHaveFocus();
  expect(screen.queryByText('Total Value')).not.toBeInTheDocument();
  expect(slider()).toHaveAttribute('aria-valuetext', 'Dec 23: stocks +$862.00, spent $907.87, 14 of 15 bills covered');
});

it('puts a loss in front of the expenses and says how far short the month is', () => {
  at(dec27);
  goToMonth('2026-10');
  expect(slider()).toHaveAttribute('aria-valuetext', 'Oct 31: stocks -$126.48, spent $970.47, 0 of 18 bills covered');
  details();
  expect(screen.getByText(/Your stocks are down/)).toHaveTextContent(/\$\d+\.\d\d since Sep 30/);
  expect(screen.getByText('Still to cover').nextElementSibling).toHaveTextContent('$1,096.95');
});

it('itemizes a deep loss by stock, and the items add up to it', () => {
  at(dec27);
  goToMonth('2026-10');
  goTo(20);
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
  expect(headline()).toHaveTextContent('Stocks covered 0 of 16 bills');
  expect(screen.getByText(/You hold no stocks/)).toBeInTheDocument();
});

it('has something to say about a month without expenses', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([])); });
  expect(headline()).toHaveTextContent('No bills');
  expect(screen.queryByText(/0 of 0/)).toBeNull();
  expect(slider().getAttribute('aria-valuetext')).not.toContain('0 of 0');
  expect(screen.getByRole('link', { name: 'Add a bill' })).toHaveAttribute('href', '/spending?month=2026-12');
});

it('reaches back to an older month once it has an expense', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([{ id: 'x', amount: 5, category: 'food', description: 'Old lunch', date: '2026-07-10' }])); });
  goToMonth('2026-07');
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jul 31: .* of 1 bill covered/));
});

it.each([
  [2026, 11, 27], [2026, 11, 28], [2026, 11, 30], [2027, 0, 1], [2027, 0, 2], [2027, 0, 20],
])('opens on the latest calendar day (%i, month index %i, day %i)', (year, month, day) => {
  at(new Date(year, month, day, 10));
  const date = month ? 'Dec' : 'Jan';
  expect(slider()).toHaveValue(String(day - 1));
  expect(slider().getAttribute('aria-valuetext')).toMatch(new RegExp(`^${date} ${day}:`));
});

it('keeps the day when a stock is removed before the date is touched', () => {
  at(dec27);
  details();
  fireEvent.click(screen.getByRole('button', { name: 'Remove AAPL' }));
  expect(slider()).toHaveValue('26');
  expect(screen.getByText('Dec 27 snapshot')).toBeVisible();
  expect(slider().getAttribute('aria-valuetext')).not.toContain('+$906.40');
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
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 2:/));
  act(() => { store.dispatch(addExpense({ amount: 5, category: 'food', description: 'Mine', date: '2027-01-02' })); });
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 2:/));
  act(resetDemoData);
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 2:/));
  act(() => { store.dispatch(removeExpense(store.getState().expenses.expenses[0].id)); });
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 2:/));
});

it('opens the empty month it was asked from on the spending page', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses(store.getState().expenses.expenses.filter(({ date }) => date > '2026-11'))); });
  goToMonth('2026-10');
  expect(headline()).toHaveTextContent('No bills');
  fireEvent.click(screen.getByRole('link', { name: 'Add a bill' }));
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
  expect(snapshot).toMatch(/^Nov 14:/);
  fireEvent.click(screen.getByRole('link', { name: 'Spending' }));
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  expect(slider()).toHaveAttribute('aria-valuetext', snapshot);
});

it('finishes each handoff before moving the next bill and discards unfinished work on a jump', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  const wall = () => document.querySelector('.paper-wall')!;
  const moving = () => document.querySelector('[data-place="0"]')!;
  const finish = () => {
    // React uses the prefixed event in jsdom, where AnimationEvent isn't available.
    const type = 'AnimationEvent' in window ? 'animationend' : 'webkitAnimationEnd';
    const end = new Event(type, { bubbles: true });
    Object.defineProperty(end, 'animationName', { value: 'to-stack' });
    fireEvent(moving(), end);
  };
  try {
    at(dec27);
    expect(wall()).not.toHaveAttribute('data-turn');
    goTo(24);
    clock.mockReturnValue(3000);
    goTo(25);
    expect(wall()).toHaveAttribute('data-turn', 'cover');
    for (const name of ['Home supplies', 'Ride share', 'Water bill']) {
      expect(moving()).toHaveTextContent(name);
      expect(wall().querySelectorAll('.paper').length).toBeLessThanOrEqual(3);
      if (name !== 'Water bill') {
        expect(wall().querySelector('[data-place="1"] .wash')).toHaveStyle({ transform: 'scaleY(0)' });
      }
      finish();
    }
    expect(wall()).not.toHaveAttribute('data-turn');
    expect(moving()).toHaveTextContent('Grocery shopping');
    clock.mockReturnValue(6000);
    goTo(24);
    expect(wall()).toHaveAttribute('data-turn', 'uncover');
    expect(moving()).toHaveTextContent('Water bill');
    finish();
    expect(moving()).toHaveTextContent('Ride share');
    clock.mockReturnValue(6040);
    goTo(23);
    expect(wall()).not.toHaveAttribute('data-turn');
    expect(moving()).toHaveTextContent('Grocery shopping');
    expect(headline()).toHaveTextContent('14 of 15 bills');

    // Briefly stop on Dec 24 in a steady pull. The next day has three changes.
    clock.mockReturnValue(6840);
    goTo(24);
    finish();
    clock.mockReturnValue(9400);
    goTo(23);
    expect(moving()).toHaveTextContent('Water bill');
    finish();
    expect(wall()).not.toHaveAttribute('data-turn');
  } finally {
    clock.mockRestore();
  }
});

it('omits future bills and shows no stale transfers on a change of month', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  at(dec27);
  goTo(26);
  goToMonth('2026-11');
  expect(document.querySelector('[data-turn]')).toBeNull();
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Nov 30:/));
  goToMonth('2026-12');
  goTo(21);
  expect(document.querySelector('.paper-wall')).not.toHaveTextContent('Water bill');
});
