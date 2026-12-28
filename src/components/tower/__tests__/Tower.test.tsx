import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../../App';
import { setExpenses } from '../../../store/expensesSlice';
import { updateHolding } from '../../../store/portfolioSlice';
import { books, resetDemoData, store } from '../../../store/store';

const at = (date: Date, path = '/') => {
  vi.setSystemTime(date);
  resetDemoData();
  window.history.replaceState(null, '', path);
  return render(<App />);
};
const dec27 = new Date(2026, 11, 27, 10);
const slider = () => screen.getByRole('slider', { name: 'Day of the month' });
const value = () => slider().getAttribute('aria-valuetext');
const month = () => screen.getByRole('combobox', { name: 'Month' });
const goToMonth = (name: string) => fireEvent.change(month(), { target: { value: name } });
const goTo = (day: number) => fireEvent.change(slider(), { target: { value: String(day - 1) } });
const page = () => screen.getByRole('region', { name: 'What your stocks paid for' });
const said = () => page().querySelector('.tower-say')!.textContent;
const bill = (name: RegExp) => within(screen.getByRole('list', { name: 'Expenses, oldest first' })).getByRole('button', { name });
const stock = (name: RegExp) => within(screen.getByRole('list', { name: 'Your stocks' })).getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
const back = async () => {
  await act(async () => {
    const popped = new Promise<void>((resolve) => window.addEventListener('popstate', () => resolve(), { once: true }));
    window.history.back();
    await popped;
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('scrollTo', vi.fn());
  books.turnTo('mine'); resetDemoData(); books.turnTo('example');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('says who paid what on any day, gains and losses included', () => {
  at(dec27);
  expect(value()).toBe('Sun Dec 27: stocks +$856.09, spent $927.47, 14 of 16 expenses paid');
  expect(bill(/^Internet bill/)).toHaveTextContent('Internet bill, Dec 8, $74.50: paid by Microsoft $74.50');
  expect(bill(/^Lunch takeout/)).toHaveTextContent('not paid');
  goTo(21);
  expect(value()).toBe('Mon Dec 21: stocks +$660.48, spent $775.97, 10 of 13 expenses paid');
  goTo(16);
  expect(value()).toContain('11 of 11 expenses paid');
  expect(said()).toBe('Everything so far is paid.');
  goToMonth('2026-10');
  expect(value()).toBe('Sat Oct 31: stocks +$750.62, spent $970.47, 12 of 18 expenses paid');
  expect(said()).toBe('$219.85 is still open.');
});

it('has to make up a loss before anything is paid', () => {
  at(dec27);
  const msft = store.getState().portfolio.holdings.find((h) => h.symbol === 'MSFT')!;
  act(() => { store.dispatch(updateHolding({ ...msft, shares: msft.shares + 100 })); });
  goToMonth('2026-10');
  goTo(1);
  expect(value()).toBe('Thu Oct 1: stocks -$108.05, spent $45.00, 0 of 1 expense paid');
  expect(said()).toBe('$153.05 is still open.');
  fireEvent.click(screen.getByRole('link', { name: 'Holdings' }));
  expect(screen.getByText('Still to cover').nextElementSibling).toHaveTextContent('$153.05');
});

it('says the prices are made up and nothing is sold', () => {
  at(dec27);
  expect(screen.getByText('Made-up prices. Nothing is sold.')).toBeVisible();
  click('How it works');
  expect(screen.getByText(/on paper only/)).toHaveTextContent('No shares are sold and no bills are paid');
});

it('lets the keyboard add shares, take a stock out and put it back', () => {
  at(dec27);
  fireEvent.keyDown(stock(/^Microsoft/), { key: 'Delete' });
  expect(stock(/^Microsoft/)).toHaveTextContent('taken out');
  expect(said()).toBe('Without Microsoft: $380.50 open.');
  fireEvent.keyDown(stock(/^Microsoft/), { key: 'Delete' });
  fireEvent.keyDown(stock(/^Apple/), { key: 'ArrowUp' });
  expect(stock(/^Apple/)).toHaveTextContent('Apple, 16 shares');
  // Trying something changes nothing you hold
  expect(store.getState().portfolio.holdings[0].shares).toBe(15);
});

it('opens a bill, answers while its amount is typed, keeps it and can undo it', () => {
  at(dec27);
  const groceries = bill(/^Grocery shopping, Dec 23/);
  groceries.focus();
  fireEvent.click(groceries);
  const card = within(screen.getByRole('dialog', { name: 'Grocery shopping' }));
  expect(card.getByRole('list', { name: 'Who paid' })).toHaveTextContent('Nvidia$39.05Not paid$51.78');
  expect(card.getByText('Not paid in full on Dec 27')).toBeVisible();
  const amount = card.getByRole('textbox', { name: 'Amount' });
  fireEvent.change(amount, { target: { value: '30' } });
  expect(value()).toContain('spent $866.64');
  expect(store.getState().expenses.expenses.find((e) => e.id === 'sample-0-23')!.amount).toBe(90.83);
  fireEvent.blur(amount);
  expect(store.getState().expenses.expenses.find((e) => e.id === 'sample-0-23')!.amount).toBe(30);
  expect(card.getByText('Paid in full since Dec 25')).toBeVisible();
  fireEvent.keyDown(amount, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(bill(/^Grocery shopping, Dec 23/)).toHaveFocus();
  click('Undo');
  expect(value()).toContain('spent $927.47');
});

it.each(['', '0', '-4', 'abc', '100000.01'])('does not keep %j as an amount', (text) => {
  at(dec27);
  fireEvent.click(bill(/^Coffee shop/));
  const amount = screen.getByRole('textbox', { name: 'Amount' });
  fireEvent.change(amount, { target: { value: text } });
  fireEvent.blur(amount);
  expect(amount).toHaveValue('5.95');
  expect(value()).toContain('spent $927.47');
});

it('opens a stock with its month, its shares and everything it paid for', () => {
  at(dec27);
  fireEvent.click(stock(/^Microsoft/));
  const card = within(screen.getByRole('dialog', { name: 'Microsoft' }));
  expect(card.getByText('+$309.12')).toBeVisible();
  const paid = [...card.getByText('Paid').closest('p')!.querySelectorAll('span b')].map((b) => Number(b.textContent!.slice(1)));
  expect(paid.reduce((sum, n) => sum + n, 0)).toBeCloseTo(309.12, 2);
  fireEvent.click(card.getByRole('button', { name: 'More, Shares' }));
  expect(store.getState().portfolio.holdings.find((h) => h.symbol === 'MSFT')!.shares).toBe(13);
  fireEvent.click(card.getByRole('button', { name: 'Remove' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('button', { name: /^Microsoft/ })).toBeNull();
});

it('becomes your own page with the first bill, keeps it over a new start, and leaves the example alone', () => {
  at(dec27);
  const example = store.getState().expenses.expenses;
  fireEvent.click(document.querySelectorAll('.tower-add')[1]);
  // It says what happens to the example before anything happens
  expect(within(screen.getByRole('dialog', { name: 'Your first bill' })).getByText(/The example steps aside and stays/)).toBeVisible();
  click('Rent');
  type('Amount in $', '12900');
  click('Start my page with it');
  expect(value()).toBe('Sun Dec 27: stocks $0.00, spent $12,900.00, 0 of 1 expense paid');
  expect(said()).toBe('Your December. Now add a stock that pays for it.');
  // The form is gone, and the one thing to press is marked
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelectorAll('[data-next]')).toHaveLength(1);
  expect(document.querySelector('[data-next]')).toHaveTextContent('Stock');
  fireEvent.click(document.querySelectorAll('.tower-add')[0]);
  fireEvent.click(within(screen.getByRole('group', { name: 'Stocks' })).getByRole('button', { name: 'Nvidia' }));
  type('Shares', '100');
  click('Put it on the stack');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelector('[data-next]')).toBeNull();
  expect(said()).toMatch(/^Your December: \$[\d,.]+ is still open\.$/);
  expect(bill(/^Rent/)).toHaveTextContent('$2,693.00 paid by Nvidia $2,693.00');
  expect(store.getState().expenses.expenses).toMatchObject([{ description: 'Rent', amount: 12900, category: 'bills', date: '2026-12-27' }]);

  cleanup();
  render(<App />);
  expect(bill(/^Rent/)).toBeInTheDocument();
  click('See the example');
  expect(store.getState().expenses.expenses).toEqual(example);
  expect(value()).toContain('spent $927.47');
  click('See yours');
  expect(value()).toContain('spent $12,900.00');
});

it('does not carry what was tried on the example over to your own shares', () => {
  at(dec27);
  fireEvent.keyDown(stock(/^Nvidia/), { key: 'ArrowUp' });
  fireEvent.keyDown(stock(/^Apple/), { key: 'Delete' });
  for (const name of ['Nvidia', 'Apple']) {
    fireEvent.click(document.querySelectorAll('.tower-add')[0]);
    fireEvent.click(within(screen.getByRole('group', { name: 'Stocks' })).getByRole('button', { name }));
    type('Shares', '60');
    click(/Start my page|Put it on the stack/);
  }
  expect(stock(/^Nvidia/)).toHaveTextContent('Nvidia, 60 shares, +$1,615.80');
  expect(stock(/^Apple/)).toHaveTextContent('Apple, 60 shares, +$');
});

it('takes the first own bill back together with the page it opened', () => {
  at(dec27);
  fireEvent.click(document.querySelectorAll('.tower-add')[1]);
  type('What for', 'Gym'); type('Amount in $', '30');
  click('Start my page with it');
  expect(screen.getByRole('status')).toHaveTextContent('Added Gym, $30.00. The example is kept.');
  click('Undo');
  expect(books.open()).toBe('example');
  expect(value()).toContain('spent $927.47');
  expect(screen.queryByRole('button', { name: 'See yours' })).toBeNull();
});

it('keeps the day through Holdings, Spending and Back', async () => {
  at(dec27);
  goToMonth('2026-11');
  goTo(14);
  const day = value();
  expect(day).toMatch(/^Sat Nov 14:/);
  fireEvent.click(screen.getByRole('link', { name: 'Holdings' }));
  expect(screen.getByText('Nov 14 snapshot')).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Back to the towers' }));
  expect(screen.getByRole('link', { name: 'Holdings' })).toHaveFocus();
  expect(screen.queryByText('Total Value')).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: 'Spending' }));
  await back();
  expect(value()).toBe(day);
});

it('shows what the portfolio was worth that day and what moved it', () => {
  at(dec27);
  goTo(17);
  fireEvent.click(screen.getByRole('link', { name: 'Holdings' }));
  expect(screen.getByText(/^-\$65\.88 \(-0\.\d\d%\)/)).toHaveTextContent('on Dec 17');
  expect(screen.getByText('AAPL -$38.55')).toBeVisible();
  expect(screen.getByText('Latest prices · Dec 25')).toBeVisible();
});

it('opens Holdings on the latest day when nothing was chosen', () => {
  at(dec27, '/#holdings');
  expect(screen.getByText('Dec 27 snapshot')).toBeVisible();
  expect(document.getElementById('holdings')).toHaveFocus();
  fireEvent.click(screen.getByRole('link', { name: 'Skip to content' }));
  expect(screen.getByRole('main')).toHaveFocus();
  expect(window.location.hash).toBe('#holdings');
});

it('says what to do without stocks and without bills', () => {
  at(dec27);
  fireEvent.click(screen.getByRole('link', { name: 'Holdings' }));
  for (const symbol of ['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'NVDA']) click(`Remove ${symbol}`);
  expect(said()).toBe('Now add a stock that pays for it.');
  expect(value()).toContain('0 of 16 expenses paid');
  act(() => { store.dispatch(setExpenses([])); });
  expect(said()).toBe('It starts with a bill.');
});

it('reaches back to an older month once it has a bill', () => {
  at(dec27);
  act(() => { store.dispatch(setExpenses([{ id: 'x', amount: 5, category: 'food', description: 'Old lunch', date: '2026-07-10' }])); });
  goToMonth('2026-07');
  expect(value()).toMatch(/^Fri Jul 31: .* of 1 expense paid/);
});

it('begins with the month before while this one has hardly begun', () => {
  at(new Date(2027, 0, 3, 10));
  expect(value()).toBe('Thu Dec 31: stocks +$937.26, spent $927.47, 16 of 16 expenses paid');
  goToMonth('2027-01');
  expect(value()).toMatch(/^Sun Jan 3:/);
});

it.each([
  [new Date(2026, 11, 31, 10), 'Jan 30'], // the 31st is a Saturday
  [new Date(2024, 11, 31, 10), 'Jan 31'],
])('offers no month without a close before it, on %s', (today, close) => {
  at(today);
  act(() => {
    store.dispatch(setExpenses(['02', '01'].map((m) => (
      { id: m, amount: 5, category: 'food', description: 'Old lunch', date: `${today.getFullYear()}-${m}-10` }))));
  });
  goToMonth(Array.from((month() as HTMLSelectElement).options).at(-1)!.value);
  click('How it works');
  expect(screen.getByText(/as tall as its gain since/)).toHaveTextContent(`since ${close}`);
});

it('keeps an undo on the page it belongs to', () => {
  at(dec27);
  fireEvent.click(document.querySelectorAll('.tower-add')[1]);
  type('What for', 'Rent'); type('Amount in $', '900');
  click('Start my page with it');
  fireEvent.click(bill(/^Rent/));
  click('Delete');
  expect(screen.getByRole('status')).toHaveTextContent('Deleted Rent');
  click('See the example');
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(value()).toContain('spent $927.47');
});

it('drops an amount that was only typed when the card closes', () => {
  at(dec27);
  fireEvent.click(bill(/^Phone bill/));
  const amount = screen.getByRole('textbox', { name: 'Amount' });
  fireEvent.change(amount, { target: { value: '79' } });
  expect(value()).toContain('spent $961.47');
  fireEvent.keyDown(amount, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(value()).toContain('spent $927.47');
  fireEvent.click(stock(/^Apple/));
  const shares = screen.getByRole('textbox', { name: 'Shares' });
  fireEvent.change(shares, { target: { value: '99' } });
  fireEvent.change(shares, { target: { value: 'abc' } });
  fireEvent.blur(shares);
  expect(stock(/^Apple/)).toHaveTextContent('Apple, 15 shares');
});

it('closes the card of a bill when the month it belongs to is left', () => {
  at(dec27);
  fireEvent.click(bill(/^Phone bill/));
  goToMonth('2026-11');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(page()).not.toHaveAttribute('data-open');
});

it('puts a stock watched from the example on your own page, which then counts as yours', () => {
  at(dec27, '/watchlist');
  const example = store.getState().watchlist.items;
  click('Add to Watchlist');
  const form = within(screen.getByRole('dialog'));
  expect(form.getByText(/The example steps aside and stays/)).toBeVisible();
  fireEvent.change(form.getByLabelText('Search Stock'), { target: { value: 'jpm' } });
  fireEvent.click(form.getByText('JPM'));
  fireEvent.click(form.getByRole('button', { name: 'Add to Watchlist' }));
  expect(books.open()).toBe('mine');
  expect(store.getState().watchlist.items.map((i) => i.symbol)).toEqual(['JPM']);
  click('See the example');
  expect(store.getState().watchlist.items).toEqual(example);
  expect(screen.getByRole('button', { name: 'See yours' })).toBeVisible();
});

it('reads out only the last word after a row of steps', () => {
  vi.useFakeTimers();
  at(dec27);
  const heard = page().querySelector('[aria-live]')!;
  act(() => { vi.advanceTimersByTime(1000); });
  goTo(20); goTo(19); goTo(18);
  expect(heard).toHaveTextContent('$71.38 is still open.');
  act(() => { vi.advanceTimersByTime(700); });
  expect(heard).toHaveTextContent('$132.19 is still open.');
});

it('says nothing about the example any more once your own page is open', () => {
  vi.useFakeTimers();
  at(dec27);
  const heard = page().querySelector('[aria-live]')!;
  act(() => { vi.advanceTimersByTime(1000); });
  expect(heard).toHaveTextContent('$71.38 is still open.');
  goTo(16); // and this one is still to be read out
  fireEvent.click(document.querySelectorAll('.tower-add')[1]);
  type('What for', 'Rent'); type('Amount in $', '900');
  click('Start my page with it');
  expect(heard).toBeEmptyDOMElement();
  act(() => { vi.advanceTimersByTime(700); });
  expect(heard).toHaveTextContent('Your December. Now add a stock that pays for it.');
});

it('has Holdings below the towers from the first moment of a direct visit', () => {
  const tall: boolean[] = [];
  const original = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function focus(...args) { if (this.id === 'holdings') tall.push(this.textContent!.includes('Total Value')); original.apply(this, args); };
  try { at(dec27, '/#holdings'); } finally { HTMLElement.prototype.focus = original; }
  expect(tall[0]).toBe(true);
});

it('goes to the month of the bill that was added, and names it', () => {
  at(dec27);
  fireEvent.click(document.querySelectorAll('.tower-add')[1]);
  type('What for', 'Gym'); type('Amount in $', '30'); type('Day', '2026-11-05');
  click('Start my page with it');
  expect(month()).toHaveValue('2026-11');
  expect(said()).toBe('Your November. Now add a stock that pays for it.');
});

it('says in words what is missing when nobody pays for a bill, and who pays when somebody does', () => {
  at(dec27);
  fireEvent.click(bill(/^Lunch takeout/));
  const card = within(screen.getByRole('dialog'));
  expect(card.getByText(/No stock pays for it yet/)).toHaveTextContent('No stock pays for it yet. $71.38 more would.');
  expect(card.queryByRole('list', { name: 'Who paid' })).toBeNull();
  expect(card.queryByRole('img')).toBeNull();
  fireEvent.click(bill(/^Coffee shop/));
  expect(within(screen.getByRole('dialog')).getByRole('list', { name: 'Who paid' })).toHaveTextContent('$5.95');
});

it('leaves a stock out when what was typed for it is dropped', () => {
  at(dec27);
  fireEvent.keyDown(stock(/^Apple/), { key: 'Delete' });
  fireEvent.click(stock(/^Apple/));
  const shares = screen.getByRole('textbox', { name: 'Shares' });
  fireEvent.change(shares, { target: { value: '19' } });
  fireEvent.keyDown(shares, { key: 'Escape' });
  expect(stock(/^Apple/)).toHaveTextContent('Apple, 15 shares, taken out');
  expect(said()).toMatch(/^Without Apple: /);
});
