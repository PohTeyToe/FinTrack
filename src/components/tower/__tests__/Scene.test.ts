import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { sampleExpenses, sampleHoldings } from '../../../data/sampleData';
import { monthsBefore, toDayString } from '../../../utils/formatters';
import { towerMonth, towerStocks } from '../../../utils/tower';
import { Book, Said, Scene, Target, Words } from '../Scene';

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
let said: { at: number; text: string; how: Said }[];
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
  scene.onSay = (words, how) => { said.push({ at: time, text: text(words), how }); };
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
  pass(48, () => { const now = scene.look().round; if (now !== round) { round = now; rounds.push(time); } });
  expect(rounds.length).toBeGreaterThanOrEqual(6);
  rounds.slice(1).forEach((end, i) => expect(end - rounds[i], `round ${i}`).toBeLessThanOrEqual(12));
  const texts = said.filter((s) => s.how === 'film').map((s) => s.text);
  expect(texts).toEqual([
    'Your stocks just paid the phone bill.', '$53.77 is still open.', 'Microsoft’s gain paid the most: $301.08.',
    'Without Microsoft, $354.85 is open.', 'With 15 more Nvidia shares, all of December is paid.', 'October came $219.85 short.',
    'Dec 17: Apple takes $38.55 back.', 'Nvidia steps in for the groceries.', 'Without the supplies, all of December is paid.',
    'November’s groceries cost the most: $317.18.',
  ]);
  // There is always something under way
  let still = 0, longest = 0, last = '';
  pass(20, () => { const now = JSON.stringify(scene.look()); still = now === last ? still + 1 / 60 : 0; last = now; longest = Math.max(longest, still); });
  expect(longest).toBeLessThan(1.7);
});

it('never leaves a sentence standing that is no longer true', () => {
  let checked = 0;
  pass(60, () => {
    const now = said.at(-1), look = scene.look();
    if (!now) return;
    const open = now.text.match(/^(Without \w+, )?\$([\d.]+) is (still )?open/);
    if (open) { expect(look.left, now.text).toBe(Math.round(Number(open[2]) * 100)); checked++; }
    const count = now.text.match(/^(\w+): (\d+) of (\d+) bills? paid/);
    if (count) { expect(look.month, now.text).toBe({ December: '2026-12', November: '2026-11', October: '2026-10' }[count[1]]); expect(Number(count[2])).toBe(look.tight); checked++; }
    if (/, all of December is paid/.test(now.text)) { expect(look.left, now.text).toBe(0); checked++; }
    const pulled = now.text.match(/^(\d+) \w+ shares: \$([\d.]+) open/);
    if (pulled) { expect(look.left, now.text).toBe(Math.round(Number(pulled[2]) * 100)); expect(look.shares).toContain(Number(pulled[1])); checked++; }
    if (/short|cost the most|paid the most/.test(now.text)) { expect(look.day, now.text).toBeGreaterThanOrEqual(28); checked++; }
    // The phone gets two seconds, not eight
    if (now.text.includes('phone')) expect(time - now.at).toBeLessThan(3);
  });
  expect(checked).toBeGreaterThan(2000);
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
  pass(9.5);
  expect(scene.look().shares[0]).toBe(held);
  pass(1.4);
  expect(scene.look()).toMatchObject({ film: true, shares: [15, 8, 12, 5, 10], out: [] });
  expect(said.map((s) => s.text)).toContain('Everything back in its place.');
  // The round that was interrupted is not told again
  pass(1);
  expect(scene.look()).toMatchObject({ round: 2, month: '2026-10' });
});

it('gives the bill in the glove back, whatever interrupts the film', () => {
  const interruptions: [string, () => void][] = [
    ['a key on the days', () => { scene.go('2026-12', 28); scene.go('2026-12', 27); }],
    ['a card', () => scene.settings({ open: true })],
    ['a stock', () => scene.take('AAPL', false)],
    ['the way to Holdings', () => scene.rest()],
    ['less motion', () => scene.settings({ calm: true })],
  ];
  for (const [name, interrupt] of interruptions) {
    start();
    until(() => said.some((s) => s.text.startsWith('Without the supplies')));
    pass(0.5);
    expect(scene.spent(), name).toBe(92747 - 6180);
    interrupt();
    expect(scene.spent(), name).toBe(92747);
  }
});

it('opens on the latest day when there is no story to play', () => {
  const [december] = book.months;
  start({ ...book, stocks: [], months: [{ ...december, bills: [{ ...december.bills[0], day: 28, date: '2026-12-28' }] }] });
  expect(scene.look()).toMatchObject({ day: 28, spent: 4500, on: 1 });
  expect(said.at(-1)!.text).toBe('Now add a stock that pays for it.');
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
  pass(14);
  expect(scene.look().day === at && scene.look().month === month).toBe(false);
});

it('shows the answer at once to people who asked for less motion', () => {
  start(book, 390, true);
  expect(scene.look()).toMatchObject({ month: '2026-12', day: 28, tight: 14, on: 16, film: false });
  expect(said.at(-1)!.text).toBe('$53.77 is still open.');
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

it('has nothing to play without stocks', () => {
  start({ ...book, stocks: [] });
  pass(8);
  expect(scene.look()).toMatchObject({ film: false, reach: 0 });
});

it('keeps a page with one bill and one stock alive, with something else that is true every round', () => {
  const [december] = book.months;
  const own = (shares: number): Book => ({
    ...book, own: true, stocks: [{ ...book.stocks[4], id: 'mine', shares }],
    months: [{ ...december, bills: [{ ...december.bills[0], id: 'rent', what: 'Rent', day: 28, date: '2026-12-28', cents: 145_000 }] }],
  });
  const told = (shares: number) => { start(own(shares)); pass(32); return said.filter((x) => x.how === 'film').map((x) => x.text); };
  const enough = told(80);
  expect(enough.slice(0, 2)).toEqual(['Your December: everything is paid.', 'Nvidia’s gain paid $1,450.00.']);
  expect(enough).toContain('61 Nvidia shares would have been enough.');
  expect(enough.some((x) => /^Dec \d+: Nvidia gains \$[\d,.]+, the best day\.$/.test(x))).toBe(true);
  const short = told(40);
  expect(short[0]).toBe('Your December: $492.00 is still open.');
  expect(short).toContain('With 21 more Nvidia shares, all of December is paid.');
  let still = 0, longest = 0, last = '';
  pass(30, () => { const now = JSON.stringify(scene.look()); still = now === last ? still + 1 / 60 : 0; last = now; longest = Math.max(longest, still); });
  expect(longest).toBeLessThan(2);
});

it('lets losses bite off the top, so that what is left is what pays', () => {
  scene.go('2026-10', 1);
  pass(3);
  const gains = scene.gains();
  expect(gains.filter((g) => g < 0).length).toBeGreaterThan(0);
  expect(scene.look().reach).toBe(gains.reduce((a, g) => a + g, 0));
  // Everything that can be taken hold of is above the bar with the days
  scene.look().y.forEach((y) => expect(y).toBeLessThanOrEqual(scene.look().ground));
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
  expect(said.map((s) => s.text)).toContain('Nvidia’s gain paid $45.00.');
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
