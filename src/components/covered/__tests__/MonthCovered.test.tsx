import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../../App';
import { addExpense, removeExpense, setExpenses } from '../../../store/expensesSlice';
import { setHoldings } from '../../../store/portfolioSlice';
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
  expect(headline()).toHaveTextContent('Stocks covered 14 of 16 bills');
  goTo(21);
  expect(headline()).toHaveTextContent('Stocks covered 11 of 13 bills');
  expect(slider()).toHaveAttribute('aria-valuetext', 'Dec 21: stocks +$727.68, spent $775.97, 11 of 13 bills covered');
  const supplies = screen.getByRole('button', { name: /Home supplies.*62% covered/ });
  expect(supplies.querySelector('.wash')).toHaveStyle({ transform: `scaleY(${3891 / 6180})` });
  expect(screen.getByRole('button', { name: /Ride share.*not covered/ })).toBeInTheDocument();
  goTo(22);
  expect(supplies).toHaveClass('is-covered');
  expect(supplies).toHaveAccessibleName(/covered since Dec 22/);
  goTo(23);
  expect(headline()).toHaveTextContent('Stocks covered 14 of 15 bills');
  goTo(24);
  expect(supplies).not.toHaveClass('is-covered');
  expect(supplies).toHaveAccessibleName(/83% covered/);
  goTo(27);
  expect(slider()).toHaveAttribute('aria-valuetext', 'Dec 27: stocks +$906.40, spent $927.47, 14 of 16 bills covered');
  expect(screen.getByRole('button', { name: /Grocery shopping.*98% covered/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Lunch takeout.*not covered/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'All bills' }));
  const bill = within(screen.getByRole('dialog')).getByRole('button', { name: /Grocery shopping.*98% covered/ });
  expect(parseFloat(bill.style.getPropertyValue('--filled'))).toBeCloseTo(8936 / 9083 * 100);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  goTo(10);
  expect(headline()).toHaveTextContent('Stocks covered 7 of 7 bills');
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('7 of 7 bills covered'));
  goTo(14);
  expect(headline()).toHaveTextContent('Stocks covered 2 of 10 bills');
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('2 of 10 bills covered'));
  fireEvent.click(screen.getByRole('button', { name: '+6 open' }));
  const list = within(screen.getByRole('dialog'));
  expect(list.getByRole('button', { name: /Electric bill.*Open/ })).toBeInTheDocument();
  fireEvent.click(list.getByRole('button', { name: /Home supplies.*Still to come/ }));
  expect(screen.getByRole('button', { name: /Clear selected bill/ })).toHaveTextContent('Still to come');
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
  expect(screen.getByRole('link', { name: '5 holdings' })).toHaveFocus();
  expect(screen.queryByText('Total Value')).not.toBeInTheDocument();
  expect(slider()).toHaveAttribute('aria-valuetext', 'Dec 23: stocks +$862.00, spent $907.87, 14 of 15 bills covered');
});

it('puts a loss in front of the expenses and says how far short the month is', () => {
  at(dec27);
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  fireEvent.click(earlier);
  fireEvent.click(earlier);
  expect(earlier).toBeDisabled();
  expect(slider()).toHaveAttribute('aria-valuetext', 'Oct 31: stocks -$126.48, spent $970.47, 0 of 18 bills covered');
  details();
  expect(screen.getByText(/Your stocks are down/)).toHaveTextContent(/\$\d+\.\d\d since Sep 30/);
  expect(screen.getByText(/^\$1,\d+\.\d\d to cover all bills$/)).toBeInTheDocument();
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
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  for (let i = 0; i < 5; i++) fireEvent.click(earlier);
  expect(earlier).toBeDisabled();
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

it('finishes the introduction on today and skips it on return from Spending', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  at(dec27);
  expect(slider()).toHaveValue('23');
  act(() => vi.advanceTimersByTime(300));
  expect(slider()).toHaveValue('24');
  act(() => vi.advanceTimersByTime(300));
  act(() => vi.advanceTimersByTime(300));
  expect(slider()).toHaveValue('26');
  fireEvent.click(screen.getByRole('link', { name: 'Spending' }));
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  expect(slider()).toHaveValue('26');
});

it('hands the date to the first touch and leaves it there', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  at(dec27);
  const day = slider().getAttribute('aria-valuetext');
  fireEvent.pointerDown(document.querySelector('.grip')!, { pointerType: 'touch', pointerId: 3, isPrimary: true });
  act(() => vi.advanceTimersByTime(2000));
  expect(slider()).toHaveAttribute('aria-valuetext', day);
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
    const link = screen.getByRole('link', { name: '5 holdings' });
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

it('returns focus to a chosen bill when its readout is cleared', () => {
  at(dec27);
  const grocery = screen.getByRole('button', { name: /Grocery shopping.*98% covered/ });
  fireEvent.click(grocery);
  const clear = screen.getByRole('button', { name: /Clear selected bill/ });
  clear.focus();
  fireEvent.click(clear);
  expect(grocery).toHaveFocus();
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
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  fireEvent.click(earlier);
  fireEvent.click(earlier);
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
  const earlier = screen.getByRole('button', { name: 'Earlier month' });
  while (!(earlier as HTMLButtonElement).disabled) fireEvent.click(earlier);
  fireEvent.click(screen.getByRole('button', { name: 'How it works' }));
  expect(screen.getByText(/^Gains since/)).toHaveTextContent(`Gains since ${close}`);
});

it('keeps the chosen date across a visit to Spending', () => {
  at(dec27);
  fireEvent.click(screen.getByRole('button', { name: 'Earlier month' }));
  goTo(14);
  const snapshot = slider().getAttribute('aria-valuetext');
  expect(snapshot).toMatch(/^Nov 14:/);
  fireEvent.click(screen.getByRole('link', { name: 'Spending' }));
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  expect(slider()).toHaveAttribute('aria-valuetext', snapshot);
});

const hold = (paper: Element) => {
  vi.spyOn(document.querySelector('.time-track')!, 'getBoundingClientRect')
    .mockReturnValue({ left: 40, width: 260 } as DOMRect);
  const send = (type: string, dx: number, dy = 0) => fireEvent(paper, new PointerEvent(type, {
    pointerType: 'touch', isPrimary: true, pointerId: 7, bubbles: true, clientX: 120 + dx, clientY: 305 + dy,
  }));
  send('pointerdown', 0);
  return send;
};

it('holds the same grocery bill through slot changes and days before it arrived', () => {
  at(dec27);
  const grocery = screen.getByRole('button', { name: /Grocery shopping.*98%/ });
  const send = hold(grocery);
  for (const dx of [-8, -16, -32, -60, -100, -32, -16, -60]) {
    send('pointermove', dx);
    expect(grocery).toHaveAttribute('data-held');
    expect(grocery.style.transform).toContain(`translate3d(${dx}px,0px,0)`);
    expect(slider()).toHaveValue(String(Math.round(26 + dx / 10)));
  }
  expect(grocery).toHaveTextContent('Still to come');
  send('pointerup', -60);
  expect(grocery).not.toHaveAttribute('data-held');
  expect(grocery).toHaveAttribute('data-dropping');
  expect(grocery.style.transform).toBe('');
  expect(grocery).toHaveAttribute('data-slot', '2');
});

it('stamps a held bill and lifts the stamp on reversal before releasing it onto the pile', () => {
  at(dec27);
  goTo(14);
  const bill = document.querySelector<HTMLElement>('.paper[data-slot="0"]')!;
  const send = hold(bill);
  send('pointermove', 30);
  expect(bill).toHaveClass('is-covered');
  expect(bill).toHaveAttribute('data-held');
  send('pointermove', 0);
  expect(bill).not.toHaveClass('is-covered');
  expect(bill).toHaveAttribute('data-held');
  send('pointermove', 90);
  send('pointerup', 90);
  expect(bill).not.toHaveAttribute('data-held');
  expect(bill).toHaveClass('is-covered');
});

it('keeps the held sheet mounted outside a long list window and before its first bill', () => {
  at(dec27);
  const bills = Array.from({ length: 50 }, (_, i) => ({
    id: String(i), description: `Lunch ${i}`, category: 'food' as const, date: '2026-12-14', amount: 20,
  }));
  act(() => { store.dispatch(setExpenses(bills)); });
  const bill = document.querySelector<HTMLElement>('.paper[data-slot="0"]')!;
  const send = hold(bill);
  send('pointermove', -160);
  expect(headline()).toHaveTextContent('No bills yet');
  expect(bill).toBeInTheDocument();
  expect(bill).toHaveAttribute('data-held');
  expect(bill).toHaveTextContent('Still to come');
  send('pointermove', 0);
  expect(bill).toHaveAttribute('data-slot', '0');
  send('pointerup', 0);
  expect(bill).not.toHaveAttribute('data-held');
});

it('does not keep a preview date when a thumb turns a press into a scroll', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  at(dec27);
  expect(slider()).toHaveValue('23');
  const bill = document.querySelector('.paper[data-slot="0"]')!;
  const send = hold(bill);
  send('pointermove', -10, -50);
  send('pointercancel', -20, -70);
  act(() => vi.advanceTimersByTime(1500));
  expect(bill).not.toHaveAttribute('data-held');
  expect(slider()).toHaveValue('26');
});

it('keeps the live region silent while rolling to today', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  at(dec27);
  const apple = store.getState().portfolio.holdings.filter(h => h.symbol === 'AAPL');
  act(() => { store.dispatch(setHoldings(apple)); });
  const reading = document.querySelector('.reading');
  expect(reading).toHaveTextContent('to cover all bills');
  expect(reading).toHaveAttribute('aria-live', 'off');
  for (let i = 0; i < 4; i++) act(() => vi.advanceTimersByTime(300));
  expect(reading).toHaveAttribute('aria-live', 'polite');
});
