import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import DragStrip from '../DragStrip';

const onPress = vi.fn();
const Strip = () => {
  const [index, setIndex] = useState(26);
  return (
    <DragStrip count={27} index={index} onChange={setIndex} onPress={onPress} label="Day" valueText={`day ${index + 1}`} knob="" ticks={[]}>
      {() => null}
    </DragStrip>
  );
};

// The strip is 1000 wide until measured. Its points run from 40 to 960
const at = (day: number) => 40 + ((day - 1) / 26) * 920;
const slider = () => screen.getByRole('slider');
const send = (type: string, x: number, y = 50, init: PointerEventInit = {}) =>
  act(() => {
    slider().parentElement!.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0, bubbles: true, ...init })
    );
  });

beforeEach(() => {
  onPress.mockClear();
  render(<Strip />);
});

it('leaves the day alone when a finger lands on the chart to scroll the page', () => {
  send('pointerdown', at(6), 50);
  send('pointermove', at(6) + 2, 80);
  send('pointercancel', at(6) + 2, 90);
  expect(slider()).toHaveValue('26');
});

it('takes a tap, and a sideways drag', () => {
  send('pointerdown', at(6));
  send('pointerup', at(6) + 1);
  expect(slider()).toHaveValue('5');
  send('pointerdown', at(6));
  send('pointermove', at(10), 54);
  expect(slider()).toHaveValue('9');
  send('pointermove', at(14), 90); // once it is a drag, the finger may wander
  send('pointerup', at(14), 90);
  expect(slider()).toHaveValue('13');
  send('pointermove', at(20));
  expect(slider()).toHaveValue('13');
});

it('goes back to where it was when the browser takes a drag over', () => {
  send('pointerdown', at(20));
  send('pointermove', at(12));
  send('pointercancel', at(12));
  expect(slider()).toHaveValue('26');
});

it('follows one pointer at a time, and lets go when its capture is lost', () => {
  const mouse = { pointerType: 'mouse' };
  send('pointerdown', at(20), 50, mouse);
  expect(slider()).toHaveValue('19');
  send('pointermove', at(3), 50, { pointerId: 2 });
  expect(slider()).toHaveValue('19');
  send('lostpointercapture', at(20), 50, mouse);
  send('pointermove', at(5), 50, mouse);
  expect(slider()).toHaveValue('19');
});

it('reports a press even on the day already shown', () => {
  send('pointerdown', at(27), 50, { pointerType: 'mouse' });
  expect(onPress).toHaveBeenCalledOnce();
  expect(slider()).toHaveValue('26');
});
