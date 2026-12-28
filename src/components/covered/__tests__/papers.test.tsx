import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MonthDay } from '../../../utils/coverage';
import DayStrip from '../DayStrip';
import PaperWall from '../PaperWall';

const day = (date: string, gain: number, spent: number): MonthDay => ({ date, close: null, gain, spent, arrived: 1, covered: 0 });

it('does not invite a drag when the month only has one day', () => {
  render(<DayStrip days={[day('2027-01-01', 0, 4500)]} index={0} onChange={vi.fn()} />);
  expect(screen.getByRole('slider')).toBeDisabled();
  expect(screen.getByText('Fri Jan 1')).toBeVisible();
  expect(screen.queryByText('Drag the date')).toBeNull();
});

it('counts a part in whole cents and describes it on a picture', () => {
  const expense = { id: 'a', amount: 1, category: 'food' as const, description: 'Gum', date: '2026-12-01' };
  render(<PaperWall count={{ current: null }} items={[{ expense, cents: 100, before: 0 }]} days={[day('2026-12-01', 29, 100)]} index={0} />);
  expect(screen.getByRole('img', { name: /Gum/ })).toHaveAccessibleName(/29% covered/);
  expect(document.querySelector('.wash')).toHaveStyle({ transform: 'scaleY(0.29)' });
});

it('keeps the date under the finger, allows a scroll and ignores a second pointer', () => {
  const days = Array.from({ length: 11 }, (_, i) => day(`2026-12-${String(i + 1).padStart(2, '0')}`, i * 500, 1000));
  const Sample = () => {
    const [index, setIndex] = useState(5);
    return <DayStrip days={days} index={index} onChange={setIndex} />;
  };
  const { container } = render(<Sample />);
  const slider = screen.getByRole('slider');
  const track = container.querySelector('.time-track')!;
  const grip = container.querySelector('.grip')!;
  vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({ left: 50, width: 300 } as DOMRect);
  const send = (target: Element, type: string, x: number, y = 40, id = 1) =>
    fireEvent(target, new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: id === 1, bubbles: true }));

  send(grip, 'pointerdown', 165);
  send(grip, 'pointermove', 169, 98);
  send(grip, 'pointerup', 200, 108);
  expect(slider).toHaveValue('5');
  send(grip, 'pointerdown', 165);
  send(grip, 'pointermove', 225);
  send(grip, 'pointerdown', 40, 40, 2);
  send(grip, 'pointermove', 200, 40, 2);
  send(grip, 'pointerup', 200, 40, 2);
  expect(slider).toHaveValue('7');
  send(grip, 'pointercancel', 225);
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

it('keeps an open corner on a nearly full bill until the last cent arrives', () => {
  const expense = { id: 'p', amount: 100, category: 'other' as const, description: 'Rent', date: '2026-12-01' };
  const items = [{ expense, cents: 10000, before: 0 }];
  const days = [day(expense.date, 9999, 10000), { ...day('2026-12-02', 10000, 10000), covered: 1 }];
  const props = { items, days, count: { current: null } };
  const { rerender } = render(<PaperWall {...props} index={0} />);
  const fill = document.querySelector('.wash')!;
  expect(fill).toHaveStyle({ transform: 'scaleY(0.9999)' });
  expect(fill).toHaveAttribute('data-almost');
  expect(fill).not.toHaveAttribute('data-full');
  rerender(<PaperWall {...props} index={1} />);
  expect(fill).not.toHaveAttribute('data-almost');
  expect(fill).toHaveAttribute('data-full');
});
