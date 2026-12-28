import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../App';
import { resetDemoData } from '../store/store';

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

it('reconciles the sample cards, chart, category totals and monthly filter', () => {
  window.history.replaceState(null, '', '/');
  render(<App />);
  const slider = screen.getByRole('slider', { name: 'Day of the month' });
  fireEvent.change(slider, { target: { value: '26' } });
  fireEvent.click(screen.getByRole('link', { name: '5 holdings' }));
  expect(screen.getAllByText('$14,570.72')).toHaveLength(3);
  expect(screen.getByText('$2,977.62')).toBeVisible();
  expect(screen.getByText('+$166.22')).toBeVisible();
  expect(screen.getByText('+1.15%')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '1Y' }));
  expect(screen.getByText(/past year/)).toHaveTextContent('+25.68%');
  expect(screen.getByText(/past sample prices/)).toHaveTextContent('$11,593.10');

  const checkCategories = (inside: Pick<typeof screen, 'getByText'> = screen) => {
    for (const value of ['$395.84', '$263.30', '$153.55', '$61.80', '$52.98']) {
      expect(inside.getByText(value)).toBeVisible();
    }
  };
  expect(screen.queryByRole('list', { name: 'Spending by category in December' })).toBeNull();
  expect(screen.getByText('$21.07')).toBeVisible();
  expect(screen.getByText('$927.47')).toBeVisible();
  fireEvent.click(screen.getAllByText('View all →')[1]);
  checkCategories();
  expect(screen.getAllByText('$927.47')).toHaveLength(2);
  expect(screen.getByText(/vs the same days/)).toHaveTextContent('-2.25%');
  const filter = screen.getByRole('combobox');
  for (const [value, total] of [['2026-11', '$973.14'], ['2026-10', '$970.47']]) {
    fireEvent.change(filter, { target: { value } });
    expect(screen.getAllByText(total)).toHaveLength(2);
  }
  fireEvent.change(filter, { target: { value: 'all' } });
  expect(screen.getByText('$2,871.08')).toBeVisible();
  expect(screen.getByText('51 transactions')).toBeVisible();
});

it('refreshes the selected month and options when a tab reopens in January', () => {
  window.history.replaceState(null, '', '/spending');
  render(<App />);
  vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(screen.getByRole('combobox')).toHaveValue('2027-01');
  expect(screen.getByText('1 transaction')).toBeVisible();
  expect(screen.getByText('This Month').nextElementSibling).toHaveTextContent('$45.00');
  expect(screen.getByText('Total Spending').nextElementSibling).toHaveTextContent('$45.00');
  expect(screen.getByText('-$45.00')).toBeVisible();
});
