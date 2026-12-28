import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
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
      <PaperWall items={[{ expense, cents: 100, before: 0 }]} days={[day('2026-12-01', 29, 100)]} index={0} showBills={vi.fn()} picked={null} onPick={vi.fn()} />
    </MemoryRouter>
  );
  expect(screen.getByRole('button', { name: /Gum/ })).toHaveAccessibleName(/29% covered/);
});

it('tracks a pull from the paper or grip without jumping, and lets the browser cancel a scroll', () => {
  const days = Array.from({ length: 11 }, (_, i) => day(`2026-12-${String(i + 1).padStart(2, '0')}`, i * 500, 1000));
  const Sample = () => {
    const [index, setIndex] = useState(5);
    return (
      <DayStrip days={days} index={index} onChange={setIndex}>
        <div className="paper-wall"><button className="paper" type="button"><span className="paper-face">Receipt</span></button></div>
      </DayStrip>
    );
  };
  const { container } = render(<Sample />);
  const slider = screen.getByRole('slider');
  const track = container.querySelector('.time-track')!;
  const receipt = screen.getByRole('button', { name: 'Receipt' });
  const grip = container.querySelector('.grip')!;
  vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({ left: 50, width: 300 } as DOMRect);
  const send = (target: Element, type: string, x: number, y = 40, id = 1) =>
    fireEvent(target, new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: id === 1, bubbles: true }));

  send(receipt, 'pointerdown', 118);
  send(receipt, 'pointermove', 122);
  expect(receipt).toHaveAttribute('data-held');
  expect(receipt.style.transform).toContain('translate3d(4px,0px,0)');
  expect(receipt.style.getPropertyValue('--lean')).toContain('deg');
  expect(slider).toHaveValue('5');
  send(receipt, 'pointermove', 119, 100);
  send(receipt, 'pointercancel', 119);
  expect(receipt).not.toHaveAttribute('data-held');
  expect(receipt.style.transform).toBe('');
  expect(slider).toHaveValue('5');
  send(receipt, 'pointerdown', 118);
  send(receipt, 'pointermove', 178);
  expect(receipt.style.transform).toContain('translate3d(60px,0px,0)');
  expect(slider).toHaveValue('7');
  send(receipt, 'pointerdown', 40, 40, 2);
  send(receipt, 'pointermove', 200, 40, 2);
  send(receipt, 'pointerup', 200, 40, 2);
  expect(slider).toHaveValue('7');
  send(receipt, 'pointermove', 88, 48);
  expect(receipt.style.transform).toContain('translate3d(-30px,8px,0)');
  expect(slider).toHaveValue('4');
  send(receipt, 'pointercancel', 88);
  expect(slider).toHaveValue('5');

  send(grip, 'pointerdown', 165);
  send(grip, 'pointermove', 195);
  expect(slider).toHaveValue('6');
  fireEvent(window, new Event('blur'));
  send(grip, 'pointermove', 400);
  expect(slider).toHaveValue('6');
  send(track, 'pointerdown', 80);
  send(track, 'pointerup', 80);
  expect(slider).toHaveValue('1');
});

it('keeps keyboard focus and ends a pull when a released mouse returns to the window', () => {
  const days = Array.from({ length: 3 }, (_, i) => day(`2026-12-0${i + 1}`, i * 500, 1000));
  const change = vi.fn();
  const { container } = render(<DayStrip days={days} index={1} onChange={change} />);
  const track = container.querySelector('.time-track')!;
  vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({ left: 50, width: 300 } as DOMRect);
  const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: 200, buttons: 1, bubbles: true };
  fireEvent(track, new PointerEvent('pointerdown', mouse));
  expect(fireEvent.mouseDown(track)).toBe(false);
  expect(screen.getByRole('slider')).toHaveFocus();
  fireEvent(track, new PointerEvent('pointermove', { ...mouse, clientX: 50, buttons: 0 }));
  fireEvent(track, new PointerEvent('pointermove', { ...mouse, clientX: 350 }));
  expect(change).not.toHaveBeenCalled();
});
