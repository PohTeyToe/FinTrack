import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { MonthDay } from '../../../utils/coverage';
import DayStrip from '../DayStrip';
import PaperWall from '../PaperWall';

const day = (date: string, gain: number, spent: number): MonthDay => ({ date, close: null, gain, spent, arrived: 1, covered: 0 });
const spentEdges = (container: HTMLElement) => {
  const path = container.querySelector('.strip-spent')!.getAttribute('d')!;
  const xs = [...path.matchAll(/[MH](-?[\d.]+)/g)].map((match) => Number(match[1]));
  return [Math.min(...xs), Math.max(...xs)];
};

it('gives the last day of the spending shape the width of a day', () => {
  const days = [day('2026-12-01', 0, 4500), day('2026-12-02', 0, 4500), day('2026-12-03', 0, 9000)];
  const { container } = render(<DayStrip days={days} index={2} onChange={vi.fn()} />);
  const path = container.querySelector('.strip-spent')!.getAttribute('d')!;
  // Some stretch of the outline runs along the top at the third day's own level
  const steps = [...path.matchAll(/V(-?[\d.]+)H(-?[\d.]+)/g)].map((match) => match.slice(1).map(Number));
  const last = steps[steps.length - 1];
  expect(last[0]).toBeCloseTo(12, 0);
  expect(last[1]).toBeGreaterThan(960);
});

it('draws the spending of the first day of a month', () => {
  const { container } = render(<DayStrip days={[day('2027-01-01', 0, 4500)]} index={0} onChange={vi.fn()} />);
  const [left, right] = spentEdges(container);
  expect(right - left).toBeGreaterThan(20);
});

it('counts a part in whole cents: 29 cents of a dollar is 29%', () => {
  const expense = { id: 'a', amount: 1, category: 'food' as const, description: 'Gum', date: '2026-12-01' };
  render(
    <MemoryRouter>
      <PaperWall items={[{ expense, cents: 100, before: 0 }]} days={[day('2026-12-01', 29, 100)]} index={0} base={null} picked={null} onPick={vi.fn()} />
    </MemoryRouter>
  );
  expect(screen.getByRole('button', { name: /Gum/ })).toHaveAccessibleName(/29% covered/);
});
