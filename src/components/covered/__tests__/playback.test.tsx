import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../../App';
import { resetDemoData } from '../../../store/store';

const slider = () => screen.getByRole('slider', { name: 'Day of the month' });
const replay = () => screen.queryByRole('button', { name: 'Play again' });
const select = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } });
const link = (name: string) => fireEvent.click(screen.getByRole('link', { name }));
const ticks = () => document.querySelectorAll('.wash[data-full]').length;
const message = () => document.querySelector('.desk [aria-live]')!.textContent;
const heading = () => document.querySelector('.desk-head h2')!;

function open(path = '/', motion = true) {
  const media = Object.assign(new EventTarget(), { matches: motion });
  vi.stubGlobal('matchMedia', () => media);
  window.history.replaceState(null, '', path);
  render(<StrictMode><App /></StrictMode>);
  return media;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 27, 10));
  vi.stubGlobal('scrollTo', vi.fn());
  resetDemoData();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

it('lands bills before filling them, visits every day and announces the answer once', () => {
  open();
  const date = slider();
  const first = document.querySelector<HTMLElement>('.wash')!;
  expect(date).toHaveValue('0');
  expect(first.style.transform).toBe('scaleY(0)');
  expect(replay()).toBeNull();
  pass(64);
  expect(ticks()).toBe(0);
  expect(first.style.transform).toBe('scaleY(0)');
  pass(160);
  expect(first.style.transform).toMatch(/scaleY\(0\./);

  const visited = new Set<number>();
  const covered = new Map<number, number>();
  let elapsed = 224;
  while (!message() && elapsed < 6000) {
    const d = Number((date as HTMLInputElement).value) + 1;
    visited.add(d);
    covered.set(d, ticks());
    expect(heading()).toHaveTextContent(`would cover ${ticks()} of ${document.querySelectorAll('.paper').length}`);
    pass(16);
    elapsed += 16;
  }
  expect([...visited]).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
  expect([16, 17, 18].map(d => covered.get(d))).toEqual([11, 10, 9]);
  expect(elapsed).toBeGreaterThan(4500);
  expect(elapsed).toBeLessThan(5500);
  expect(message()).toBe('This month’s stock gains would cover 14 of 16 bills.');
  expect(ticks()).toBe(14);
  expect(replay()).toBeVisible();
  pass(10000);
  expect(date).toHaveValue('26');
  fireEvent.click(replay()!);
  expect(message()).toBe('');
  expect(ticks()).toBe(0);
  expect(date).toHaveValue('0');
});

it('stops on contact, even before a touch turns into a drag, or on a key', () => {
  open();
  pass(400);
  const grip = document.querySelector('.grip')!;
  expect(slider()).toHaveValue('1');
  fireEvent.pointerDown(grip, { pointerType: 'touch', isPrimary: true, pointerId: 1 });
  pass(2000);
  expect(slider()).toHaveValue('1');
  expect(ticks()).toBe(2);
  expect(message()).toBe('');
  fireEvent.change(slider(), { target: { value: '16' } });
  pass(320);
  expect(ticks()).toBe(10);
  fireEvent.click(replay()!);
  pass(400);
  pass(200);
  fireEvent.keyDown(window, { key: 'Escape' });
  pass(5000);
  expect(slider()).toHaveValue('2');
  expect(ticks()).toBe(2);
});

it('waits for a visible tab, pauses a fill in the background and resumes it', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  const visibility = (value: boolean) => {
    hidden.mockReturnValue(value);
    fireEvent(document, new Event('visibilitychange'));
  };
  open();
  pass(10000);
  expect(slider()).toHaveValue('0');
  expect(ticks()).toBe(0);
  visibility(false);
  pass(190);
  const fill = document.querySelector<HTMLElement>('.wash')!;
  const halfway = fill.style.transform;
  expect(halfway).toMatch(/scaleY\(0\./);
  visibility(true);
  pass(8000);
  expect(fill.style.transform).toBe(halfway);
  visibility(false);
  pass(20);
  expect(ticks()).toBe(0);
  pass(200);
  expect(slider()).toHaveValue('1');
});

it('replaces a run on month change and leaves intermediate days out of navigation history', () => {
  open();
  pass(400);
  select('2026-10');
  expect(slider()).toHaveValue('0');
  pass(400);
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Fri Oct 2/));
  link('Holdings');
  expect(screen.getByText('Oct 31 snapshot')).toBeVisible();
  link('Back to bills');
  pass(400);
  expect(slider()).toHaveValue('30');
  expect(ticks()).toBe(12);
  select('2026-11');
  pass(400);
  link('Spending');
  link('Dashboard');
  pass(400);
  expect(slider()).toHaveValue('29');
  expect(ticks()).toBe(12);
});

it('skips playback on a direct visit to Holdings', () => {
  open('/#holdings');
  expect(screen.getByText('Dec 27 snapshot')).toBeVisible();
  link('Back to bills');
  pass(400);
  expect(slider()).toHaveValue('26');
  expect(ticks()).toBe(14);
});

it('honours reduced motion on opening and month selection', () => {
  open('/', false);
  expect(message()).toBe('This month’s stock gains would cover 14 of 16 bills.');
  expect(slider()).toHaveValue('26');
  expect(ticks()).toBe(14);
  select('2026-10');
  expect(message()).toBe('October’s stock gains would cover 12 of 18 bills.');
  expect(slider()).toHaveValue('30');
  expect(ticks()).toBe(12);
  expect(replay()).toBeNull();
});

it('finishes immediately if reduced motion turns on during the month', () => {
  const media = open();
  pass(400);
  media.matches = false;
  act(() => { media.dispatchEvent(new Event('change')); });
  expect(slider()).toHaveValue('26');
  expect(ticks()).toBe(14);
  expect(replay()).toBeNull();
});
