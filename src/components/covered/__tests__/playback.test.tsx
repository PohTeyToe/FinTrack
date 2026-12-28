import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../../App';
import { formatCurrency } from '../../../utils/formatters';
import { holdingsCloses } from '../../../data/sampleData';
import { resetDemoData, store } from '../../../store/store';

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

const cents = (node: Element) => Math.round(100 * Number(node.textContent!.replace(/[$,]/g, '')));
const gain = () => document.querySelector('.amounts b')!;

it.each([['12', 27], ['11', 30], ['10', 31]] as const)(
  'keeps the dollars, green and count together on every frame in 2026-%s', (month, last) => {
    open();
    const start = '2026-' + month;
    if (month !== '12') select(start);
    const input = slider() as HTMLInputElement;
    const { portfolio, expenses } = store.getState();
    const closes = holdingsCloses(portfolio.holdings, new Date(2026, 11, 27, 10)).reverse();
    const close = (date: string) => closes.find(c => c.date <= date)!.value;
    const [stocks, spent] = document.querySelectorAll('.amounts b');
    const title = heading();
    const live = title.querySelector('[aria-live]')!;
    const shortfall = document.querySelector('.shortfall')!;
    let elapsed = 0;
    let previousCount = 0;
    for (let i = 0; i < last; i++) {
      const date = start + '-' + String(i + 1).padStart(2, '0');
      const bills = expenses.expenses.filter(b => b.date.startsWith(start) && b.date <= date).reverse();
      const amounts = bills.map(bill => Math.round(bill.amount * 100));
      expect(Array.from(document.querySelectorAll('.paper-amount'), cents), date).toEqual(amounts);
      expect(cents(spent), date).toBe(amounts.reduce((sum, value) => sum + value, 0));
      const fills = Array.from(document.querySelectorAll<HTMLElement>('.wash'));
      const entered = elapsed;
      let displayed = 0;
      let covered = 0;
      let atClose = -1;
      const closing = close(date) - close(start);
      const total = cents(spent);
      while (input.value === String(i) && !live.textContent && elapsed < 11500) {
        displayed = cents(stocks);
        if (displayed === closing && atClose === -1) atClose = elapsed;
        const gap = total - displayed;
        expect(shortfall.textContent, date).toBe(gap > 0 ? formatCurrency(gap / 100) + ' short' : '');
        let left = displayed;
        let full = 0;
        const expected = amounts.map(amount => {
          const share = Math.min(1, Math.max(0, left / amount));
          left -= amount;
          if (share === 1) full++;
          return [share, share === 1];
        });
        const actual = fills.map(fill => [
          Number(fill.style.transform.slice('scaleY('.length, -1)), fill.hasAttribute('data-full'),
        ]);
        covered = full;
        expect(actual, date).toEqual(expected);
        expect(title.textContent, date).toContain(`would cover ${full} of ${bills.length}`);
        pass(16);
        elapsed += 16;
      }
      expect(displayed, date).toBe(closing);
      const duration = elapsed - entered;
      expect(duration, date).toBeGreaterThan(0);
      if (bills.length <= 3 && bills.at(-1)?.date === date) {
        expect(duration, date).toBeGreaterThanOrEqual(1000);
        expect(duration, date).toBeLessThan(1040);
      } else if (covered < previousCount) {
        expect(atClose, date).toBeGreaterThan(entered);
        expect(elapsed - atClose, date).toBeGreaterThanOrEqual(1000);
      } else {
        expect(duration, date).toBeLessThan(800);
      }
      previousCount = covered;
    }
    expect(elapsed).toBeGreaterThan(10000);
    expect(elapsed).toBeLessThan(11000);
    expect(message()).toBe(heading().textContent);
  }
);

it('lands the first paper, explains lost ticks, then leaves the answer and a hint until the first drag', () => {
  open();
  const date = slider();
  const first = document.querySelector<HTMLElement>('.wash')!;
  expect(replay()).toBeNull();
  pass(96);
  expect(cents(gain())).toBe(0);
  expect(first.style.transform).toBe('scaleY(0)');
  pass(256);
  expect(first.style.transform).toMatch(/scaleY\(0\./);
  pass(448);
  expect(cents(gain())).toBe(5473);
  expect(ticks()).toBe(1);
  const events = new Map<string, number>();
  const mark = (name: string, ms: number) => {
    if (!events.has(name)) events.set(name, ms);
  };
  for (let ms = 0; !message() && ms < 11500; ms += 16) {
    const i = Number((date as HTMLInputElement).value);
    if (i === 16) {
      if (cents(gain()) < 71690) mark('down', ms);
      if (!document.querySelector<HTMLElement>('.drop')!.hidden) mark('cue', ms);
      if (ticks() === 10) mark('groceries', ms);
    } else if (i === 17) {
      const grocery = document.querySelectorAll<HTMLElement>('.wash')[10];
      if (grocery.style.transform === 'scaleY(0)') mark('empty', ms);
      if (ticks() === 9) {
        mark('coffee', ms);
        expect(document.querySelector('.drop')).toHaveTextContent('Stocks fell');
        expect(document.querySelector('.shortfall')).toHaveTextContent('short');
      }
    } else if (i === 18) mark('next day', ms);
    pass(16);
  }
  expect([...events.keys()]).toEqual(['down', 'cue', 'groceries', 'empty', 'coffee', 'next day']);
  expect(events.get('cue')! - events.get('down')!).toBeGreaterThan(80);
  expect(events.get('groceries')! - events.get('cue')!).toBeGreaterThan(100);
  expect(events.get('next day')! - events.get('coffee')!).toBeGreaterThan(1000);
  expect(message()).toBe('This month’s stock gains would cover 14 of 16 expenses.');
  expect(screen.getByText('$71.38 short')).toBeVisible();
  expect(screen.getByText('Drag to any day')).toBeVisible();
  pass(10000);
  expect(date).toHaveValue('26');
  fireEvent.change(date, { target: { value: '15' } });
  pass(320);
  expect(screen.queryByText('Drag to any day')).toBeNull();
  expect(screen.queryByText(/short$/)).toBeNull();
  fireEvent.click(replay()!);
  expect(message()).toBe('');
  expect(ticks()).toBe(0);
  expect(date).toHaveValue('0');
});

it('freezes a half-filled bill for as long as requested and resumes from the same cent', () => {
  open();
  pass(400);
  const half = cents(gain());
  const pause = screen.getByRole('button', { name: 'Pause' });
  fireEvent.click(pause);
  pass(112);
  fireEvent.click(pause);
  expect(slider()).toHaveAttribute('aria-valuetext',
    `Tue Dec 1: stocks +${formatCurrency(half / 100)}, spent $45.00, 0 of 1 expense covered`);
  pass(16000);
  expect(cents(gain())).toBe(half);
  const resume = screen.getByRole('button', { name: 'Resume' });
  fireEvent.keyDown(resume, { key: 'Enter' });
  fireEvent.click(resume);
  pass(32);
  expect(cents(gain())).toBeGreaterThan(half);
  expect(ticks()).toBe(0);
  pass(640);
  expect(slider()).toHaveValue('1');
});

it('finishes at the real close near eleven seconds even when frames arrive late', () => {
  open();
  for (let i = 0; i < 37 && !message(); i++) pass(300);
  expect(message()).toBe('This month’s stock gains would cover 14 of 16 expenses.');
  expect(ticks()).toBe(14);
  expect(cents(gain())).toBe(85609);
  expect(screen.getByText('$71.38 short')).toBeVisible();
});

it('stops on contact, even before a touch turns into a drag, or on a date key', () => {
  open();
  pass(1088);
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
  pass(1088);
  pass(1088);
  fireEvent.keyDown(slider(), { key: 'PageDown' });
  pass(5000);
  expect(slider()).toHaveValue('0');
  expect(ticks()).toBe(1);
});

it('keeps the replay button, ignores the second tap and ignores held Enter', () => {
  open();
  fireEvent.change(slider(), { target: { value: '26' } });
  const button = replay()!;
  button.focus();
  fireEvent.click(button);
  pass(144);
  fireEvent.click(button);
  expect(button).toHaveFocus();
  expect(button).toHaveTextContent('Pause');
  pass(960);
  expect(fireEvent.keyDown(button, { key: 'Enter', repeat: true })).toBe(false);
  pass(1088);
  expect(button).toHaveFocus();
  expect(slider()).toHaveValue('2');
});

it('keeps playing through Tab and modifier keys without saving a passing date', () => {
  open();
  pass(1088);
  fireEvent.keyDown(window, { key: 'Control' });
  fireEvent.keyDown(window, { key: 'Tab' });
  fireEvent.focus(slider());
  pass(1088);
  expect(slider()).toHaveValue('2');
  const holdings = screen.getByRole('link', { name: 'Holdings' });
  fireEvent.keyDown(holdings, { key: 'Enter' });
  fireEvent.click(holdings);
  expect(screen.getByText('Dec 27 snapshot')).toBeVisible();
});

it('plays on the first visit by way of Spending, then only on request', () => {
  open('/spending');
  link('Dashboard');
  expect(slider()).toHaveValue('0');
  pass(1088);
  expect(slider()).toHaveValue('1');
  link('Spending');
  link('Dashboard');
  expect(slider()).toHaveValue('26');
  expect(replay()).toBeVisible();
});

it('has nothing to play without stocks', () => {
  open('/#holdings');
  for (const symbol of ['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'NVDA']) {
    fireEvent.click(screen.getByRole('button', { name: 'Remove ' + symbol }));
  }
  link('Back to expenses');
  select('2026-11');
  expect(slider()).toHaveValue('29');
  expect(replay()).toBeNull();
  expect(document.querySelector('.replay')).toBeNull();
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
  pass(816);
  expect(slider()).toHaveValue('1');
});

it('replaces a run on month change and leaves intermediate days out of navigation history', () => {
  open();
  pass(400);
  select('2026-10');
  expect(slider()).toHaveValue('0');
  pass(1088);
  expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Fri Oct 2/));
  link('Holdings');
  expect(screen.getByText('Oct 31 snapshot')).toBeVisible();
  link('Back to expenses');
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
  link('Back to expenses');
  pass(400);
  expect(slider()).toHaveValue('26');
  expect(ticks()).toBe(14);
});

it('honours reduced motion on opening and month selection', () => {
  open('/', false);
  expect(message()).toBe('This month’s stock gains would cover 14 of 16 expenses.');
  expect(slider()).toHaveValue('26');
  expect(ticks()).toBe(14);
  select('2026-10');
  expect(message()).toBe('October’s stock gains would cover 12 of 18 expenses.');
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
