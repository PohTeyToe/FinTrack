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
const details = () => fireEvent.click(screen.getByRole('link', { name: '5 holdings' }));
const slider = () => screen.getByRole('slider', { name: 'Day of the month' });
const goTo = (day: number) => fireEvent.change(slider(), { target: { value: String(day - 1) } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('answers a drag with what was covered by that day', () => {
  at(dec27);
  expect(headline()).toHaveTextContent('2 bills open');
  expect(slider()).toHaveAttribute('aria-valuetext', 'Dec 21: stocks +$727.68, spent $775.97, 11 of 13 expenses covered');
  const supplies = screen.getByRole('button', { name: /Home supplies.*62% covered/ });
  expect(supplies.querySelector('.wash')).toHaveStyle({ transform: `scaleY(${3891 / 6180})` });
  expect(screen.getByRole('button', { name: /Ride share.*not covered/ })).toBeInTheDocument();
  goTo(22);
  expect(supplies).toHaveClass('is-covered');
  expect(supplies).toHaveAccessibleName(/covered since Dec 22/);
  goTo(23);
  expect(headline()).toHaveTextContent('1 bill open');
  goTo(24);
  expect(supplies).not.toHaveClass('is-covered');
  expect(supplies).toHaveAccessibleName(/83% covered/);
  goTo(27);
  expect(slider()).toHaveAttribute('aria-valuetext', 'Dec 27: stocks +$906.40, spent $927.47, 14 of 16 expenses covered');
  expect(screen.getByRole('button', { name: /Grocery shopping.*98% covered/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Lunch takeout.*not covered/ })).toBeInTheDocument();
  goTo(10);
  expect(headline()).toHaveTextContent('All covered');
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('7 of 7 expenses covered'));
  goTo(14);
  expect(headline()).toHaveTextContent('8 bills open');
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('2 of 10 expenses covered'));
  fireEvent.click(screen.getByRole('button', { name: '+6 more' }));
  const list = within(screen.getByRole('dialog'));
  expect(list.getByRole('button', { name: /Electric bill.*Open/ })).toBeInTheDocument();
  fireEvent.click(list.getByRole('button', { name: /Home supplies.*Still to come/ }));
  expect(screen.getByRole('button', { name: /Clear selected bill/ })).toHaveTextContent('Still to come');
  goTo(1);
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('1 of 1 expense covered'));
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
  expect(screen.getByText(/\+\$166\.22 \(\+1\.15%\)/)).toHaveTextContent('on Dec 25');
  goTo(14);
  expect(screen.getByText(/^-\$1\d\d\.\d\d \(-1\.\d\d%\)/)).toHaveTextContent('on Dec 14');
  expect(screen.getByText(/^[A-Z]+ -\$\d+\.\d\d$/)).toBeVisible();
  expect(screen.getByRole('link', { name: /5 holdings/ })).toHaveAttribute('href', '/#holdings');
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
  expect(screen.queryByText('Total Value')).not.toBeInTheDocument();
  expect(slider()).toHaveAttribute('aria-valuetext', 'Dec 23: stocks +$862.00, spent $907.87, 14 of 15 expenses covered');
});

it('puts a loss in front of the expenses and says how far short the month is', () => {
  at(dec27);
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  fireEvent.click(earlier);
  fireEvent.click(earlier);
  expect(earlier).toBeDisabled();
  expect(slider()).toHaveAttribute('aria-valuetext', 'Oct 31: stocks -$126.48, spent $970.47, 0 of 18 expenses covered');
  details();
  expect(screen.getByText(/Your stocks are down/)).toHaveTextContent(/\$\d+\.\d\d since Sep 30/);
  expect(screen.getByText(/^\$1,\d+\.\d\d to go$/)).toBeInTheDocument();
});

it('itemizes a deep loss by stock, and the items add up to it', () => {
  at(dec27);
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  fireEvent.click(earlier);
  fireEvent.click(earlier);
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
  expect(headline()).toHaveTextContent('16 bills open');
  expect(screen.getByText(/You hold no stocks/)).toBeInTheDocument();
});

it('has something to say about a month without expenses', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([])); });
  expect(headline()).toHaveTextContent('No bills');
  expect(screen.getByRole('link', { name: 'Add an expense' })).toHaveAttribute('href', '/spending?month=2026-12');
});

it('reaches back to an older month once it has an expense', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([{ id: 'x', amount: 5, category: 'food', description: 'Old lunch', date: '2026-07-10' }])); });
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  for (let i = 0; i < 5; i++) fireEvent.click(earlier);
  expect(earlier).toBeDisabled();
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jul 31: .* of 1 expense covered/));
});

it('opens on the month before while a new one has hardly begun, and comes back with the data', () => {
  at(new Date(2027, 0, 2, 10));
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Dec /));
});

it('stays on this month once the visitor has added or deleted something in it', () => {
  at(new Date(2027, 0, 2, 10));
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Dec /));
  act(() => { store.dispatch(addExpense({ amount: 5, category: 'food', description: 'Mine', date: '2027-01-02' })); });
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 2:/));
  act(resetDemoData);
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Dec /));
  act(() => { store.dispatch(removeExpense(store.getState().expenses.expenses[0].id)); });
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 2:/));
});

it('opens the empty month it was asked from on the spending page', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses(store.getState().expenses.expenses.filter(({ date }) => date > '2026-11'))); });
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  fireEvent.click(earlier);
  fireEvent.click(earlier);
  expect(headline()).toHaveTextContent('No bills');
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
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  while (!(earlier as HTMLButtonElement).disabled) fireEvent.click(earlier);
  fireEvent.click(screen.getByRole('button', { name: 'How it works' }));
  expect(screen.getByText(/^Gains since/)).toHaveTextContent(`Gains since ${close}`);
});
