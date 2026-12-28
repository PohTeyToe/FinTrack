import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../App';
import { holdingsCloses } from '../data/sampleData';
import { formatChange, formatCurrency } from '../utils/formatters';
import { resetDemoData, store } from '../store/store';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 27, 10));
  vi.stubGlobal('scrollTo', vi.fn());
  resetDemoData();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('reconciles the sample portfolio, chart and bill totals', () => {
  window.history.replaceState(null, '', '/');
  render(<App />);
  const slider = screen.getByRole('slider', { name: 'Day of the month' });
  fireEvent.change(slider, { target: { value: '26' } });
  fireEvent.click(screen.getByRole('link', { name: 'Holdings' }));
  const totals = within(screen.getByRole('region', { name: 'Portfolio totals' }));
  expect(totals.getByText('Total Value').nextElementSibling).toHaveTextContent('$14,570.72');
  expect(totals.getByText('Total Invested').nextElementSibling).toHaveTextContent('$11,593.10');
  expect(screen.getAllByText('$14,570.72')).toHaveLength(1);
  expect(screen.getAllByText('+$58.63')).toHaveLength(1);
  expect(screen.getByText('$2,977.62')).toBeVisible();
  expect(screen.getByText('+$58.63')).toBeVisible();
  expect(screen.getByText('+0.40%')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '1Y' }));
  expect(screen.getByText(/past year/)).toHaveTextContent('+25.68%');
  expect(screen.getByText(/past sample prices/)).toHaveTextContent('$11,593.10');

  expect(screen.queryByRole('list', { name: 'Spending by category in December' })).toBeNull();
  const billTotals = within(screen.getByRole('region', { name: 'Expense coverage' }));
  expect(billTotals.getByText('Still to cover').nextElementSibling).toHaveTextContent('$71.38');
  expect(billTotals.getByText('Spent').nextElementSibling).toHaveTextContent('$927.47');
  expect(billTotals.getByText('Stock change since Nov 30').nextElementSibling).toHaveTextContent('+$856.09');
});

it('reconciles the category totals and monthly filter after opening all bills', () => {
  window.history.replaceState(null, '', '/#holdings');
  render(<App />);
  fireEvent.click(screen.getAllByText('View all →')[1]);
  const categories = within(screen.getByText('By category').closest('section')!);
  for (const value of ['$395.84', '$263.30', '$153.55', '$61.80', '$52.98']) {
    expect(categories.getByText(value)).toBeVisible();
  }
  expect(screen.getAllByText('$927.47')).toHaveLength(2);
  expect(screen.getByText(/vs the same days/)).toHaveTextContent('-2.25%');
  const filter = screen.getByRole('combobox');
  for (const [value, total] of [['2026-11', '$973.14'], ['2026-10', '$970.47']]) {
    fireEvent.change(filter, { target: { value } });
    expect(screen.getAllByText(total)).toHaveLength(2);
  }
  fireEvent.change(filter, { target: { value: 'all' } });
  expect(screen.getByText('$2,871.08')).toBeVisible();
  expect(screen.getByText('51 expenses')).toBeVisible();
});

it('refreshes the selected month and options when a tab reopens in January', () => {
  window.history.replaceState(null, '', '/spending');
  render(<App />);
  vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(screen.getByRole('combobox')).toHaveValue('2027-01');
  expect(screen.getByText('1 expense')).toBeVisible();
  expect(screen.getByText('This Month').nextElementSibling).toHaveTextContent('$45.00');
  expect(screen.getByText('Total Spending').nextElementSibling).toHaveTextContent('$45.00');
  expect(screen.getByText('-$45.00')).toBeVisible();
});

it('reconciles every displayed day against closing values and the individual bills in cents', () => {
  window.history.replaceState(null, '', '/');
  render(<App />);
  const { portfolio, expenses } = store.getState();
  const closes = holdingsCloses(portfolio.holdings, new Date(2026, 11, 27, 10));
  const closeAt = (date: string) => closes.slice().reverse().find(close => close.date <= date)!.value;
  for (const [month, last] of [['12', 27], ['11', 30], ['10', 31]] as const) {
    if (month !== '12') fireEvent.change(screen.getByRole('combobox'), { target: { value: `2026-${month}` } });
    const slider = screen.getByRole('slider', { name: 'Day of the month' });
    const start = `2026-${month}`;
    const before = closeAt(start);
    const wall = screen.getByRole('group', { name: 'Expenses, oldest first' });
    for (let d = 1; d <= last; d++) {
      fireEvent.change(slider, { target: { value: String(d - 1) } });
      const date = `${start}-${String(d).padStart(2, '0')}`;
      const gain = closeAt(date) - before;
      const bills = expenses.expenses.filter(b => b.date.startsWith(start) && b.date <= date).reverse();
      let spent = 0;
      let covered = 0;
      let fraction = 0;
      for (const bill of bills) {
        const cents = Math.round(bill.amount * 100);
        const available = gain - spent;
        if (available >= cents) covered++;
        else if (available > 0) fraction = available / cents;
        spent += cents;
      }
      const count = `${covered} of ${bills.length} ${bills.length === 1 ? 'expense' : 'expenses'}`;
      expect(slider.getAttribute('aria-valuetext'), date).toContain(
        `stocks ${formatChange(gain / 100)}, spent ${formatCurrency(spent / 100)}, ${count} covered`);
      expect(document.querySelector('.desk-head h2'), date).toHaveTextContent(`stock gains would cover ${count}.`);
      const amounts = document.querySelectorAll('.amounts b');
      expect(amounts[0].textContent, date).toBe(formatChange(gain / 100));
      expect(amounts[1].textContent, date).toBe(formatCurrency(spent / 100));
      const fills = wall.querySelectorAll<HTMLElement>('.wash');
      expect(fills, date).toHaveLength(bills.length);
      fills.forEach((fill, i) => {
        const share = Number(fill.style.transform.slice('scaleY('.length, -1));
        expect(share, date).toBeCloseTo(i < covered ? 1 : i === covered ? fraction : 0, 10);
        expect(fill.hasAttribute('data-full'), date).toBe(i < covered);
      });
      expect(wall.children, date).toHaveLength(bills.length);
      bills.forEach((bill, i) => {
        expect(wall.children[i].getAttribute('aria-label'), date).toContain(bill.description);
        expect(wall.children[i].querySelector('.paper-name')?.textContent, date).toBeTruthy();
      });
    }
  }
});

it('shows bills only through the snapshot date and recomputes their coverage', () => {
  window.history.replaceState(null, '', '/#holdings');
  render(<App />);
  const slider = screen.getByRole('slider', { name: 'Day of the month' });
  fireEvent.change(slider, { target: { value: '0' } });
  const holdings = within(document.getElementById('holdings')!);
  expect(holdings.getByText('Dec 1 snapshot')).toBeVisible();
  expect(holdings.queryByText('42% covered')).toBeNull();
  expect(holdings.queryByText('Dec 23, 2026')).toBeNull();
  fireEvent.change(slider, { target: { value: '23' } });
  expect(holdings.getByText('52% covered')).toBeVisible();
  expect(holdings.queryByText('42% covered')).toBeNull();
});
