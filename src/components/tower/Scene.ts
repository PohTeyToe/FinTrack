import { priceHistory } from '../../data/sampleData';
import { parseDay } from '../../utils/formatters';
import { paidBy, sum, TowerBill, TowerMonth } from '../../utils/tower';
import { monthName, shortDay } from '../../utils/shortDay';
import { BAG, lookOf } from './art';
import { Picture } from './Picture';
import { mainMonth, storiesOf, Story } from './stories';
import { Book, clamp, Hold, ROWS, Spot, Target, Thing, usd } from './Towers';

export type { Book, Target } from './Towers';
/** Where a page was left: a day someone chose, or simply the next round */
export interface Mark { month: string | null; day: number | null; round: number }
export type Marks = { own?: Mark; example?: Mark };
/** Words, with the stocks in them by symbol so that they can carry their colour */
/** A conclusion of the film, a mere change of scene, the count while a month builds, or the answer to a hand */
export type Said = 'film' | 'turn' | 'count' | 'hand';
export type Words = (string | { symbol: string; name: string })[];

const FILM = -1; // the hand of the film, where a pointer has its id
/** Longest step of the film and the physics, in seconds. A late picture takes several */
const LONGEST = 0.017;
/** In ms: no picture for so long means that the page was away */
const PAUSE = 600;
/** In ms between pictures: too late, what to aim for, and time to spare. A phone that saves power keeps to 33 */
const LATE = 38, AIM = 24, SPARE = 18;
const QUIET = 10; // seconds after a hand before the film goes on
const SOON = 3.2; // and after something was added, which the film has to show
const ease = (u: number) => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v); };
type Film = Generator<number, void, void>;
const LEAN = [-1, 0.7, 0.45, -1.3, 1, -0.7, 1.1, -1.2, 0.6, -0.8, 1.1, -1, 0.9, -0.8, 1, -1.2];

/** What happens with it: the book that is open, the film, and the hand that takes over */
export class Scene extends Picture {
  /** The page around the picture follows: at once after a hand, when there is time during the film */
  onChange: (film?: boolean) => void = () => {};
  /** What there is to say now, and why */
  onSay: (words: Words, how: Said) => void = () => {};
  onOpen: (target: Target) => void = () => {};

  // ---------- Film ----------
  private film: Film | null = null;
  private wait = 0;
  private quiet = 0;
  private round = 0;
  private stories: Story[] = [];
  private raf = 0;
  private last = 0;
  private awake = 0;
  private started = false;
  /** Height for the towers when no card covers any of it */
  private fullRoom = 0;
  private telling = false;
  /** The sentence counts the paid bills while a month builds */
  private counting = false;
  private counted = '';
  /** Whether the film shows the piece that is still missing */
  private showOpen = false;
  /** Nothing falls yet: something else is still on its way out */
  private hush = 0;
  /** What to do next is said once the first thing has landed */
  private speakUp = false;
  /** Something was added just now */
  private added = false;

  // ---------- The book ----------

  /** `shows` is the month of a bill that was just added */
  setBook(book: Book, shows?: string) {
    this.dismiss();
    const turned = this.started && Boolean(book.own) !== Boolean(this.book.own);
    if (turned) this.leaveMark();
    const mark = turned ? this.marks[book.own ? 'own' : 'example'] : undefined;
    const fresh = turned || (this.started && !this.overlaps(book));
    if (fresh) this.wipe();
    const old = new Map(this.blocks.map((b, i) => [b.id, { b, i }]));
    const kept = new Set(book.stocks.map((s) => s.id));
    this.blocks.forEach((b, i) => {
      if (kept.has(b.id) || b.h <= 0) return;
      const { symbol, name } = this.book.stocks[i];
      this.throwOff(symbol, b.y, b.h, name);
    });
    const same = book.stocks.length === this.book.stocks.length && book.stocks.every((s, i) => s.id === this.book.stocks[i].id);
    this.blocks = book.stocks.map((s) => old.get(s.id)?.b
      ?? { id: s.id, h: 0, vh: 0, y: 0, vy: 0, x: 0, vx: 0, sink: 0, vs: 0, inn: 1, press: 0, peek: 0 });
    if (!same) this.owner = this.owner.map((o) => (o < 0 ? -1 : book.stocks.findIndex((s) => s.id === this.book.stocks[o]?.id)));
    // What was tried by hand belongs to that very row. A saved change of its shares replaces it
    for (const o of this.book.stocks) {
      const now = book.stocks.find((s) => s.id === o.id);
      if (!now) this.out.delete(o.symbol);
      if (now?.shares !== o.shares) this.shares.delete(o.symbol);
    }
    const count = (b: Book) => b.stocks.length + b.months.reduce((n, m) => n + m.bills.length, 0);
    this.added = this.started && Boolean(book.own) && (fresh || count(book) > count(this.book));
    const atEnd = this.day >= this.month.days;
    this.book = book;
    this.prices = book.stocks.map((s) => priceHistory(s.symbol, parseDay(book.today)));
    const month = book.months.find((m) => m.month === (shows ?? (turned ? mark?.month : this.month.month))) ?? mainMonth(book.months);
    if (turned || month.month !== this.month.month) this.place(month, shows ? month.days : clamp(mark?.day ?? month.days, 1, month.days));
    else { this.month = month; this.setDay(atEnd || this.added ? month.days : Math.min(this.day, month.days)); this.lay(); }
    this.stories = storiesOf(book.months, book.stocks, book.today, book.own);
    // A page in quite another size needs no slow camera
    const w = this.W ? this.wantedScale() : this.scale;
    if (w < this.scale * 0.45 || w > this.scale * 2.2) { this.scale = w; this.vscale = 0; }
    if (this.started) { this.stopFilm(); if (turned) this.round = mark?.round ?? 0; else if (!same) this.round = 0; this.about = undefined; this.wait = 0; this.glove.seen = 0; this.quiet = this.added || (turned && !mark?.day) ? SOON : QUIET; this.hold = null; this.speakUp = this.hush > 0; if (this.speakUp) this.say([this.titleOf(month)], 'turn'); else this.consequence(); this.onChange(); }
    this.wake();
  }

  /** Whether anything of the open book is in another one */
  private overlaps(book: Book) {
    const bills = new Set(this.book.months.flatMap((m) => m.bills.map((b) => b.id))), stocks = new Set(this.book.stocks.map((s) => s.id));
    return (!bills.size && !stocks.size) || book.stocks.some((s) => stocks.has(s.id)) || book.months.some((m) => m.bills.some((b) => bills.has(b.id)));
  }
  /** Another page: the old picture has stepped aside as a whole, so nothing of it falls about here */
  private wipe() {
    this.things = []; this.leaving = []; this.slabs = []; this.blocks = []; this.hold = null; this.spot = null;
    this.front.fill(0); this.tail.fill(0); this.owner.fill(-1); this.dim = 0;
    this.out.clear(); this.shares.clear(); this.drafts.clear();
    this.hush = this.opts.calm ? 0 : 1.05;
  }
  /** Every page keeps its own day */
  marks: Marks = {};
  leaveMark() { this.marks[this.book.own ? 'own' : 'example'] = this.bookmark(); }
  /** A stock that offers itself. It is not held, and goes when anybody does anything */
  private invite(symbol: string, name: string) {
    this.book = { ...this.book, stocks: [...this.book.stocks, { id: `try-${symbol}`, symbol, name, shares: 0, guest: true }] };
    this.prices.push(priceHistory(symbol, parseDay(this.book.today)));
    this.blocks.push({ id: `try-${symbol}`, h: 0, vh: 0, y: 0, vy: 0, x: 0, vx: 0, sink: 0, vs: 0, inn: 1, press: 0, peek: 0 });
  }
  get guest() { return this.book.stocks.find((s) => s.guest); }
  private dismiss() {
    const at = this.book.stocks.findIndex((s) => s.guest); if (at < 0) return;
    this.shares.delete(this.book.stocks[at].symbol);
    this.book = { ...this.book, stocks: this.book.stocks.filter((s) => !s.guest) };
    this.prices.splice(at, 1); this.blocks.splice(at, 1);
    this.owner = this.owner.map((o) => (o === at ? -1 : o > at ? o - 1 : o));
    for (let k = 0; k < ROWS; k++) if (this.owner[k] < 0) this.front[k] = this.tail[k] = 0;
  }
  /** Puts a month on the ground, on one of its days */
  private place(month: TowerMonth, day: number) {
    this.things.forEach((t) => { if (!t.gone) { t.on = false; this.leaving.push(t); } });
    this.things = [];
    this.month = month;
    this.lay();
    this.setDay(day);
  }

  private lay() {
    const old = new Map(this.things.map((t) => [t.id, t]));
    let nth = 0;
    const alone = this.month.bills.map((b) => ({ b, look: lookOf(b.what, b.category, b.what === 'Grocery shopping' ? nth++ : 0) }));
    // Neighbours that would each be a scribble lie in one bag, as tall as all of them together
    const all = Math.max(1, sum(this.month.bills.map((b) => b.cents)), sum(this.book.stocks.map((_, i) => Math.max(0, this.gainAt(i, this.month.days))))) / 100;
    const px = (cents: number) => (cents / 100) * (this.fullRoom / (all * 1.05)), least = this.book.own ? (this.phone ? 12 : 13) : this.phone ? 7 : 8;
    const rows: { b: Omit<TowerBill, 'cents'> & { cents: number }; look: Thing['look']; parts?: TowerBill[] }[] = [];
    for (let i = 0; i < alone.length;) {
      let j = i; while (this.fullRoom && j < alone.length && px(alone[j].b.cents) < least) j++;
      if (j - i < 2) { rows.push(alone[i]); i++; continue; }
      const parts = alone.slice(i, j).map((a) => a.b);
      rows.push({ b: { ...parts[0], id: `small-${parts[0].id}` }, look: BAG, parts }); i = j;
    }
    this.things = rows.map(({ b, look, parts }, i) => {
      const was = old.get(b.id);
      if (was) { old.delete(b.id); return Object.assign(was, b, { look, parts }); }
      return { ...b, look, parts, on: false, gone: true, y: 0, vy: 0, x: 0, vx: 0, turn: 0, vt: 0, squash: 0, vq: 0, tight: false, lean: LEAN[i % LEAN.length], label: 0 };
    });
    old.forEach((t) => { if (!t.gone) { t.on = false; t.vy = 0; this.leaving.push(t); } });
    // Rows fine enough for the smallest bill, and enough of them for the tallest tower
    const tallest = Math.max(300, sum(this.month.bills.map((b) => b.cents)) / 100, ...[this.month.days].map((d) => sum(this.book.stocks.map((_, i) => Math.max(0, this.gainAt(i, d)))) / 100));
    this.regrid(tallest * 1.6 / ROWS);
  }

  private regrid(rung: number) {
    if (Math.abs(rung / this.rung - 1) < 0.3 && rung <= this.rung * 1.1) return;
    const [f, t, o, was] = [this.front, this.tail, this.owner, this.rung];
    this.front = new Float32Array(ROWS); this.tail = new Float32Array(ROWS); this.owner = new Int8Array(ROWS).fill(-1);
    for (let r = 0; r < ROWS; r++) {
      const q = Math.floor(((r + 0.5) * rung) / was);
      if (q < ROWS) { this.front[r] = f[q]; this.tail[r] = t[q]; this.owner[r] = o[q]; }
    }
    this.rung = rung;
  }

  /** Where the film is, for whoever reads the page instead of watching it */
  private told = 0;
  private toldOf = '';
  /** The figures around the picture follow it: with every conclusion at once, otherwise twice a second */
  private follow(now = false) {
    if (!this.film || this.guest) return;
    const facts = [this.month.month, this.day, this.reach(), this.spent()].join();
    if (facts === this.toldOf || (!now && this.told < 0.5)) return;
    this.told = 0; this.toldOf = facts; this.onChange(true);
  }
  private setDay(day: number) { this.day = day; }

  // ---------- What the page can ask for ----------

  /** A day or month chosen outside the picture */
  go(month: string, day?: number) {
    const m = this.book.months.find((b) => b.month === month);
    if (!m) return;
    this.interrupt();
    if (m !== this.month) this.place(m, clamp(day ?? m.days, 1, m.days));
    else this.setDay(clamp(day ?? m.days, 1, m.days));
    this.about = undefined;
    this.changed();
  }
  tryShares(symbol: string, shares: number) {
    this.interrupt(); this.out.delete(symbol);
    if (this.book.stocks.find((s) => s.symbol === symbol)?.shares === shares) this.shares.delete(symbol); else this.shares.set(symbol, shares);
    this.about = symbol; this.changed();
  }
  take(symbol: string, out: boolean) {
    this.interrupt(); if (out) this.out.add(symbol); else this.out.delete(symbol); this.about = symbol; this.changed();
  }
  draft(id: string, cents: number | null) {
    if (cents === null) this.drafts.delete(id); else this.drafts.set(id, cents);
    this.interrupt(); this.about = undefined; this.changed();
  }
  /** Comes to rest on the latest day, not on one the film was passing */
  rest() {
    if (!this.film && this.quiet > 0) return;
    this.stopFilm(); this.wait = 0; this.glove.seen = 0; this.hang = 0; this.spot = null; this.out.clear(); this.shares.clear();
    const m = mainMonth(this.book.months); if (!m) return;
    if (m !== this.month) this.place(m, m.days); else this.setDay(m.days);
    this.about = undefined; this.changed();
  }
  /** What to come back to: a day someone chose, or simply the next round */
  bookmark() { return this.film || this.quiet <= 0 ? { month: null, day: null, round: this.round } : { month: this.month.month, day: this.day, round: this.round }; }
  /** One thing stands out, the rest steps back */
  light(target: Target | Spot | null) {
    const spot = !target || 'add' in target ? null : 'bill' in target ? { bills: [target.bill] } : 'small' in target ? { bills: target.small } : target;
    if (spot) this.lastSpot = spot;
    this.spot = spot; this.wake();
  }
  settings(next: Partial<Scene['opts']>) {
    const was = this.opts;
    this.opts = { ...was, ...next };
    if (!this.g) this.opts.calm = true;
    if (was.open && !this.opts.open) this.quiet = this.added ? SOON : QUIET;
    // Reading a card is a visit like any other
    if (!was.open && this.opts.open && this.film) { this.interrupt(); this.about = undefined; this.changed(); }
    if (this.opts.calm && !was.calm) { this.stopFilm(); this.glove.seen = 0; this.finish(); }
    this.wake();
  }
  focus(target: Scene['focused']) { this.focused = target; this.wake(); }
  dayAt(x: number) { return clamp(Math.round(1 + ((x - this.trackA) / (this.trackB - this.trackA)) * (this.month.days - 1)), 1, this.month.days); }

  /** Everything at once where it belongs */
  private finish() {
    if (this.day < 1) this.setDay(this.month.days);
    if (!this.g || !this.W) return;
    this.hang = 0; this.slabs = []; this.leaving = [];
    for (let i = 0; i < 420; i++) { this.step(1 / 120); this.flow(1 / 60); }
    this.dayShown = Math.max(1, this.day); this.dim = this.spot ? 1 : 0; this.gapOpen = 1;
  }

  /** A round that was begun is not told again */
  private stopFilm() {
    this.dismiss();
    this.speakUp = false;
    if (this.telling) this.round++;
    this.telling = this.counting = false; this.film = null; this.glove.seen = 0;
    if (this.hold?.id === FILM) this.hold = null; // a bill in the glove goes back onto its pile
  }
  /** The stock the last thing done by hand was about */
  private about?: string;
  /**
   * Everything that is not the film ends here, whatever interrupted it. The sentence is worked out again
   * from what is on the screen, so that none can stay that is no longer true
   */
  private changed() {
    if (!this.film && !this.speakUp) this.consequence(this.about);
    this.wake(); this.onChange();
  }
  private interrupt() {
    this.stopFilm(); this.wait = 0; this.quiet = QUIET; this.hang = 0; this.glove.seen = 0;
    if (!this.opts.open) this.spot = null;
    this.setDay(Math.max(1, this.day));
  }

  // ---------- Words ----------

  private stockWord(i: number) { const { symbol, name } = this.book.stocks[i]; return { symbol, name }; }
  private billWord(id: string) {
    const thing = this.things.find((t) => this.holds(t, id)), name = thing?.parts && thing.id === id ? this.nameOf(thing) : (thing?.parts ? '' : thing?.look.name) || (this.month.bills.find((b) => b.id === id)?.what ?? '');
    const bill = this.month.bills.find((b) => b.id === id);
    return !bill || name !== bill.what ? name.toLowerCase() : name;
  }
  private say(words: Words, how: Said = 'film') { if (how !== 'count') this.counting = false; this.onSay(words, how); if (how === 'film') this.follow(true); }
  private consequence(symbol?: string) {
    const l = this.left(), last = this.day >= this.month.days, open = `${usd(l)} is still open.`;
    const i = this.book.stocks.findIndex((s) => s.symbol === symbol);
    const mine = this.book.own ? `Your ${monthName(this.month.month)}` : '';
    // A month without bills, while others have some
    if (!this.month.bills.length && this.book.stocks.length && this.book.months.some((m) => m.bills.length)) {
      return this.say([`${mine || monthName(this.month.month)}: ${usd(Math.abs(this.reach()))} ${this.reach() < 0 ? 'lost' : 'gained'}, no bills.`], 'hand');
    }
    if (!this.month.bills.length || !this.book.stocks.length) {
      const next = this.month.bills.length ? 'Now add a stock that pays for it.' : this.book.stocks.length ? 'Now add a bill.' : 'It starts with a bill.';
      return this.say([mine ? `${mine}. ${next}` : next], 'hand');
    }
    if (!this.here().length) return this.say([], 'hand');
    const lifted = this.hold?.thing;
    if (lifted) return this.say([`Without the ${this.billWord(lifted.id)}, `, l ? `${usd(l)} is open.` : 'everything is paid.'], 'hand');
    if (i < 0) return this.say([l ? (mine ? `${mine}: ${open}` : open) : last ? (mine ? `${mine}: everything is paid.` : `All of ${monthName(this.month.month)} is paid.`) : 'Everything so far is paid.'], 'hand');
    const rest = l ? `${usd(l)} open.` : 'everything is paid.';
    // Everything that is out is named, not only the last one
    const out = this.book.stocks.flatMap((_, k) => (this.isOut(k) ? [k] : []));
    if (out.length && !this.shares.has(symbol!)) {
      return this.say(['Without ', ...(out.length > 2 ? [`${out.length} stocks`] : out.flatMap((k, n) => (n ? [' and ', this.stockWord(k)] : [this.stockWord(k)]))), `: ${rest}`], 'hand');
    }
    const n = this.sharesOf(i); this.say([`${n} `, this.stockWord(i), ` ${n === 1 ? 'share' : 'shares'}: ${rest}`], 'hand');
  }

  // ---------- The film: one take, every round something else ----------

  private titleOf(m: TowerMonth) { return `${this.book.own ? 'Your ' : ''}${monthName(m.month)}.`; }
  private *clear(month: TowerMonth): Film {
    this.showOpen = false;
    if (this.month === month && this.day === 0) return;
    // A new start says which month it is, and nothing old stays standing
    this.say([this.titleOf(month)], 'turn');
    if (this.month === month) {
      const from = this.day;
      for (let d = from - 1; d >= 0; d -= Math.max(1, Math.round(from / 18))) { this.setDay(d); yield 0.028; }
      this.setDay(0);
    } else { this.place(month, 0); this.onChange(true); }
    yield 0.42;
  }
  private lands(d: number) { return this.month.bills.some((b) => b.day === d); }
  /** Lets the days pass. The first bills come one by one, then it gets going */
  private *days(to: number, seconds: number, brief = false): Film {
    const from = this.day + 1, landing = [...new Set(this.month.bills.map((b) => b.day))];
    const weight = (d: number) => (!this.lands(d) ? 0.12 : brief ? 1 : [3, 2.2, 2, 1.5][landing.indexOf(d)] ?? 1);
    let all = 0; for (let d = from; d <= to; d++) all += weight(d);
    this.showOpen = false; this.counted = '';
    let full = this.covered(), stood = Infinity; // for how long the page's first sentence has been there
    for (let d = from; d <= to; d++) {
      this.setDay(d);
      const t = (weight(d) * seconds) / (all || 1), first = !brief && this.round === 0 && d === 1 && this.lands(d);
      if (first) {
        yield t * 0.72;
        const [bill] = this.things;
        if (bill?.tight) this.say(['Your stocks just paid the ', `${this.billWord(bill.id)}${bill.what.endsWith(' bill') ? ' bill' : ''}.`]);
        yield t * 0.28;
        stood = t * 0.28;
      } else if (this.month.bills.length <= 3 && !brief && d < to) {
        // Few bills: each gets its day
        const open = this.month.bills.filter((b) => b.day < d && !full.has(b.id)), now = this.covered();
        const paid = open.find((b) => now.has(b.id));
        full = now;
        if (paid) { yield 0.6; this.say([`Paid on ${shortDay(`${this.month.month}-${String(d).padStart(2, '0')}`)}: ${paid.what}.`]); yield 1.1; this.counted = ''; stood = Infinity; }
        else { yield t; stood += t; }
      } else { yield t; stood += t; }
      // The days go on, but the counting waits until that sentence has been read
      this.counting = stood >= 1.5;
    }
  }
  /** While a month builds, the sentence keeps count of what is paid in the picture */
  private count() {
    const lying = this.here().length, paid = this.covered().size;
    // The first sentence stays until there is more to say than the one bill it is about
    if (!this.counting || lying < 1 || (this.round === 0 && this.month === mainMonth(this.book.months) && lying < 2)) return;
    const text = `${monthName(this.month.month)}: ${paid} of ${lying} ${lying === 1 ? 'bill' : 'bills'} paid.`;
    if (text !== this.counted) { this.counted = text; this.say([text], 'count'); }
  }
  private monthOf(name: string) { return this.book.months.find((m) => m.month === name)!; }

  private *tell(story: Story): Film {
    // What the last round took apart is put together on the way into this one
    this.hold = null; this.out.clear(); this.shares.clear();
    const m = this.monthOf(story.month), word = monthName(story.month), main = story.month === mainMonth(this.book.months).month;
    if (story.kind === 'month') {
      yield* this.clear(m);
      if (m.bills[0].day > 1) this.say([this.titleOf(m)], 'turn');
      // A month with few bills has little to wait for
      yield* this.days(m.days, Math.min(main ? 7.8 : 6.6, 2 + new Set(m.bills.map((b) => b.day)).size * 0.6));
      // What is still open comes first, and stands there as a piece of its own
      this.showOpen = true;
      if (!main && story.short) { this.say([`${word} came ${usd(story.short)} short.`]); yield 1.9; return; }
      this.say([story.short ? `${this.book.own ? `Your ${word}: ` : ''}${usd(story.short)} is still open.` : this.book.own ? `Your ${word}: everything is paid.` : `All ${m.bills.length} bills are paid.`]);
      yield 1.45;
      if (!story.paid) return;
      this.light({ stock: this.book.stocks[story.most].symbol });
      const alone = paidBy(this.gains(), this.spent()).filter(Boolean).length === 1;
      this.say([this.stockWord(story.most), alone ? `’s gain paid ${usd(story.paid)}.` : `’s gain paid the most: ${usd(story.paid)}.`]);
      yield 1.3; this.light(null);
    }
    if (story.kind === 'without') {
      yield* this.reachDay(m, m.days, 2);
      this.showOpen = true;
      const { symbol } = this.book.stocks[story.stock];
      yield* this.fetch(story.stock);
      this.out.add(symbol);
      this.say(['Without ', this.stockWord(story.stock), `, ${usd(story.left)} is open.`]);
      yield* this.leadOut();
      yield 0.75;
      if (story.more) {
        yield* this.fetch(story.helper, true);
        yield* this.stretch(story.helper, this.sharesOf(story.helper) + story.more, 1.9);
        this.say([`With ${story.more} more `, this.stockWord(story.helper), ` ${story.more === 1 ? 'share' : 'shares'}, all of ${word} is paid.`]);
        // Ten words take longer to read than the way back to the edge
        yield* this.glide(1.2, () => this.edge(story.helper));
        yield 1.1;
      }
      this.leave();
    }
    if (story.kind === 'fall') {
      yield* this.reachDay(m, story.day - 1, 2.2);
      this.tear(story.stock, story.day);
      this.say([`${shortDay(`${m.month}-${String(story.day).padStart(2, '0')}`)}: `, this.stockWord(story.stock), ` takes ${usd(story.lost)} back.`]);
      yield 2.05;
      if (story.back) {
        // The days go on, and so does the sentence
        this.counted = '';
        for (let d = story.day + 1; d < story.back.day; d++) { this.setDay(d); this.counting = true; yield 0.36; }
        this.setDay(story.back.day);
        this.say([this.stockWord(story.back.stock), ` steps in for the ${this.billWord(story.bill)}.`]);
        yield 0.5;
        this.light({ bill: story.bill });
      } else {
        yield* this.days(m.days, 1.6, true);
        this.light({ bill: story.bill });
        this.say([`Nobody steps in for the ${this.billWord(story.bill)}.`]);
      }
      yield 1.5; this.light(null);
    }
    if (story.kind === 'bill') {
      yield* this.reachDay(m, m.days, 1.8);
      this.showOpen = true;
      const t = this.things.find((q) => q.id === story.bill);
      if (!t) { yield 0.3; return; } // it lies in a bag with others
      const at = () => ({ x: this.pileX + this.pileW / 2 + t.x, y: this.Y(t.y + this.centsOf(t) / 200) });
      yield* this.travel(at, 0.7);
      this.glove.shut = 1; yield 0.12;
      const from = at();
      this.hold = { stock: -1, thing: t, mode: 'carry', id: FILM, x: from.x, y: from.y, x0: from.x, y0: from.y, gx: from.x - t.x, gy: t.y, from: 0, moved: true };
      this.say([`Without the ${this.billWord(story.bill)}, `, this.left() ? `${usd(this.left())} is open.` : `all of ${word} is paid.`]);
      // Up, above the others, where it hides nothing
      const rest = this.spent() / 100, up = (rest - t.y) * this.scale + (this.phone ? 32 : 44), side = this.widthOf(t) * 0.42;
      yield* this.tween(0.95, (u) => {
        this.hold!.x = from.x - Math.sin(u * Math.PI) * this.pileW * 0.3; this.hold!.y = from.y - up * u;
        this.glove.x = this.hold!.x + side * Math.min(1, u * 2); this.glove.y = this.hold!.y;
      });
      yield 1.05;
      this.leave();
    }
    if (story.kind === 'enough') {
      yield* this.reachDay(m, m.days, 1.8);
      this.showOpen = true;
      yield* this.fetch(story.stock, true);
      yield* this.stretch(story.stock, story.shares, 1.7);
      this.say(story.more > 0 ? [`With ${story.more} more `, this.stockWord(story.stock), ` ${story.more === 1 ? 'share' : 'shares'}, all of ${word} is paid.`]
        : [`${story.shares} `, this.stockWord(story.stock), ` ${story.shares === 1 ? 'share' : 'shares'} would have been enough.`]);
      yield* this.glide(1.5, () => this.edge(story.stock));
      yield 0.8;
      this.leave();
    }
    if (story.kind === 'best') {
      yield* this.reachDay(m, story.day - 1, 1.8);
      this.setDay(story.day);
      this.light({ stock: this.book.stocks[story.stock].symbol });
      this.say([`${shortDay(`${m.month}-${String(story.day).padStart(2, '0')}`)}: `, this.stockWord(story.stock), ` gains ${usd(story.gained)}, the best day.`]);
      yield 1.9; this.light(null);
      yield* this.days(m.days, 1.8, true);
      yield 0.5;
    }
    if (story.kind === 'before') {
      yield* this.clear(m);
      yield* this.days(m.days, 3, true);
      this.say([`In ${word} the same ${this.book.stocks.length > 1 ? 'stocks' : 'shares'} ${story.gained < 0 ? 'lost' : 'gained'} ${usd(Math.abs(story.gained))}.`]);
      yield 1.9;
    }
    if (story.kind === 'try') {
      yield* this.reachDay(m, m.days, 1.8);
      this.showOpen = true;
      yield 0.5;
      this.invite(story.symbol, story.name);
      const i = this.book.stocks.length - 1;
      for (let k = 1; k <= 24; k++) { this.shares.set(story.symbol, Math.round((story.shares * k) / 24)); yield 0.05; }
      this.say([`${story.shares.toLocaleString('en-US')} `, this.stockWord(i), ` ${story.shares === 1 ? 'share' : 'shares'} would pay for ${m.bills.length > 1 ? 'everything' : 'it'}.`]);
      yield 2.3;
      this.say([this.book.own ? `Your ${word}: ${usd(this.spent())} is still open.` : `${usd(this.spent())} is still open.`], 'turn');
      for (let k = 11; k >= 0; k--) { this.shares.set(story.symbol, Math.round((story.shares * k) / 12)); yield 0.045; }
      yield 0.35;
      this.dismiss();
    }
  }
  /** To a day of a month without telling it again */
  private *reachDay(m: TowerMonth, day: number, seconds: number): Film {
    if (this.month !== m || this.day > day) yield* this.clear(m);
    if (this.day < day) { yield* this.days(day, seconds, true); yield 0.35; }
  }
  private *tween(seconds: number, act: (u: number) => void): Film {
    for (let t = 0; t < seconds;) { yield 0; t += this.tick; act(ease(t / seconds)); }
  }
  private tick = 1 / 60;
  private grip(i: number) {
    const b = this.blocks[i];
    // Below the name, and inside the screen
    if (this.phone) return { x: this.stackX + b.x + this.shelfW * 0.62, y: this.Y(b.y) - Math.min(16, b.h * this.scale * 0.2) };
    return { x: this.stackX + b.x + 4, y: this.Y(b.y + b.h / 2) };
  }
  private edge(i: number) { const b = this.blocks[i]; return { x: this.stackX + this.stackW * 0.5, y: this.Y(b.y + b.h) + 8 }; }
  private *travel(to: () => { x: number; y: number }, seconds: number): Film {
    if (!this.glove.seen) { this.glove.x = this.phone ? -40 : this.stackX - 260; this.glove.y = this.ground + 30; }
    this.glove.seen = 1; this.glove.shut = 0; this.glove.off = 0;
    const { x, y } = this.glove;
    yield* this.tween(seconds, (u) => { const p = to(); this.glove.x = x + (p.x - x) * u; this.glove.y = y + (p.y - y) * u; });
  }
  /** More shares or fewer, by hand, while the sentence says how much is still open */
  private *stretch(i: number, to: number, seconds: number): Film {
    const from = this.sharesOf(i), { symbol } = this.book.stocks[i], steps = Math.min(30, Math.max(1, Math.ceil(Math.abs(to - from))));
    for (let k = 1; k <= steps; k++) {
      this.shares.set(symbol, k === steps ? to : Math.round(from + ((to - from) * k) / steps));
      if (to > from && this.left()) this.say([`${this.sharesOf(i)} `, this.stockWord(i), ` shares: ${usd(this.left())} open.`], 'count');
      if (k === steps) return; // what came of it is said in the same frame
      yield* this.glide(seconds / steps, () => this.edge(i));
    }
  }
  private *glide(seconds: number, to: () => { x: number; y: number }): Film {
    for (let t = 0; t < seconds; t += this.tick) { const p = to(); this.glove.x = p.x; this.glove.y = p.y; yield 0; }
  }
  private *fetch(i: number, above = false): Film {
    yield* this.travel(() => (above ? this.edge(i) : this.grip(i)), 0.6);
    this.glove.shut = 1; this.blocks[i].press = 1; yield 0.14;
  }
  private *leadOut(): Film {
    const i = this.book.stocks.findIndex((s) => this.out.has(s.symbol));
    yield* this.glide(0.62, () => this.grip(i));
    this.glove.shut = 0; yield 0.1;
  }
  /** The glove lets go and is on its way out while the next thing already begins */
  private leave() { this.glove.shut = 0; this.glove.off = 1; }

  private *run(): Film {
    // Whatever a hand has left lying about goes back first, on the way into the next round
    if (this.out.size || this.shares.size) {
      this.out.clear(); this.shares.clear(); this.say(['Everything back in its place.'], 'turn'); this.onChange(true); yield 0.9;
    }
    for (;;) {
      if (!this.stories.length) return;
      this.telling = true;
      yield* this.tell(this.stories[this.round % this.stories.length]);
      this.telling = false; this.round++; if (!this.guest) this.onChange(true);
    }
  }

  // ---------- Time ----------

  protected filming() { return !this.opts.calm && !this.opts.paused && !this.opts.away && !this.opts.open && this.stories.length > 0; }
  private wake() {
    this.awake = 2.5;
    if (this.opts.calm || !this.g) { this.finish(); this.draw(1); return; }
    if (!this.raf && this.started) { this.last = 0; this.raf = requestAnimationFrame(this.frame); }
  }
  /** Moves the picture on by so many seconds */
  advance(dt: number) {
    this.tick = dt;
    if (this.hush > 0) { this.hush -= dt; if (this.hush <= 0) this.awake = 3; return; }
    if (this.filming()) {
      if (this.hold && this.hold.id !== FILM) this.quiet = QUIET;
      else if (this.quiet > 0) this.quiet -= dt;
      else {
        this.film ??= this.run();
        this.wait -= dt;
        while (this.wait <= 0) { const next = this.film.next(); if (next.done) { this.film = null; this.quiet = QUIET; this.changed(); break; } if (next.value === 0) { this.wait = 0; break; } this.wait += next.value; }
      }
    }
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < n; i++) this.step(dt / n);
    this.flow(dt);
    this.dayShown += (Math.max(1, this.day) - this.dayShown) * (this.hold?.mode === 'day' ? 1 : Math.min(1, dt * 18));
    this.gapOpen += ((this.film && !this.showOpen ? 0 : 1) - this.gapOpen) * Math.min(1, dt * 9);
    if (this.film) this.count();
    if (this.speakUp && this.things.every((t) => !t.on || t.label > 0.5)) { this.speakUp = false; this.consequence(); }
    this.told += dt;
    this.follow();
    if (this.glove.seen && this.glove.off) {
      this.glove.x -= 620 * dt; this.glove.y += 520 * dt;
      if (this.glove.x < -70 || this.glove.y > this.H + 60) this.glove.seen = 0;
    }
    this.dim += ((this.spot ? 1 : 0) - this.dim) * Math.min(1, dt * 9);
  }
  private frame = (now: number) => {
    this.raf = 0;
    const gap = this.last ? now - this.last : 16; this.last = now;
    this.pace(gap);
    // The film keeps to the clock, however few pictures there are. After a real pause it goes on where it was
    const dt = gap > PAUSE ? LONGEST : gap / 1000;
    for (let left = dt; left > 0; left -= LONGEST) this.advance(Math.min(left, LONGEST));
    this.draw(dt);
    if (this.filming() || this.hold) this.awake = 2.5; else this.awake -= dt;
    if (this.awake > 0) this.raf = requestAnimationFrame(this.frame);
  };
  /** How far apart the last pictures were, in ms */
  private gaps: number[] = [];
  private skip = 0;
  /** The middle of the late pictures while something is tried against them */
  private before = 0;
  private tried = { memory: false, again: false };
  /**
   * Pictures that come late for half a second mean a weak device. Without a graphics chip the browser spends
   * its time on moving the canvas back and forth, so first it is kept in main memory, which nobody can see.
   * That only stays if it helps. If it doesn't, there is a chip, and it gets fewer pixels to fill. A device
   * that suddenly has time to spare may only have been busy: it gets everything back, once.
   */
  private pace(gap: number) {
    if (gap > PAUSE) { this.gaps = []; return; }
    if (this.skip) { this.skip--; return; }
    const { gaps, tried } = this; gaps.push(gap);
    const time = gaps.reduce((a, g) => a + g, 0);
    if (gaps.length < 6 || time < 500) return;
    const middle = [...gaps].sort((a, b) => a - b)[gaps.length >> 1], spare = middle < SPARE && !tried.again;
    if (this.before) {
      const helped = middle < this.before * 0.85; this.before = 0;
      if (spare) this.tried = { memory: false, again: true };
      if (spare || !helped) this.keep(false, this.dpr);
    } else if (middle > LATE && !tried.memory) {
      tried.memory = true; this.before = middle; this.keep(true, this.dpr);
    } else if (middle > LATE && !this.memory && this.dpr > 1) {
      this.keep(false, Math.max(1, Math.floor(this.dpr * Math.sqrt(AIM / middle) * 20) / 20));
    } else if (spare && this.dpr < this.wanted) {
      if (time < 3000) return;
      tried.again = true; this.keep(false, this.wanted);
    }
    this.gaps = [];
  }
  /** The device has shown that it can't keep up. Then nothing around the picture moves either */
  get weak() { return this.memory || this.dpr < this.wanted; }
  private keep(memory: boolean, dpr: number) {
    if (memory !== this.memory) this.mount(memory);
    this.dpr = dpr; this.most = dpr < this.wanted ? dpr : Infinity;
    this.resize(); this.skip = 2; // making the change is not what is measured
  }
  start(calm: boolean, from?: { month: string | null; day: number | null; round: number }) {
    this.round = from?.round ?? 0;
    calm ||= !this.g;
    this.opts.calm = calm;
    const m = this.book.months.find((b) => b.month === from?.month) ?? mainMonth(this.book.months);
    const chosen = Boolean(from?.month || from?.day);
    // Without a story to play it opens on the answer
    const still = calm || !this.stories.length;
    if (m) this.place(m, still || chosen ? clamp(from?.day ?? m.days, 1, m.days) : 0);
    this.leaving = [];
    if (!calm && this.g) { const day = this.day; this.setDay(m?.days ?? 0); this.finish(); this.draw(1); for (let i = 0; i < this.things.length; i++) this.draw(0); this.ready(); this.setDay(day); if (!chosen && !still) this.empty(); }
    if (chosen) { this.finish(); this.quiet = QUIET; this.consequence(); }
    else if (still) { this.finish(); this.consequence(); }
    this.started = true;
    this.wake();
  }
  /** A first print of every drawing in the other months, so that none has to be made while things fall */
  private ready() {
    const { month, things } = this;
    this.budget = 99;
    for (const m of this.book.months) {
      if (m === month || m.bills.length > 60) continue;
      this.month = m; this.things = []; this.lay();
      for (const t of this.things) if (!this.prints.has(t.look)) this.printOf(t);
    }
    this.month = month; this.things = things; this.lay();
  }
  /** Before the first day, with every drawing ready */
  private empty() {
    this.things.forEach((t) => { t.on = false; t.gone = true; t.tight = false; t.label = 0; t.vy = 0; });
    this.blocks.forEach((b) => { b.h = b.vh = b.y = b.vy = b.sink = b.vs = 0; });
    this.front.fill(0); this.tail.fill(0); this.owner.fill(-1);
    this.vscale = 0; this.scale = this.wantedScale(); this.dayShown = 1;
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.awake = 0; this.started = false; }

  // ---------- Layout ----------

  /** Pixels for each CSS pixel: what the screen has, and the most this device can keep up with */
  private wanted = 1;
  private most = Infinity;
  private resize() {
    const { W, H, dpr } = this;
    this.canvas.width = W * dpr; this.canvas.height = H * dpr;
    this.pile.width = (this.pileW + 60) * dpr; this.pile.height = Math.max(1, this.ground * dpr);
    this.pile.style.cssText = `left:${this.pileX - 30}px;width:${this.pileW + 60}px;height:${this.ground}px`;
    this.fonts = new WeakMap();
  }
  layout(W: number, H: number, dpr: number, inset: number, head: number) {
    if (!W || !H) return;
    this.W = W; this.H = H; this.phone = W < 820; this.wanted = dpr; this.dpr = Math.min(dpr, this.most); this.inset = inset; this.narrow = this.phone || W < 1160;
    this.ground = H - (this.inset || (this.phone ? 104 : 76));
    if (this.phone) {
      const tight = W < 360;
      this.shelfX = 5; this.shelfW = tight ? 49 : 60; this.stackX = this.shelfX + this.shelfW + 11;
      this.stackW = Math.round(clamp(W * 0.25, 76, 150)); this.gap = tight ? 12 : 18;
      this.pileX = this.stackX + this.stackW + this.gap; this.pileW = W - this.pileX - (tight ? 82 : 90);
      this.room = this.ground - head - 42; this.trackA = 24; this.trackB = W - 24; this.trackY = this.ground + 30;
    } else {
      const margin = Math.max(0, (W - 1560) / 2); // lines up with the menu
      const left = margin + 40 + clamp(W * 0.27, 250, 400) + 24, names = this.narrow ? 104 : 190;
      const u = clamp((W - margin - left - names - 22) / 718, 0.4, 1.35);
      this.stackW = 220 * u; this.gap = 44 * u; this.pileW = 330 * u; this.shelfW = 124 * u;
      const all = this.shelfW + 22 + this.stackW + this.gap + this.pileW + names;
      this.shelfX = left + Math.max(0, (W - margin - left - all) / 2); this.stackX = this.shelfX + this.shelfW + 22;
      this.pileX = this.stackX + this.stackW + this.gap; this.room = this.ground - 58;
      this.trackA = this.stackX; this.trackB = this.pileX + this.pileW; this.trackY = this.ground + 38;
    }
    this.room = Math.max(90, this.room);
    if (!this.inset && Math.abs(this.fullRoom - this.room) > 1) { this.fullRoom = this.room; if (this.month.bills.length) this.lay(); }
    this.prints.clear(); this.widths.clear(); this.fonts = new WeakMap();
    this.resize();
    if (!this.started) this.scale = this.wantedScale();
    if (this.opts.calm) this.finish();
    this.awake = 2.5;
    this.draw(0);
    this.wake();
  }

  // ---------- Hands ----------

  find(x: number, y: number): Pick<Hold, 'stock' | 'thing' | 'mode'> | null {
    if (this.inset && y > this.ground) return null;
    if (y > this.ground + 2 && Math.abs(y - this.trackY) < 24 && x > this.trackA - 40 && x < this.trackB + 40) return { stock: -1, thing: null, mode: 'day' };
    let best = -1, near = this.phone ? 12 : 7;
    const under = (b: (typeof this.blocks)[number], i: number) => {
      const w = this.isOut(i) ? this.shelfW : this.stackW, bx = this.stackX + b.x;
      if (x < bx - 14 || x > bx + w + 6) return;
      const lo = this.Y(b.y + Math.abs(b.h)), hi = this.Y(b.y), off = y < lo ? lo - y : y > hi ? y - hi : 0;
      if (off < near || (off === 0 && best < 0)) { near = off; best = i; }
    };
    // What a loss takes lies on top of the others
    this.blocks.forEach((b, i) => { if (b.h < 0) under(b, i); });
    if (best < 0 || near > 0) this.blocks.forEach((b, i) => { if (b.h >= 0) under(b, i); });
    if (best >= 0) return { stock: best, thing: null, mode: 'press' };
    let thing: Thing | null = null; near = 9;
    const names = this.phone ? 84 : 150;
    for (const t of this.things) {
      if (!t.on) continue;
      const middle = this.pileX + this.pileW / 2 + t.x, w = this.widthOf(t);
      if (x < middle - w / 2 - 8 || (x > middle + w / 2 + 8 && x < this.pileX + this.pileW) || x > this.pileX + this.pileW + names) continue;
      const lo = this.Y(t.y + this.centsOf(t) / 100), hi = this.Y(t.y), off = y < lo ? lo - y : y > hi ? y - hi : 0;
      if (off < near) { near = off; thing = t; }
    }
    return thing ? { stock: -1, thing, mode: 'press' } : null;
  }
  point(x: number, y: number): 'grab' | 'pointer' | 'ew-resize' | '' {
    const f = this.find(x, y), hover = f && f.stock >= 0 ? f.stock : -1;
    if (hover !== this.hover) { this.hover = hover; this.wake(); }
    return !f ? '' : f.mode === 'day' ? 'ew-resize' : 'grab';
  }
  /** True when something is in the hand now */
  grab(id: number, x: number, y: number): boolean {
    if (this.hold && this.hold.id !== FILM) return false;
    const hit = this.find(x, y); if (!hit) return false;
    this.hold = null; // the film lets go
    const offer = hit.stock >= 0 ? this.book.stocks[hit.stock] : undefined;
    if (offer?.guest) { const shares = this.stories[this.round % this.stories.length]; this.interrupt(); this.changed(); this.onOpen({ add: offer.symbol, shares: shares?.kind === 'try' ? shares.shares : 10 }); return false; }
    this.interrupt();
    const b = hit.stock >= 0 ? this.blocks[hit.stock] : hit.thing;
    this.hold = { ...hit, id, x, y, x0: x, y0: y, gx: x - (b?.x ?? 0), gy: b?.y ?? 0, from: hit.stock >= 0 ? this.sharesOf(hit.stock) : 0, moved: false };
    if (hit.thing) this.hold.thing = null; // lifted only once it moves
    this.pressed = hit.thing;
    if (hit.mode === 'day') { this.hold.moved = true; this.setDay(this.dayAt(x)); }
    this.about = undefined; this.changed();
    return true;
  }
  private pressed: Thing | null = null;
  move(id: number, x: number, y: number) {
    const hold = this.hold;
    if (!hold || hold.id !== id) return;
    hold.x = x; hold.y = y;
    const dx = x - hold.x0, dy = hold.y0 - y, i = hold.stock;
    if (hold.mode === 'day') { const d = this.dayAt(x); if (d !== this.day) { this.setDay(d); this.changed(); } return; }
    // Sideways takes it out, up and down stretches it
    if (hold.mode === 'press' && Math.hypot(dx, dy) > 5) {
      hold.moved = true;
      if (this.pressed) { hold.mode = 'carry'; hold.thing = this.pressed; this.changed(); }
      else hold.mode = Math.abs(dx) > Math.abs(dy) || this.isOut(i) ? 'carry' : 'pull';
    }
    if (i < 0) { this.wake(); return; }
    const { symbol, shares } = this.book.stocks[i];
    if (hold.mode === 'pull') {
      const each = Math.max(5, (Math.abs(this.gainAt(i, this.day, 100)) / 10_000) * this.scale);
      const least = Math.min(1, shares), own = clamp(Number((hold.from + Math.round(dy / each)).toFixed(3)), least, Math.max(shares * 5, 60));
      if (own !== this.sharesOf(i)) { this.shares.set(symbol, own); this.about = symbol; this.changed(); }
    }
    if (hold.mode === 'carry') {
      const was = this.out.has(symbol), out = Math.abs(x - hold.gx) > this.stackW * 0.35;
      if (out !== was) { if (out) this.out.add(symbol); else this.out.delete(symbol); this.about = symbol; this.changed(); }
    }
    this.wake();
  }
  drop(id: number, cancelled = false) {
    const hold = this.hold;
    if (!hold || hold.id !== id) return;
    this.hold = null; this.quiet = QUIET;
    const pressed = this.pressed; this.pressed = null;
    if (!hold.moved && !cancelled) this.onOpen(pressed ? (pressed.parts ? { small: pressed.parts.map((b) => b.id) } : { bill: pressed.id }) : { stock: this.book.stocks[hold.stock].symbol });
    this.changed();
  }

  /** For recording at an even pace and for measuring */
  look() {
    return {
      month: this.month.month, day: this.day, reach: this.reach(), spent: this.spent(), left: this.left(), out: [...this.out],
      shares: this.book.stocks.map((_, i) => this.sharesOf(i)), tight: this.covered().size, firm: this.things.filter((t) => t.tight).length, on: this.things.filter((t) => t.on).length,
      round: this.round, story: this.stories.length ? this.stories[this.round % this.stories.length].kind : '', film: Boolean(this.film), ground: this.ground,
      stackX: this.stackX, stackW: this.stackW, pileX: this.pileX, pileW: this.pileW, trackA: this.trackA, trackB: this.trackB, trackY: this.trackY,
      y: this.blocks.map((b) => this.Y(b.y + b.h / 2)), things: this.things.map((t) => this.Y(t.y + this.centsOf(t) / 200)),
    };
  }
}
