import { formatCurrency } from '../../utils/formatters';
import { bandsOf, gainFrom, payersOf, sum, TowerBill, TowerMonth, TowerStock } from '../../utils/tower';
import { Look } from './art';
import { paintOf } from './colours';

export interface Book { months: TowerMonth[]; stocks: TowerStock[]; today: string; /** The visitor's, not the example */ own?: boolean }
/** Something to open: a stock, a bill, several that lie together, or a stock that offers itself */
export type Target = { stock: string } | { bill: string } | { small: string[] } | { add: string; shares: number };
/** What stands out while the rest steps back: a stock with all it paid, or some of the bills */
export type Spot = { stock: string } | { bills: string[] };

export const ROWS = 460;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const amounts = new Map<number, string>();
export const usd = (cents: number) => {
  let text = amounts.get(cents);
  if (text === undefined) { if (amounts.size > 4000) amounts.clear(); amounts.set(cents, (text = formatCurrency(cents / 100))); }
  return text;
};

export interface Block { id: string; h: number; vh: number; y: number; vy: number; x: number; vx: number; sink: number; vs: number; inn: number; press: number; peek: number }
export interface Thing extends TowerBill {
  look: Look; on: boolean; gone: boolean; y: number; vy: number; x: number; vx: number; turn: number; vt: number;
  squash: number; vq: number; tight: boolean; lean: number; label: number;
  /** Bills next to each other that are each too small to draw. As tall as all of them */
  parts?: TowerBill[]; had?: number;
}
export interface Slab { x: number; y: number; w: number; h: number; vx: number; vy: number; turn: number; wait: number; fill: string; ink: string; text: string }
export interface Hold {
  stock: number; thing: Thing | null; mode: 'press' | 'pull' | 'carry' | 'day'; id: number;
  x: number; y: number; x0: number; y0: number; gx: number; gy: number; from: number; moved: boolean;
}

/** What stands and lies there: the figures, and how the things that show them fall, land and get paid */
export abstract class Towers {
  // ---------- What is true, in cents ----------
  book: Book = { months: [], stocks: [], today: '' };
  month: TowerMonth = { month: '', base: '', days: 0, at: [0], bills: [] };
  day = 0;
  /** Taken out or changed by hand, for as long as the visitor plays */
  out = new Set<string>();
  shares = new Map<string, number>();
  /** An amount being typed */
  drafts = new Map<string, number>();
  protected prices: number[][] = [];

  // ---------- What you see: dollars up, pixels across ----------
  protected blocks: Block[] = [];
  protected things: Thing[] = [];
  protected leaving: Thing[] = [];
  protected slabs: Slab[] = [];
  protected front = new Float32Array(ROWS);
  protected tail = new Float32Array(ROWS);
  protected owner = new Int8Array(ROWS).fill(-1);
  protected rung = 4; // dollars per row
  protected scale = 1;
  protected vscale = 0;
  protected shown = 0;
  protected dayShown = 1;
  protected hang = 0;
  protected sliding = false;
  protected dim = 0;
  protected spot: Spot | null = null;
  protected lastSpot: Spot | null = null;
  /** How far the piece that is missing on top of the stack is there, from 0 to 1 */
  protected gapOpen = 0;
  protected W = 0; protected H = 0; protected dpr = 1; protected phone = false; protected narrow = false;
  protected ground = 0; protected stackX = 0; protected stackW = 0; protected gap = 0; protected pileX = 0; protected pileW = 0;
  protected shelfX = 0; protected shelfW = 0; protected room = 0; protected trackA = 0; protected trackB = 0; protected trackY = 0;
  protected hold: Hold | null = null;
  protected hover = -1;
  protected glove = { x: 0, y: 0, shut: 0, seen: 0, off: 0 };
  focused: Target | 'day' | null = null;
  /** Height of the sheet that covers the bottom of the picture on a phone */
  protected inset = 0;
  protected opts = { calm: false, paused: false, away: false, open: false };

  /** Whether the film moves things now */
  protected abstract filming(): boolean;

  gainAt(i: number, day: number, shares = this.sharesOf(i)) { return gainFrom(this.prices[i] ?? [], this.month, shares, day); }
  sharesOf(i: number) { const s = this.book.stocks[i]; return this.shares.get(s.symbol) ?? s.shares; }
  protected isOut(i: number) { return this.out.has(this.book.stocks[i].symbol); }
  gain(i: number) { return this.gainAt(i, this.day); }
  /** What counts now, by stock */
  gains() { return this.book.stocks.map((_, i) => (this.isOut(i) ? 0 : this.gain(i))); }
  reach() { return sum(this.gains()); }
  centsOf(bill: { id: string; cents: number; parts?: TowerBill[] }): number {
    return bill.parts ? sum(this.arrived(bill.parts).map((b) => this.centsOf(b))) : this.drafts.get(bill.id) ?? bill.cents;
  }
  protected arrived(parts: TowerBill[]) { return parts.filter((b) => b.day <= this.day); }
  protected holds(t: { id: string; parts?: TowerBill[] }, id: string) { return t.parts ? t.parts.some((b) => b.id === id) : t.id === id; }
  here() { const lifted = this.hold?.thing; return this.month.bills.filter((b) => b.day <= this.day && !(lifted && this.holds(lifted, b.id))); }
  protected nameOf(t: Thing) { return t.parts ? `${this.arrived(t.parts).length} small bills` : t.look.name; }
  /** The bills that are paid in full, of those that have come */
  protected covered() {
    const reach = this.reach(); let under = 0;
    return new Set(this.here().filter((b) => (under += this.centsOf(b)) <= reach).map((b) => b.id));
  }
  protected settled() {
    const reach = this.reach(); let lying = 0, paid = 0, under = 0;
    for (const t of this.things) {
      if (!t.on || this.hold?.thing === t) continue;
      const parts = t.parts ? this.arrived(t.parts) : [t], landed = t.label > 0;
      if (landed) lying += parts.length;
      for (const b of parts) { under += this.centsOf(b as { id: string; cents: number }); if (landed && (t.tight || (t.parts && under <= reach))) paid++; }
    }
    return { lying, paid };
  }
  spent() { return sum(this.here().map((b) => this.centsOf(b))); }
  left() { return Math.max(0, this.spent() - this.reach()); }
  payers(id: string) {
    let before = 0;
    for (const b of this.here()) {
      const cents = this.centsOf(b);
      if (b.id === id) return payersOf(bandsOf(this.gains()), before, cents);
      before += cents;
    }
    return [];
  }

  /** How far a thing leans: a tall house hardly, a small one a lot */
  protected sway(t: Thing) { return clamp(200 / Math.max(this.widthOf(t), (this.centsOf(t) / 100) * this.scale * 1.4), 0.16, 1); }
  protected Y(dollars: number) { return this.ground - dollars * this.scale; }
  protected widthOf(t: Thing) { return Math.min(this.pileW * t.look.wide, Math.max(26, t.look.aspect * (this.centsOf(t) / 100) * this.scale)); }

  // ---------- Something is taken back ----------

  protected throwOff(symbol: string, y: number, h: number, text: string) {
    if (this.opts.calm) return;
    const { fill, text: ink } = paintOf(symbol);
    this.slabs.push({ x: this.stackX, y: this.Y(y + h), w: this.stackW, h: h * this.scale, vx: -240, vy: -60, turn: 0, wait: 0, fill, ink, text });
  }
  /** A stock falls. Its colour leaves the bills beside it, the piece flies off, and what stood on it comes down */
  protected tear(i: number, day: number) {
    const b = this.blocks[i], was = this.gain(i) / 100;
    this.day = day; // all of that day at once: the sum that stands there is the sum of one day
    const now = this.gain(i) / 100, lost = was - now;
    if (lost <= 0) return;
    if (now > 0) { b.h = now; b.vh = 0; }
    this.hang = 0.62; this.sliding = true;
    const { fill, text } = paintOf(this.book.stocks[i].symbol);
    this.slabs.push({
      x: this.stackX, y: this.Y(b.y + was), w: this.stackW, h: Math.max(3, lost * this.scale), vx: -90, vy: 0, turn: 0, wait: 0.42,
      fill, ink: text, text: `−${usd(Math.round(lost * 100))}`,
    });
  }

  // ---------- Physics ----------

  /** How high the gains stand, before anything is taken off them */
  protected full() {
    let t = 0;
    this.blocks.forEach((b, i) => { if (!this.isOut(i) && !(this.hold?.stock === i && this.hold.mode === 'carry') && b.h > 0) t = Math.max(t, b.y + b.h); });
    return t;
  }
  /** What the stocks that are down take off the top, from the reach upwards */
  protected losses() {
    const down = this.blocks.flatMap((b, stock) => (b.h < -0.001 && !this.isOut(stock) && !(this.hold?.stock === stock && this.hold.mode === 'carry') ? [{ stock, lost: -b.h }] : []));
    let from = this.full() - sum(down.map((d) => d.lost));
    return down.map(({ stock, lost }) => ({ stock, lost, from, to: (from += lost) }));
  }
  /** How far the money reaches */
  protected top() { return Math.max(0, this.losses()[0]?.from ?? this.full()); }
  protected wantedScale() {
    // Looks two days ahead, so nothing has to chase it out of the picture
    const soon = sum(this.month.bills.filter((b) => b.day <= this.day + 2).map((b) => this.centsOf(b))) / 100;
    const next = Math.min(this.month.days, this.day + 2);
    const climb = this.filming() ? sum(this.book.stocks.map((_, i) => (this.isOut(i) ? 0 : this.gainAt(i, next)))) / 100 : 0;
    const gains = this.gains(), down = gains.filter((g) => g < 0).length;
    const tallest = Math.max(1, sum(gains.map((g) => Math.max(0, g))) / 100, climb, soon * 1.015);
    const room = this.room - (down ? down * 15 + 12 : 0); // the names of those that lost stand on top
    // While the film builds a month the camera hardly moves: one thing at a time
    const whole = this.filming() ? Math.max(sum(this.month.bills.map((b) => b.cents)), sum(this.book.stocks.map((_, i) => Math.max(0, this.gainAt(i, this.month.days))))) / 100 : 0;
    return Math.min(room / (tallest * 1.05), this.pileW / (this.phone ? 140 : 190), whole ? (this.room * 1.2) / (whole * 1.05) : Infinity);
  }

  protected step(dt: number) {
    const px = 1 / this.scale, hold = this.hold;
    const w = this.wantedScale();
    if (!hold || w < this.scale) {
      this.vscale += ((w - this.scale) * 45 - this.vscale * 13.5) * dt;
      this.scale = Math.max(w * 0.2, this.scale + this.vscale * dt);
      const top = this.full(), most = this.room + 4; // the sum above it has to fit as well
      if (top * this.scale > most) { this.scale = most / top; this.vscale = Math.min(0, this.vscale); }
    } else this.vscale = 0;
    if (this.hang > 0) this.hang -= dt;

    let support = 0, shelf = 0, moving = false;
    this.blocks.forEach((b, i) => {
      const target = this.gain(i) / 100, held = hold?.stock === i, out = this.isOut(i);
      const k = held ? 900 : 300, c = held ? 52 : 25;
      b.vh += ((target - b.h) * k - b.vh * c) * dt; b.h += b.vh * dt;
      if (target >= 0 && b.h < 0) { b.h = 0; b.vh = 0; }
      b.press += ((held ? 1 : 0) - b.press) * Math.min(1, dt * 14);
      b.peek += ((this.hover === i || held ? 1 : 0) - b.peek) * Math.min(1, dt * 16);
      b.vs += (-b.sink * 500 - b.vs * 20) * dt; b.sink += b.vs * dt;
      const tall = out ? Math.abs(b.h) : Math.max(0, b.h);
      if (held && hold!.mode === 'carry') {
        b.x = Math.max(26 - this.stackX, hold!.x - hold!.gx); b.y = Math.max(0, hold!.gy + (hold!.y0 - hold!.y) * px); b.vx = b.vy = 0; b.inn = 0; return;
      }
      if (!out && b.h < 0) { b.x = b.vx = b.vy = 0; b.inn = 1; return; } // a loss has its place on top, see losses
      const wantX = out ? this.shelfX - this.stackX : 0;
      b.vx += ((wantX - b.x) * 190 - b.vx * 23) * dt; b.x += b.vx * dt;
      const away = clamp(Math.abs(b.x) / (this.stackW * 0.8), 0, 1);
      b.inn = out ? 0 : 1 - away;
      const floor = out ? shelf : support;
      if (b.y > floor + 0.01) {
        if (this.hang > 0 && !out) { b.vy = 0; support = b.y; }
        else {
          moving = true;
          b.vy -= 8000 * px * dt; b.y += b.vy * dt;
          if (b.y <= floor) {
            const hit = (-b.vy / px) * 0.75; b.y = floor; b.vy = hit > 260 ? -b.vy * 0.16 : 0;
            if (hit > 120) {
              b.vs += Math.min(3.2, hit / 260);
              if (!out) for (let j = i - 1; j >= 0; j--) this.blocks[j].vs += Math.min(1.6, hit / 700) * 0.7 ** (i - j);
            }
          }
        }
      } else { b.y = away > 0.05 && !out ? b.y + (floor - b.y) * Math.min(1, dt * 14) : floor; b.vy = 0; }
      if (out) shelf += tall; else support = Math.max(support, support + tall * b.inn);
    });
    if (this.hang <= 0 && !moving) this.sliding = false;
    for (const l of this.losses()) this.blocks[l.stock].y = l.from;

    const R = this.top(), total = this.reach();
    let under = 0, bottom = 0;
    this.things.forEach((t, i) => {
      // A new month waits until the old one is out of the way
      const on = t.day <= this.day && (t.on || !this.leaving.length), cents = this.centsOf(t);
      if (t.parts) { const n = this.arrived(t.parts).length; if (t.on && n > (t.had ?? 0)) t.vq += 1.8; t.had = n; }
      if (on && !t.on) {
        if (t.gone) { t.y = Math.max(under, (this.ground + 90) * px); t.turn = t.lean * 0.1 * this.sway(t); t.x = t.lean * 10; t.gone = false; t.label = 0; }
        t.vy = Math.min(t.vy, -1500 * px); t.on = true; t.tight = false;
      }
      if (!on && t.on) { t.on = false; t.vy = 700 * px; t.tight = false; }
      if (!on) { this.fly(t, dt); return; }
      if (hold?.thing === t) {
        t.x = hold.x - hold.gx; t.y = Math.max(0, hold.gy + (hold.y0 - hold.y) * px); t.vx = t.vy = 0;
        t.turn += (0 - t.turn) * Math.min(1, dt * 12); t.tight = false; return;
      }
      const size = cents / 100;
      if (t.y > under + 0.01) {
        t.vy -= 4600 * px * dt; t.y += t.vy * dt;
        if (t.y <= under) {
          const hit = -t.vy / px, weight = clamp((size * this.scale) / 60, 0.35, 1.5);
          t.y = under; t.vy = hit > 500 ? hit * 0.13 * px : 0;
          if (hit > 200) {
            t.vq += clamp(hit / 350, 0, 4.5); t.vt += t.lean * hit * 0.0012 * this.sway(t);
            for (let j = i - 1, f = 0.6; j >= 0 && f > 0.04; j--) if (this.things[j].on) {
              const o = this.things[j]; o.vq += clamp(hit / 500, 0, 3) * f * weight; if (!o.tight) o.vt += o.lean * f * weight; f *= 0.55;
            }
          }
        }
      } else { t.y += (under - t.y) * Math.min(1, dt * 26); t.vy = 0; if (Math.abs(under - t.y) < 0.05) t.y = under; }
      under += size; bottom += cents;
      const a = Math.floor(t.y / this.rung), z = Math.max(a, Math.ceil((t.y + size) / this.rung) - 1);
      let through = total >= bottom && t.vy === 0 && this.hang <= 0;
      for (let r = a; through && r < z; r++) if (this.front[clamp(r, 0, ROWS - 1)] < 0.97) through = false;
      if (through && !t.tight) { t.tight = true; t.vq += 1.7; }
      if (t.tight && total < bottom && R < under - 0.02) { t.tight = false; t.vt += t.lean * 1.6; t.vx += t.lean * 70; t.vq -= 1.5; }
      const loose = this.sway(t) * 0.075;
      t.vt += (((t.tight ? 0 : t.lean * loose) - t.turn) * (t.tight ? 420 : 170) - t.vt * (t.tight ? 30 : 9)) * dt; t.turn += t.vt * dt;
      t.vx += (((t.tight ? 0 : t.lean * 9) - t.x) * (t.tight ? 420 : 170) - t.vx * (t.tight ? 32 : 14)) * dt; t.x += t.vx * dt;
      t.vq += (-t.squash * 620 - t.vq * 21) * dt; t.squash = clamp(t.squash + t.vq * dt, -0.16, 0.22);
      t.label = Math.min(1, t.label + (t.vy === 0 ? dt * 6 : 0));
    });
    this.leaving.forEach((t) => this.fly(t, dt));
    this.leaving = this.leaving.filter((t) => !t.gone);
    for (const s of this.slabs) {
      if (s.wait > 0) { s.wait -= dt; continue; }
      s.vx -= 1500 * dt; s.x += s.vx * dt;
      if (s.x < this.stackX - this.stackW * 0.55) { s.vy += 2600 * dt; s.turn -= 1.7 * dt; }
      s.y += s.vy * dt;
    }
    this.slabs = this.slabs.filter((s) => s.y < this.H + 200 && s.x > -s.w * 1.5);
  }
  protected fly(t: Thing, dt: number) {
    if (t.gone) return;
    const px = 1 / this.scale;
    t.vy = Math.max(t.vy, 700 * px) + 9000 * px * dt; t.y += t.vy * dt; t.label = 0; t.on = false; t.tight = false;
    if (t.y * this.scale > this.ground + 120) t.gone = true;
  }

  /** Money leaves a stock for the bill beside it, once that bill has landed */
  protected flow(dt: number) {
    const R = this.top();
    let lying = 0;
    this.things.forEach((t) => { if (t.on && t.vy === 0 && this.hold?.thing !== t) lying += this.centsOf(t) / 100; });
    for (let r = 0; r < ROWS; r++) {
      const y = (r + 0.5) * this.rung;
      let torn = false;
      if (y < R && y < lying) {
        let by = -1;
        for (let b = 0; b < this.blocks.length; b++) {
          const q = this.blocks[b];
          if (!this.isOut(b) && y >= q.y && y < q.y + q.h) { if (q.vy === 0 || this.sliding || this.owner[r] < 0 || this.front[r] === 0) by = b; else by = -2; break; }
        }
        torn = by === -1 && this.hang > 0;
        if (by >= 0) { this.owner[r] = by; if (this.sliding && this.hang <= 0) { this.front[r] = 1; this.tail[r] = 1; } }
      }
      if (y < R && y < lying && !torn) {
        this.front[r] = Math.min(1, this.front[r] + (3.1 + 0.4 * Math.sin(r * 0.13)) * dt);
        if (this.front[r] >= 1) this.tail[r] = Math.min(1, this.tail[r] + 4.5 * dt);
      } else if (this.front[r] > 0) {
        // What is taken back returns the way it came
        this.tail[r] = y < R + 110 * (this.rung / 4) ? Math.max(0, this.tail[r] - 12 * dt) : 1;
        this.front[r] = Math.max(0, this.front[r] - (4.2 + 0.5 * Math.sin(r * 0.13)) * (torn ? 0.75 : y >= lying ? 4 : 1) * dt);
      }
    }
  }
}
