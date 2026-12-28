import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { sampleExpenses, sampleHoldings } from '../../../data/sampleData';
import { monthsBefore, toDayString } from '../../../utils/formatters';
import { towerMonth, towerStocks } from '../../../utils/tower';
import { Book, Scene, Target, Words } from '../Scene';

const today = new Date(2026, 11, 28, 12);
const day = toDayString(today);
const months = [0, 1, 2].map((back) => toDayString(monthsBefore(new Date(2026, 11, 1), back)).slice(0, 7));
const book: Book = {
  today: day, stocks: towerStocks(sampleHoldings(today)), months: months.map((m) => towerMonth(sampleExpenses(today), m, day)),
};

// Nothing is drawn, but everything that decides what would be drawn runs
beforeAll(() => {
  const pen = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 40 }) : () => {}), set: () => true });
  HTMLCanvasElement.prototype.getContext = (() => pen) as never;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

let scene: Scene;
let said: { at: number; text: string }[];
let time: number;
const opened = vi.fn<(target: Target) => void>();
const text = (words: Words) => words.map((w) => (typeof w === 'string' ? w : w.name)).join('');
const pass = (seconds: number, each: () => void = () => {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) { scene.advance(1 / 60); time += 1 / 60; each(); }
};
const until = (done: () => boolean, most = 90) => { for (let i = 0; i < most * 60 && !done(); i++) pass(1 / 60); expect(done()).toBe(true); };
const start = (b = book, width = 1440, calm = false) => {
  said = []; time = 0; opened.mockClear();
  scene = new Scene(document.createElement('canvas'), document.createElement('canvas'));
  scene.onSay = (words) => { said.push({ at: time, text: text(words) }); };
  scene.onOpen = opened;
  scene.setBook(b); scene.layout(width, 772, 1, 0, 100); scene.start(calm);
};
beforeEach(() => start());

it('shows a bill being paid within the first seconds', () => {
  pass(2);
  expect(said[0].text).toBe('Your stocks just paid the phone bill.');
  expect(scene.look().tight).toBeGreaterThan(0);
});

it('tells a different true thing every round, each in at most twelve seconds, and never stops', () => {
  const rounds: number[] = [0];
  let round = 0;
  pass(76, () => { const now = scene.look().round; if (now !== round) { round = now; rounds.push(time); } });
  expect(rounds.length).toBeGreaterThanOrEqual(8);
  rounds.slice(1).forEach((end, i) => expect(end - rounds[i], `round ${i}`).toBeLessThanOrEqual(12));
  const texts = said.map((s) => s.text);
  expect(new Set(texts).size).toBe(texts.length);
  expect(texts).toEqual(expect.arrayContaining([
    'Microsoft paid the most: $301.08.', 'Without Microsoft, $354.85 is left to pay.', 'October came $219.85 short.',
    'Dec 17: Apple takes $38.55 back.', 'Nvidia stepped in for the groceries.', 'Without the supplies, December is paid.',
  ]));
  // There is always something under way
  let still = 0, longest = 0, last = '';
  pass(20, () => { const now = JSON.stringify(scene.look()); still = now === last ? still + 1 / 60 : 0; last = now; longest = Math.max(longest, still); });
  expect(longest).toBeLessThan(2.4);
});

it('gives way to a hand in the middle of the film, in the same frame, and goes on afterwards', () => {
  until(() => scene.out.size > 0); // the film has just taken Microsoft out
  const { stackX, stackW, y } = scene.look();
  expect(scene.grab(1, stackX + stackW / 2, y[0])).toBe(true);
  scene.move(1, stackX + stackW / 2 + 3, y[0] - 120);
  expect(scene.look().shares[0]).toBeGreaterThan(15); // before another frame has passed
  const held = scene.look().shares[0];
  pass(6);
  expect(scene.look().shares[0]).toBe(held); // nothing goes on while it is held
  expect(scene.look().film).toBe(false);
  scene.drop(1);
  pass(3.5);
  expect(scene.look().shares[0]).toBe(held);
  pass(1.4);
  expect(scene.look()).toMatchObject({ film: true, shares: [15, 8, 12, 5, 10], out: [] });
  expect(said.map((s) => s.text)).toContain('Everything back in its place.');
});

it('takes a stock out sideways, stretches it upwards and opens it on a tap', () => {
  scene.go('2026-12', 28);
  pass(1);
  const at = scene.look(), x = at.stackX + at.stackW / 2;
  scene.grab(1, x, at.y[2]); scene.move(1, x - at.stackW * 0.6, at.y[2] + 5);
  expect(scene.look()).toMatchObject({ out: ['MSFT'], left: 35485 });
  scene.move(1, x, at.y[2]); // and back again without letting go
  expect(scene.look().out).toEqual([]);
  scene.drop(1);
  pass(0.8);
  scene.grab(1, x, at.y[2]); scene.move(1, x + 2, at.y[2] - 100); scene.drop(1);
  expect(scene.look().shares[2]).toBeGreaterThan(12);
  expect(opened).not.toHaveBeenCalled();
  scene.grab(1, x, scene.look().y[4]); scene.drop(1);
  expect(opened).toHaveBeenCalledExactlyOnceWith({ stock: 'NVDA' });
});

it('lifts a bill out of the pile and opens one on a tap', () => {
  scene.go('2026-12', 28);
  pass(1.5);
  const { pileX, pileW, things } = scene.look(), x = pileX + pileW / 2;
  scene.grab(1, x, things[2]); scene.move(1, x - 80, things[2] - 90);
  expect(scene.spent()).toBe(92747 - 12815);
  expect(said.at(-1)!.text).toBe('Without the transit pass, everything is paid.');
  scene.drop(1);
  expect(scene.spent()).toBe(92747);
  pass(1);
  scene.grab(1, x, things[2]); scene.drop(1);
  expect(opened).toHaveBeenCalledExactlyOnceWith({ bill: 'sample-0-3' });
});

it('pulls through the days and ignores a second finger', () => {
  pass(3);
  const { trackA, trackB, trackY } = scene.look();
  scene.grab(1, trackA, trackY);
  expect(scene.grab(2, trackB, trackY)).toBe(false);
  scene.move(2, trackB, trackY);
  expect(scene.day).toBe(1);
  scene.move(1, trackB + 60, trackY);
  expect(scene.day).toBe(28);
});

it.each([['paused'], ['away'], ['open']] as const)('stands still while %s', (why) => {
  pass(3);
  scene.settings({ [why]: true });
  const { day: at, month } = scene.look();
  pass(10);
  expect(scene.look()).toMatchObject({ day: at, month });
  scene.settings({ [why]: false });
  pass(6);
  expect(scene.look().day === at && scene.look().month === month).toBe(false);
});

it('shows the answer at once to people who asked for less motion', () => {
  start(book, 390, true);
  expect(scene.look()).toMatchObject({ month: '2026-12', day: 28, tight: 14, on: 16, film: false });
  expect(said.at(-1)!.text).toBe('$53.77 is left to pay.');
  const { stackX, stackW, y } = scene.look();
  scene.grab(1, stackX + stackW / 2, y[0]); scene.move(1, stackX - stackW, y[0]); scene.drop(1);
  expect(scene.look()).toMatchObject({ out: ['AAPL'], film: false });
});

it('comes to rest on the latest day for Holdings, not on one it was passing', () => {
  pass(4);
  expect(scene.day).toBeLessThan(28);
  scene.rest();
  expect(scene.look()).toMatchObject({ month: '2026-12', day: 28 });
  expect(scene.bookmark()).toMatchObject({ month: null, day: null });
});

it('has nothing to play without stocks, and tells one story only once', () => {
  start({ ...book, stocks: [] });
  pass(8);
  expect(scene.look()).toMatchObject({ film: false, reach: 0 });
  const [december] = book.months;
  start({ ...book, stocks: book.stocks.slice(0, 1), months: [{ ...december, bills: december.bills.slice(0, 1) }] });
  pass(40);
  expect(said.filter((s) => s.text.startsWith('Apple paid the most'))).toHaveLength(1);
});

it('keeps the top of the stack in the picture however fast it climbs', () => {
  const [december, ...rest] = book.months;
  for (const shares of [1, 60, 5000]) {
    const own = { ...book, stocks: [{ ...book.stocks[4], shares }], months: [{ ...december, bills: december.bills.slice(-1) }, ...rest] };
    start(own);
    // The middle of a stack that fits is never above the middle of the room
    pass(9, () => expect(scene.look().y[0]).toBeGreaterThan(scene.look().ground / 2 - 8));
  }
});

it('starts its film on a page that became your own', () => {
  pass(30);
  const [december] = book.months;
  const mine = [{ ...book.stocks[4], id: 'mine', shares: 60 }];
  scene.setBook({ ...book, stocks: mine, months: [{ ...december, bills: [{ ...december.bills[0], id: 'rent', what: 'Rent' }] }] });
  said = [];
  pass(18);
  expect(said.map((s) => s.text)).toContain('Nvidia paid the most: $45.00.');
});

it('follows a bill or a stock that is added, changed or taken away while it runs', () => {
  pass(5);
  const [december, ...rest] = book.months;
  const rent = { id: 'rent', what: 'Rent', category: 'bills' as const, date: '2026-12-02', day: 2, cents: 1_290_000 };
  const bills = [december.bills[0], rent, ...december.bills.slice(1)];
  scene.setBook({ ...book, months: [{ ...december, bills }, ...rest] });
  scene.go('2026-12');
  pass(2);
  expect(scene.spent()).toBe(92747 + 1_290_000);
  scene.setBook({ ...book, stocks: book.stocks.slice(1) });
  pass(3);
  expect(scene.gains()).toHaveLength(4);
  expect(scene.spent()).toBe(92747);
  expect(Number.isFinite(scene.look().ground + scene.look().y[0])).toBe(true);
});
