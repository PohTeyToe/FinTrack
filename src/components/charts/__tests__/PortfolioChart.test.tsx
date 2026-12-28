import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import PortfolioChart from '../PortfolioChart';

const mockData = [
  { date: '2025-12-01', value: 10000 },
  { date: '2025-12-02', value: 10150 },
  { date: '2025-12-03', value: 10200 },
  { date: '2025-12-04', value: 10050 },
  { date: '2025-12-05', value: 10300 },
];

describe('PortfolioChart', () => {
  it('renders without crashing', () => {
    const { container } = render(
      <PortfolioChart data={mockData} timeRange="1M" onTimeRangeChange={vi.fn()} />
    );
    expect(container).toBeTruthy();
  });

  it('keeps the latest value available on the slider without repeating the totals', () => {
    render(
      <PortfolioChart data={mockData} timeRange="1M" onTimeRangeChange={vi.fn()} />
    );
    expect(screen.queryByText('$10,300.00')).toBeNull();
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Dec 5, 2025: $10,300.00');
  });

  it('renders all time range buttons', () => {
    render(
      <PortfolioChart data={mockData} timeRange="1M" onTimeRangeChange={vi.fn()} />
    );
    expect(screen.getByText('1W')).toBeInTheDocument();
    expect(screen.getByText('1M')).toBeInTheDocument();
    expect(screen.getByText('3M')).toBeInTheDocument();
    expect(screen.getByText('1Y')).toBeInTheDocument();
  });

  it('calls onTimeRangeChange when a range button is clicked', () => {
    const handleChange = vi.fn();
    render(
      <PortfolioChart data={mockData} timeRange="1M" onTimeRangeChange={handleChange} />
    );
    fireEvent.click(screen.getByText('1Y'));
    expect(handleChange).toHaveBeenCalledWith('1Y');
  });

  it('reads out any day, and starts again at the latest one in a new range', () => {
    const { rerender } = render(<PortfolioChart data={mockData} timeRange="1M" onTimeRangeChange={vi.fn()} />);
    const slider = screen.getByRole('slider', { name: 'Day in the portfolio chart' });
    expect(slider).toHaveAttribute('aria-valuetext', 'Dec 5, 2025: $10,300.00');
    fireEvent.change(slider, { target: { value: '1' } });
    expect(slider).toHaveAttribute('aria-valuetext', 'Dec 2, 2025: $10,150.00');
    fireEvent.click(screen.getByText('1W'));
    rerender(<PortfolioChart data={mockData.slice(1)} timeRange="1W" onTimeRangeChange={vi.fn()} />);
    expect(slider).toHaveAttribute('aria-valuetext', 'Dec 5, 2025: $10,300.00');
  });

  it('shows positive percentage for upward trend', () => {
    render(
      <PortfolioChart data={mockData} timeRange="1M" onTimeRangeChange={vi.fn()} />
    );
    // 10300 vs 10000 = +3.00%
    expect(screen.getByText(/\+3\.00%/)).toBeInTheDocument();
  });
});

it('shows the day under the first press, not the first day', () => {
  render(<PortfolioChart data={mockData} timeRange="1W" onTimeRangeChange={vi.fn()} />);
  const slider = screen.getByRole('slider', { name: 'Day in the portfolio chart' });
  // The chart is 1000 wide until measured, with the knob's 84 kept free at both ends
  const press = (clientX: number) => {
    for (const type of ['pointerdown', 'pointerup']) {
      fireEvent(slider.parentElement!, new PointerEvent(type, { clientX, button: 0, pointerType: 'mouse', bubbles: true }));
    }
  };
  press(500);
  expect(slider).toHaveAttribute('aria-valuetext', 'Dec 3, 2025: $10,200.00');
  expect(slider).toHaveFocus();
  press(700);
  expect(slider).toHaveAttribute('aria-valuetext', 'Dec 4, 2025: $10,050.00');
});

it('explains the fixed share count and shows where the selected range starts', () => {
  render(<PortfolioChart data={mockData} timeRange="1W" onTimeRangeChange={vi.fn()} />);
  expect(screen.getByRole('button', { name: '1W', pressed: true })).toBeVisible();
  expect(screen.getByText(/current shares/i)).toBeVisible();
  expect(screen.getByText(/Dec 1, 2025/)).toHaveTextContent('$10,000.00');
});

it('uses the same calendar month for the mini chart as the portfolio', async () => {
  const { default: StockMiniChart } = await import('../StockMiniChart');
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 11, 27));
    render(<StockMiniChart symbol="AMD" />);
    // Nov 25 to Dec 25 inclusive, weekends excluded.
    const chart = screen.getByRole('img');
    expect(chart.querySelector('polyline')!.getAttribute('points')!.split(' ')).toHaveLength(23);
    expect(chart).toHaveAccessibleName(/AMD.*%/);
  } finally {
    vi.useRealTimers();
  }
});

it('names the year of the day it shows', () => {
  const { container } = render(<PortfolioChart data={mockData} timeRange="1Y" onTimeRangeChange={vi.fn()} />);
  expect(container.querySelector('.strip-knob')).toHaveTextContent('Dec 5, 2025');
  fireEvent.change(screen.getByRole('slider'), { target: { value: '2' } });
  expect(container.querySelector('.strip-knob')).toHaveTextContent('Dec 3, 2025 $10,200.00');
});
