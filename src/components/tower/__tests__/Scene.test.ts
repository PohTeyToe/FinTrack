import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { sampleExpenses, sampleHoldings } from '../../../data/sampleData';
import { monthsBefore, toDayString } from '../../../utils/formatters';
import { gainOn, towerMonth, towerStocks } from '../../../utils/tower';
import { Book, Said, Scene, Target, Words } from '../Scene';

const today = new Date(2026, 11, 28, 12);
const day = toDayString(today);
const months = [0, 1, 2].map((back) => toDayString(monthsBefore(new Date(2026, 11, 1), back)).slice(0, 7));
const book: Book = {
  today: day, stocks: towerStocks(sampleHoldings(today)), months: months.map((m) => towerMonth(sampleExpenses(today), m, day)),
};

// Nothing is drawn, but everything that decides what would be drawn runs
let written: string[] = [];
beforeAll(() => {
  const does: Record<string, unknown> = { measureText: () => ({ width: 40 }), fillText: (words: string) => { written.push(words); } };
  const pen = new Proxy({}, { get: (_, key) => does[String(key)] ?? (() => {}), set: () => true });
  HTMLCanvasElement.prototype.getContext = (() => pen) as never;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

let scene: Scene;
let view: HTMLElement;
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
  view = document.createElement('div');
  scene = new Scene(view);
  scene.onSay = (words, how) => { said.push({ at: time, text: text(words), how }); };
  scene.onOpen = opened;
  scene.setBook(b); scene.layout(width, 772, 1, 0, 100); scene.start(calm);
};
/** A device that takes some time for each picture, which can depend on how the canvases are kept and on their size */
const device = (seconds: number, cost: (memory: boolean, sharp: number) => number, each: (at: number) => void = () => {}) => {
  const inside = scene as unknown as { frame: (now: number) => void; memory: boolean; dpr: number };
  for (let now = 1000; now < 1000 + seconds * 1000; now += cost(inside.memory, inside.dpr)) {
    time = (now - 1000) / 1000; inside.frame(now); each(time);
  }
  return { memory: inside.memory, sharp: inside.dpr, width: view.querySelector('canvas')!.width };
};
const onPhone = () => { start(); scene.layout(390, 712, 2, 0, 110); };
beforeEach(() => start());

it('shows a bill being paid within the first seconds', () => {
  pass(2);
  expect(said[0].text).toBe('Your stocks just paid the phone bill.');
  expect(scene.look().firm).toBeGreaterThan(0);
});

it('tells a different true thing every round, each in at most twelve seconds, and never stops', () => {
  const rounds: number[] = [0];
  let round = 0;
  pass(39.5, () => { const now = scene.look().round; if (now !== round) { round = now; rounds.push(time); } });
  expect(rounds.length).toBeGreaterThanOrEqual(5);
  rounds.slice(1).forEach((end, i) => expect(end - rounds[i], `round ${i}`).toBeLessThanOrEqual(12));
  const texts = said.filter((s) => s.how === 'film').map((s) => s.text);
  expect(texts).toEqual([
    'Your stocks just paid the phone bill.', '$53.77 is still open.', 'Microsoft’s gain paid the most: $301.08.',
    'Without Microsoft, $354.85 is open.', 'With 15 more Nvidia shares, all of December is paid.', 'October came $219.85 short.',
    'Dec 17: Apple takes $38.55 back.', 'Nvidia steps in for the groceries.', 'Without the supplies, all of December is paid.',
  ]);
  // There is always something under way
  let still = 0, longest = 0, last = '';
  pass(20, () => { const now = JSON.stringify(scene.look()); still = now === last ? still + 1 / 60 : 0; last = now; longest = Math.max(longest, still); });
  expect(longest).toBeLessThan(1.7);
});

it('lets every sentence of the film stand long enough to be read', () => {
  pass(75);
  let count = 0;
  const spoken = said.filter((s, i) => s.text !== said[i - 1]?.text); // said again, it is still the same sentence
  spoken.slice(0, -1).forEach((s, i) => {
    const words = s.text.split(' ').length;
    if (s.how !== 'film' || words < 4) return;
    count++;
    expect(spoken[i + 1].at - s.at, `"${s.text}" before "${spoken[i + 1].text}"`).toBeGreaterThanOrEqual(words * 0.2);
  });
  expect(count).toBeGreaterThan(10);
  // Afterwards it counts again, also where there are only a few bills
  const [december] = book.months;
  start({ ...book, months: [{ ...december, bills: december.bills.slice(0, 3) }] });
  pass(8);
  expect(said.some((s) => /^December: \d of \d bills? paid\.$/.test(s.text))).toBe(true);
});

it('never leaves a sentence standing that is no longer true', () => {
  let checked = 0;
  pass(60, () => {
    const now = said.at(-1), look = scene.look();
    if (!now) return;
    const open = now.text.match(/^(Without \w+, )?\$([\d.]+) is (still )?open/);
    if (open) { expect(look.left, now.text).toBe(Math.round(Number(open[2]) * 100)); checked++; }
    const count = now.text.match(/^(\w+): (\d+) of (\d+) bills? paid/);
    if (count) { expect(look.month, now.text).toBe({ December: '2026-12', November: '2026-11', October: '2026-10' }[count[1]]); expect([Number(count[2]), Number(count[3])]).toEqual([look.tight, scene.here().length]); checked++; }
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

it('opens on the latest day where there is nothing to play', () => {
  const [december] = book.months;
  start({ ...book, months: [{ ...december, bills: [] }] });
  expect(scene.look()).toMatchObject({ day: 28, spent: 0, film: false });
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

const oneBill = (day = 28): Book => {
  const [december] = book.months;
  return { ...book, own: true, stocks: [], months: [{ ...december, bills: [{ ...december.bills[0], id: 'rent', what: 'Rent', day, date: `2026-12-${String(day).padStart(2, '0')}`, cents: 145_000 }] }] };
};

it('has stocks offer themselves to a bill nobody pays, and takes them back when anybody does anything', () => {
  start(oneBill());
  pass(16);
  const offers = said.filter((x) => x.how === 'film').map((x) => x.text);
  expect(offers.slice(0, 3)).toEqual(['58 Microsoft shares would pay for it.', '61 Nvidia shares would pay for it.', '107 Apple shares would pay for it.']);
  until(() => scene.guest !== undefined && scene.left() === 0);
  const { stackX, stackW, ground } = scene.look();
  expect(scene.grab(1, stackX + stackW / 2, ground - 40)).toBe(false);
  expect(opened).toHaveBeenCalledExactlyOnceWith({ add: expect.stringMatching(/^[A-Z]+$/), shares: expect.any(Number) });
  expect(scene.guest).toBeUndefined();
  expect(scene.book.stocks).toEqual([]);
  expect(scene.look()).toMatchObject({ reach: 0, left: 145_000, on: 1 });
});

it('never rests on a page that is not whole, whatever little is on it', () => {
  const stock = (shares: number) => [{ ...book.stocks[4], id: 'mine', shares }];
  const pages: Book[] = [1, 15, 28].flatMap((day) => [oneBill(day), { ...oneBill(day), stocks: stock(61) }, { ...oneBill(day), stocks: stock(30) }]);
  for (const page of pages) {
    start(page);
    let still = 0, last = '';
    pass(45, () => {
      const look = scene.look(), now = JSON.stringify([look, scene.guest?.symbol]);
      still = now === last ? still + 1 / 60 : 0; last = now;
      if (still > 1) expect(look, `${page.stocks[0]?.shares ?? 0} shares, bill on the ${page.months[0].bills[0].day}.`).toMatchObject({ day: 28, on: 1 });
      expect(still).toBeLessThan(2.8);
    });
  }
});

it('says on which day a bill was paid', () => {
  start({ ...oneBill(1), stocks: [{ ...book.stocks[4], id: 'mine', shares: 61 }] });
  pass(6);
  expect(said.map((x) => x.text)).toContain('Paid on Dec 22: Rent.');
});

it('gathers small neighbours in one bag that is as tall as all of them', () => {
  const [december] = book.months;
  const bills = [145_000, 450, 1_290, 325, 3_000, 6_420, 510].map((cents, i) => ({ ...december.bills[0], id: `b${i}`, what: 'Thing', day: i + 1, date: `2026-12-0${i + 1}`, cents }));
  start({ ...book, own: true, months: [{ ...december, bills }] });
  scene.go('2026-12', 28);
  pass(3);
  const look = scene.look();
  expect(look.things.length).toBeLessThan(bills.length);
  expect(look.spent).toBe(bills.reduce((a, b) => a + b.cents, 0));
  scene.grab(1, look.pileX + look.pileW / 2, look.things[1]); scene.drop(1);
  expect(opened).toHaveBeenCalledExactlyOnceWith({ small: ['b1', 'b2', 'b3', 'b4'] });
});

it('names everything that is out', () => {
  scene.go('2026-12', 28);
  scene.take('MSFT', true); scene.take('AAPL', true);
  expect(said.at(-1)!.text).toBe('Without Apple and Microsoft: $559.30 open.');
  scene.take('MSFT', false);
  expect(said.at(-1)!.text).toMatch(/^Without Apple: /);
});

it('keeps a day for each of the two pages', () => {
  scene.go('2026-11', 9);
  const own = { ...oneBill(), stocks: [{ ...book.stocks[4], id: 'mine', shares: 61 }] };
  scene.setBook(own);
  pass(1.8);
  expect(scene.look()).toMatchObject({ month: '2026-12', day: 28, on: 1 });
  expect(said.at(-1)!.text).toBe('Your December: everything is paid.');
  scene.setBook(book);
  expect(scene.look()).toMatchObject({ month: '2026-11', day: 9 });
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

const on = (date: string): Book => {
  const now = new Date(`${date}T12:00:00`), at = toDayString(now);
  const names = [0, 1, 2].map((back) => toDayString(monthsBefore(new Date(now.getFullYear(), now.getMonth(), 1), back)).slice(0, 7));
  return { today: at, stocks: towerStocks(sampleHoldings(now)), months: names.map((m) => towerMonth(sampleExpenses(now), m, at)) };
};

it('never mixes the prices of two days', () => {
  for (const date of ['2027-01-21', '2026-12-28']) {
    start(on(date));
    pass(45, () => {
      const { stocks } = scene.book;
      if (scene.out.size || scene.shares.size) return;
      expect(scene.gains()).toEqual(stocks.map((s) => gainOn(scene.month, s.symbol, s.shares, scene.day, date)));
    });
  }
});

it('works the sentence out again after every interruption, whatever it was and whenever it came', () => {
  const sums = (when: string) => {
    const { text: now } = said.at(-1)!, look = scene.look();
    const open = now.match(/\$([\d,.]+) (is (still )?)?open/);
    if (open) expect(Math.round(Number(open[1].replace(/,/g, '')) * 100), `${when}: ${now}`).toBe(look.left);
    else expect(look.left, `${when}: ${now}`).toBe(0);
    expect(now, when).toMatch(/open\.|paid\.$/);
  };
  const ways: [string, () => void][] = [
    ['a click on a stock', () => { const l = scene.look(); if (scene.grab(1, l.stackX + l.stackW / 2, l.ground - 12)) scene.drop(1); scene.settings({ open: true }); scene.settings({ open: false }); }],
    ['a card', () => { scene.settings({ open: true }); scene.settings({ open: false }); }],
    ['a stock taken out', () => scene.take('GOOGL', true)],
    ['more shares', () => scene.tryShares('AAPL', 30)],
    ['another day', () => scene.go(scene.month.month, 7)],
    ['the day line', () => { const l = scene.look(); scene.grab(1, (l.trackA + l.trackB) / 2, l.trackY); scene.drop(1); }],
    ['Holdings', () => { scene.rest(); scene.settings({ away: true }); }],
  ];
  const december8 = on('2026-12-08');
  for (const [way, interrupt] of ways) {
    for (let at = 1; at < 44; at += 2.7) {
      start(at % 2 > 1 ? december8 : book);
      pass(at);
      interrupt();
      pass(0.4);
      sums(`${way} after ${at.toFixed(1)} s`);
    }
  }
}, 60_000);

it('writes only amounts into the picture that belong together, in every frame', () => {
  const money = (cents: number) => `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  for (const date of ['2027-01-21', '2026-12-28']) {
    start(on(date));
    pass(46, () => {
      written = [];
      (scene as unknown as { draw: (dt: number) => void }).draw(0);
      if (!scene.day) return;
      const when = `${date}: ${scene.month.month} ${scene.day}, "${said.at(-1)?.text}"`;
      // The sum on the line is the sum of the stocks beside it, and what is open is what it lacks
      expect(written, when).toContain(money(scene.gains().reduce((a, g) => a + g, 0)));
      const open = written.find((words) => / open$/.test(words));
      if (open) expect(open, when).toBe(`${money(scene.left())} open`);
    });
  }
}, 40_000);

it('keeps the figures around the picture in step with it, and with every conclusion at once', () => {
  start(on('2026-12-08'));
  const facts = () => [scene.month.month, scene.day, scene.reach(), scene.spent()].join();
  let read = '', behind = 0, longest = 0, conclusions = 0, concluded = false;
  scene.onChange = () => { read = facts(); };
  const tell = scene.onSay;
  scene.onSay = (words, how) => { tell(words, how); concluded ||= how === 'film'; };
  pass(46, () => {
    if (scene.guest) return;
    behind = read === facts() ? 0 : behind + 1 / 60;
    longest = Math.max(longest, behind);
    if (concluded) { conclusions++; expect(read, said.at(-1)!.text).toBe(facts()); }
    concluded = false;
  });
  expect(said.some((x) => /^With \d+ more Nvidia shares/.test(x.text))).toBe(true);
  expect(conclusions).toBeGreaterThan(6);
  expect(longest).toBeLessThan(0.6);
});

it('keeps the film on time on a device that is far too slow for it', () => {
  const heard = (ms: number) => { onPhone(); device(30, () => ms); return said.filter((x) => x.how === 'film').map(({ at, text: words }) => [words, at] as const); };
  const fast = heard(16), slow = heard(170);
  expect(slow.map(([words]) => words)).toEqual(fast.map(([words]) => words));
  slow.forEach(([words, at], i) => expect(Math.abs(at - fast[i][1]), words).toBeLessThan(0.6)); // after half a minute, at six pictures a second
});

it('goes on where it was after the page was away, instead of leaping', () => {
  onPhone();
  device(3, () => 16);
  const { day: at } = scene.look();
  (scene as unknown as { frame: (now: number) => void }).frame(60_000);
  expect(scene.look().day).toBeLessThanOrEqual(at + 1);
});

it.each([['fast', 8], ['usual', 16], ['saving power', 33.4]])('leaves everything as it is on a device that is %s', (_, ms) => {
  onPhone();
  expect(device(20, () => ms)).toEqual({ memory: false, sharp: 2, width: 780 });
  expect(scene.weak).toBe(false);
});

it('keeps the canvases in main memory where that helps, at full sharpness', () => {
  onPhone();
  expect(scene.weak).toBe(false);
  expect(device(12, (memory) => (memory ? 34 : 80))).toEqual({ memory: true, sharp: 2, width: 780 });
  expect(scene.weak).toBe(true); // and nothing around the picture slides any more
});

it('does not go back because the picture stands still for a while', () => {
  onPhone();
  let at = 0;
  expect(device(20, (memory) => (!memory ? 80 : at > 6 && at < 12 ? 16 : 34), (now) => { at = now; })).toMatchObject({ memory: true });
});

it('gets by with fewer pixels where main memory does not help, and never fewer than the page has', () => {
  onPhone();
  const weak = device(12, (memory, sharp) => (memory ? 90 : 20 * sharp * sharp));
  expect(weak).toMatchObject({ memory: false });
  expect(weak.sharp).toBeLessThan(1.4);
  expect(weak.width).toBe(Math.floor(390 * weak.sharp));
  onPhone();
  expect(device(12, () => 120)).toEqual({ memory: false, sharp: 1, width: 390 });
});

it('gets everything back when the device was only busy for a moment', () => {
  onPhone();
  let at = 0;
  for (const busy of [0.7, 1.2, 2]) {
    onPhone(); at = 0;
    expect(device(12, () => (at < busy ? 70 : 16), (now) => { at = now; }), `${busy} s`).toEqual({ memory: false, sharp: 2, width: 780 });
  }
});

it('still answers the hand in the same frame after the canvases were exchanged', () => {
  onPhone();
  device(3, (memory) => (memory ? 30 : 80));
  scene.go('2026-12', 28);
  pass(1);
  const { stackX, stackW, y } = scene.look();
  expect(scene.grab(1, stackX + stackW / 2, y[2])).toBe(true);
  scene.move(1, stackX - stackW, y[2]);
  expect(scene.look().out).toEqual(['MSFT']);
  expect(view.querySelectorAll('canvas')).toHaveLength(2);
});
