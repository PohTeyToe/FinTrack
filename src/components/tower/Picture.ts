import { monthName, shortDay } from '../../utils/shortDay';
import { bandsOf, payersOf } from '../../utils/tower';
import { above, flat, INK, Look, PAPER, Pen } from './art';
import { fade, paintOf } from './colours';
import { clamp, ROWS, Thing, Towers, usd } from './Towers';

const SKY = '#b1d9ff', FONT = 'Archivo, sans-serif';
interface Print { body: HTMLCanvasElement; ink: HTMLCanvasElement; w: number; h: number; up: number; dpr: number; /** Its size in the canvas, which can be larger */ pw: number; ph: number }

/** How it looks. The pile has a layer of its own, so that it never has to be copied */
export abstract class Picture extends Towers {
  protected canvas!: HTMLCanvasElement;
  protected pile!: HTMLCanvasElement;
  protected g: CanvasRenderingContext2D | null = null;
  protected pg: CanvasRenderingContext2D | null = null;
  /** Whether the canvases are kept in main memory instead of on the graphics chip */
  protected memory = false;
  /** By drawing, then by bill. The last one stands in for a bill that has none of its own yet */
  protected prints = new Map<Look, { last: Print; byBill: Map<string, Print> }>();
  protected widths = new Map<string, number>();
  /** Who pays for what, worked out once a frame */
  protected table = new Map<string, { stock: number; cents: number }[]>();
  protected budget = 0;

  constructor(protected view: HTMLElement) { super(); this.mount(false); }
  /** A new pair of canvases. How they are kept can only be chosen once */
  protected mount(memory: boolean) {
    this.memory = memory;
    const make = (name: string, options: CanvasRenderingContext2DSettings) => {
      const canvas = document.createElement('canvas'); canvas.className = name;
      // A page without a canvas (a test, an old browser) still has the same figures around it
      try { return { canvas, context: canvas.getContext('2d', { ...options, willReadFrequently: memory }) }; } catch { return { canvas, context: null }; }
    };
    const stage = make('tower-stage', { alpha: false }), pile = make('tower-pile', {});
    this.canvas = stage.canvas; this.g = stage.context; this.pile = pile.canvas; this.pg = pile.context;
    this.view.replaceChildren(this.canvas, this.pile);
    this.prints.clear(); // fetching them from where they were kept takes longer than drawing them again
  }

  // Setting a font is slow, even the same one
  protected fonts = new WeakMap<CanvasRenderingContext2D, string>();
  protected font(c: CanvasRenderingContext2D, size: number, weight = 700) {
    const font = `${weight} ${size}px ${FONT}`;
    if (this.fonts.get(c) !== font) { c.font = font; this.fonts.set(c, font); }
  }
  /** How wide a text is, asked of the browser once */
  protected wide(g: CanvasRenderingContext2D, text: string, size: number, weight: number) {
    const key = `${weight} ${size.toFixed(2)} ${text}`;
    let wide = this.widths.get(key);
    if (wide === undefined) {
      if (this.widths.size > 3000) this.widths.clear();
      this.font(g, size, weight); this.widths.set(key, (wide = g.measureText(text).width));
    }
    return wide;
  }
  protected share() {
    this.table.clear();
    const bands = bandsOf(this.gains()); let before = 0;
    for (const b of this.here()) { const cents = this.centsOf(b); this.table.set(b.id, payersOf(bands, before, cents)); before += cents; }
  }
  protected isLit(i: number) {
    const spot = this.spot ?? this.lastSpot;
    if (!spot || !this.dim) return true;
    if ('stock' in spot) return this.book.stocks[i].symbol === spot.stock;
    return spot.bills.some((id) => (this.table.get(id) ?? []).some((p) => p.stock === i));
  }
  protected colour(i: number) {
    const { symbol, guest } = this.book.stocks[i], fill = guest ? fade(paintOf(symbol).fill, 0.5) : paintOf(symbol).fill;
    const spot = this.spot ?? this.lastSpot;
    return this.dim > 0.02 && spot && 'stock' in spot && !this.isLit(i) ? fade(fill, this.dim) : fill;
  }

  protected moneyPath(c: CanvasRenderingContext2D, dx: number, gapOnly: boolean) {
    const { front, tail, owner, gap, pileX, pileW, rung } = this;
    const R = this.top(), way = gap + pileW + 14, x0 = this.stackX + this.stackW, half = pileX + pileW * 0.5;
    for (let r = 0; r < ROWS;) {
      const o = owner[r];
      if (o < 0 || o >= this.blocks.length || front[r] <= 0 || (gapOnly && tail[r] >= 1)) { r++; continue; }
      let e = r; while (e < ROWS && owner[e] === o && front[e] > 0 && !(gapOnly && tail[e] >= 1)) e++;
      // Edges follow the stock itself, not the rows
      const q = this.blocks[o], still = !this.isOut(o) && q.vy === 0;
      const snap = (y: number, to: number) => (still && Math.abs(y - to) < rung * 1.01 ? to : y);
      const a = snap(Math.min(r * rung, R), q.y), z = snap(e * rung > R && (e - 1) * rung < R ? R : e * rung, q.y + q.h);
      c.fillStyle = this.colour(o); c.beginPath();
      // Points on a straight line change nothing but the time it takes
      const bend = (at: Float32Array, k: number) => k === r || k === e - 1 || at[k] !== at[k - 1] || at[k] !== at[k + 1];
      if (gapOnly) {
        for (let k = r; k < e; k++) if (bend(tail, k)) c.lineTo(x0 + tail[k] * gap - dx, this.Y((k + 0.5) * rung));
        c.lineTo(x0 + tail[e - 1] * gap - dx, this.Y(z)); c.lineTo(Math.min(half, x0 + front[e - 1] * way) - dx, this.Y(z));
        for (let k = e - 1; k >= r; k--) if (bend(front, k)) c.lineTo(Math.min(half, x0 + front[k] * way) - dx, this.Y((k + 0.5) * rung));
        c.lineTo(Math.min(half, x0 + front[r] * way) - dx, this.Y(a)); c.lineTo(x0 + tail[r] * gap - dx, this.Y(a));
      } else {
        c.moveTo(pileX - 30 - dx, this.Y(a) + 0.6); c.lineTo(pileX - 30 - dx, this.Y(z)); c.lineTo(x0 + front[e - 1] * way * 1.08 - dx, this.Y(z));
        for (let k = e - 1; k >= r; k--) if (bend(front, k)) c.lineTo(x0 + front[k] * way * 1.08 - dx, this.Y((k + 0.5) * rung));
        c.lineTo(x0 + front[r] * way * 1.08 - dx, this.Y(a) + 0.6);
      }
      c.closePath(); c.fill(); r = e;
    }
  }

  /** Drawn once per size and then only moved. Redrawn when its size has changed enough to see */
  protected printOf(t: Thing): Print {
    const h = Math.max(1, (this.centsOf(t) / 100) * this.scale), w = this.widthOf(t);
    const known = this.prints.get(t.look), old = known?.byBill.get(t.id);
    if (known && this.budget <= 0) return old ?? known.last;
    if (old && Math.abs(old.h / h - 1) < (Math.abs(this.vscale) < 0.004 ? 0.004 : 0.09)) return old;
    this.budget--;
    const up = above(t.look), line = clamp(h * 0.07, 1.1, this.phone ? 2 : 2.8);
    const pw = Math.ceil((w + 6) * this.dpr), ph = Math.ceil((h + up + 6) * this.dpr);
    const make = (body: boolean, had?: HTMLCanvasElement) => {
      const c = had ?? document.createElement('canvas');
      const k = c.getContext('2d', { willReadFrequently: this.memory })!;
      // A canvas that is large enough is used again. New ones in every picture make the browser stop to clean up
      if (c !== had || c.width < pw || c.height < ph) { c.width = pw; c.height = ph; } else { k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height); }
      k.setTransform(this.dpr, 0, 0, this.dpr, 3 * this.dpr, (up + 3) * this.dpr); (h < 7 && !up ? flat : t.look.draw)(new Pen(k, body, line), w, h); return c;
    };
    const print = { body: make(true, old?.body), ink: make(false, old?.ink), w, h, up, dpr: this.dpr, pw, ph };
    if (known) { known.byBill.set(t.id, print); known.last = print; } else this.prints.set(t.look, { last: print, byBill: new Map([[t.id, print]]) });
    return print;
  }
  protected drawThing(c: CanvasRenderingContext2D, t: Thing, dx: number, body: boolean) {
    const h = Math.max(1, (this.centsOf(t) / 100) * this.scale), w = this.widthOf(t), base = this.Y(t.y);
    if (base < -80) return;
    const p = this.printOf(t);
    // Where the processor paints, a drawing that stands upright is copied to whole pixels instead of worked out anew
    if (this.memory && p.dpr === this.dpr && Math.abs(t.turn) < 0.002 && Math.abs(t.squash) < 0.004 && Math.abs(h / p.h - 1) < 0.01) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(body ? p.body : p.ink, 0, 0, p.pw, p.ph, Math.round((this.pileX + this.pileW / 2 + t.x - dx - p.w / 2 - 3) * p.dpr), Math.round((base - p.h - p.up - 3) * p.dpr), p.pw, p.ph); return;
    }
    const a = Math.cos(t.turn) * this.dpr, b = Math.sin(t.turn) * this.dpr;
    const sx = ((1 + t.squash * 0.35) * w) / p.w, sy = ((1 - t.squash) * h) / p.h;
    c.setTransform(a * sx, b * sx, -b * sy, a * sy, (this.pileX + this.pileW / 2 + t.x - dx) * this.dpr, base * this.dpr);
    c.drawImage(body ? p.body : p.ink, 0, 0, p.pw, p.ph, -p.w / 2 - 3, -p.h - p.up - 3, p.pw / p.dpr, p.ph / p.dpr);
  }
  /** How far a bill has stepped back while something else is looked at */
  protected back(t: Thing) {
    const spot = this.spot ?? this.lastSpot;
    if (this.dim < 0.02 || !spot) return 0;
    if ('bills' in spot) return spot.bills.some((id) => this.holds(t, id)) ? 0 : this.dim;
    const i = this.book.stocks.findIndex((s) => s.symbol === spot.stock);
    return (t.parts ?? [t]).some((b) => (this.table.get(b.id) ?? []).some((p) => p.stock === i)) ? 0 : this.dim;
  }

  protected drawBlock(g: CanvasRenderingContext2D, i: number) {
    const b = this.blocks[i], s = this.book.stocks[i], { text } = paintOf(s.symbol), fill = this.colour(i), out = this.isOut(i), held = this.hold?.stock === i;
    if (b.h < 0) { if (out || held) this.stripes(g, i, this.stackX + b.x, this.Y(b.y - b.h), out && !held ? this.shelfW : this.stackW, -b.h * this.scale); return; }
    const h = b.h * this.scale; if (h < 0.4) return;
    const w = this.stackW + (this.shelfW - this.stackW) * clamp(out && !held ? b.x / (this.shelfX - this.stackX) : 0, 0, 1);
    const y = this.Y(b.y), sq = 1 - clamp(b.sink, -0.05, 0.09), H1 = h * sq, bulge = (1 - sq) * 26, x = this.stackX + b.x - b.peek * 5;
    // What the losses of others leave of it carries its name
    const seen = out || held ? H1 : Math.min(H1, Math.max(0, y - this.Y(this.top())));
    // A tab you can take hold of. On a phone there is no room for one at the edge of the screen
    if (H1 > 15 && !(out && this.phone)) {
      const tw = (this.phone ? 8 : 12) + b.peek * 5, th = Math.min(this.phone ? 30 : 42, H1 * 0.62), ty = y - H1 / 2;
      g.fillStyle = fill; g.beginPath(); g.roundRect(x - tw, ty - th / 2, tw + 6, th, [5, 0, 0, 5]); g.fill();
      g.fillStyle = text; const n = th > 26 ? 3 : 2;
      for (let k = 0; k < n; k++) g.fillRect(x - tw + 3, ty + (k - (n - 1) / 2) * 6 - 1, tw - 5, 2);
    }
    g.fillStyle = fill; g.beginPath(); g.roundRect(x - bulge, y - H1, w + 2 * bulge, H1, Math.min(4, H1 / 2)); g.fill();
    if (this.book.stocks[i].guest) { g.strokeStyle = INK; g.lineWidth = 2; g.setLineDash([7, 5]); g.strokeRect(x + 1, y - H1 + 1, w - 2, Math.max(0, H1 - 2)); g.setLineDash([]); }
    const focus = this.focused && this.focused !== 'day' && 'stock' in this.focused && this.focused.stock === s.symbol;
    if (b.press > 0.02 || focus) { g.strokeStyle = INK; g.lineWidth = focus ? 4 : 3 * b.press; g.strokeRect(x + 1.5, y - H1 + 1.5, w - 3, Math.max(0, H1 - 3)); }
    this.nameOn(g, i, x, y - seen, w, seen);
  }
  /** Name and amount on a stock: beside each other or on two lines, smaller before anything is left out */
  protected nameOn(g: CanvasRenderingContext2D, i: number, x: number, top: number, w: number, h: number) {
    const s = this.book.stocks[i], out = this.isOut(i), n = this.sharesOf(i), base = this.phone ? 13 : this.stackW < 150 ? 15 : 18, pad = this.phone ? (w < 74 ? 4 : 8) : 16;
    if (h < 11) return;
    // On its way out it has no amount any more
    const money = this.gain(i) ? usd(this.gain(i)) : '', share = `${n} ${n === 1 ? 'share' : 'shares'}`, changed = this.hold?.stock === i || n !== s.shares, max = w - 2 * pad;
    const need = this.wide(g, s.name, base, 800) + this.wide(g, money, base, 600) + base * 0.5;
    // In whole steps: a size that is new in every frame makes the browser draw every letter anew
    const one = Math.min(base, Math.floor((base * max) / need), Math.floor(h - 1)), widest = Math.max(this.wide(g, s.name, base, 800), this.wide(g, money, base, 600));
    const two = Math.min(base, Math.floor((base * max) / widest), Math.floor(h / 2.5));
    g.fillStyle = (this.dim > 0.5 && !this.isLit(i) && this.spot && 'stock' in this.spot) || s.guest ? INK : paintOf(s.symbol).text; g.textBaseline = 'middle';
    if (two >= base - 2 || two > one) {
      if (two < 8) return;
      const lines = [s.name, ...(money ? [money] : []), ...(changed && !out && money && h > two * 4 ? [share] : [])], lh = two * 1.3; let ty = top + h / 2 - ((lines.length - 1) * lh) / 2 + 1;
      g.textAlign = 'left'; lines.forEach((l, k) => { this.font(g, two, k ? 600 : 800); g.fillText(l, x + pad, ty); ty += lh; });
    } else if (one >= 8) {
      this.font(g, one, 800); g.textAlign = 'left'; g.fillText(s.name, x + pad, top + h / 2 + 1);
      this.font(g, one, 600); g.textAlign = 'right'; g.fillText(money, x + w - pad, top + h / 2 + 1);
    }
  }
  /** A loss: striped in the colour of the stock that is down */
  protected stripes(g: CanvasRenderingContext2D, i: number, x: number, y: number, w: number, h: number) {
    if (h < 0.5) return;
    g.fillStyle = '#e6f1fd'; g.fillRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = this.colour(i); g.lineWidth = 4; g.beginPath();
    for (let q = -h; q < w; q += 11) { g.moveTo(x + q, y + h); g.lineTo(x + q + h, y); }
    g.stroke(); g.restore(); this.fonts.delete(g);
  }
  /** What some lost comes off the top of the others, with their names above it */
  protected drawLosses(g: CanvasRenderingContext2D) {
    const losses = this.losses(); if (!losses.length) return;
    let edge = this.Y(this.full());
    for (const l of losses) { const from = Math.max(0, l.from); if (l.to > from) this.stripes(g, l.stock, this.stackX, this.Y(l.to), this.stackW, (l.to - from) * this.scale); }
    if (this.gapOpen > 0.05) edge = Math.min(edge, this.Y(this.spent() / 100));
    const size = this.phone ? 11.5 : 15, wide = this.stackW + this.gap - 2;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    losses.filter((l) => this.gain(l.stock) < 0).forEach((l, k) => {
      const { symbol, name } = this.book.stocks[l.stock], text = `${name} ${usd(this.gain(l.stock)).replace('-', '−')}`, y = edge - 7 - k * (size + 3.5);
      const w = this.wide(g, text, size, 700) + size, at = w > wide ? Math.floor((size * wide) / w) : size;
      g.fillStyle = paintOf(symbol).fill; g.fillRect(this.stackX, y - at * 0.72, at * 0.7, at * 0.7);
      this.font(g, at, 700); g.fillStyle = INK; g.fillText(text, this.stackX + at, y);
    });
  }

  protected labels(g: CanvasRenderingContext2D) {
    const size = this.phone ? 12 : this.narrow ? 13 : 16, least = size + 2, x = this.pileX + this.pileW + (this.phone ? 8 : 18), max = this.W - x - 4;
    const spot = this.spot;
    let list = this.things.filter((t) => t.on && t.label > 0 && this.hold?.thing !== t && (!this.inset || !spot || !this.back(t))).map((t) => {
      const cents = this.centsOf(t), h = (cents / 100) * this.scale, two = this.narrow && h > size * 2.4;
      return { t, cents, y: this.Y(t.y + cents / 200), h: two ? least * 2 : least, two };
    });
    if (this.narrow) {
      // Only names that fit beside their own bill: the newest, then the largest. The others are read by touching them
      const at = new Map(this.things.map((t, i) => [t, i])), newest = Math.max(...list.map((l) => at.get(l.t)!));
      const worth = (l: (typeof list)[number]) => (at.get(l.t) === newest || (spot && !this.back(l.t)) ? 1e9 : 0) + l.cents;
      const kept: typeof list = [];
      for (const l of [...list].sort((p, q) => worth(q) - worth(p))) {
        if (!l.two && this.wide(g, this.nameOf(l.t), size, 700) + this.wide(g, usd(l.cents), size, 500) + 4 > max * 1.14) { l.two = true; l.h = least * 2; }
        l.y = Math.min(l.y, this.ground - 2 - l.h / 2);
        if (kept.every((k) => Math.abs(k.y - l.y) >= (k.h + l.h) / 2 + 1)) kept.push(l);
      }
      list = kept;
    } else {
      if (list.length * least > this.room + 18) { const keep = new Set([...list].sort((p, q) => q.cents - p.cents).slice(0, Math.floor((this.room + 18) / least))); list = list.filter((l) => keep.has(l)); }
      for (let i = 0, floor = this.ground - 2; i < list.length; i++) { const l = list[i]; l.y = Math.min(l.y, floor - l.h / 2); floor = l.y - l.h / 2; }
    }
    const cut = (t: string, at: number, wide: number) => { if (this.wide(g, t, at, 700) <= wide) return t; let s = t; while (s.length > 1 && this.wide(g, `${s}…`, at, 700) > wide) s = s.slice(0, -1); return `${s.trimEnd()}…`; };
    g.textBaseline = 'middle'; g.textAlign = 'left';
    const later: (() => void)[] = [];
    for (const { t, cents, y, two } of list) {
      const real = this.Y(t.y + cents / 200), amount = usd(cents), slide = (1 - t.label) ** 3 * 14;
      g.globalAlpha = 1 - this.back(t) * 0.68; g.fillStyle = g.strokeStyle = INK;
      if (Math.abs(real - y) > 3) { g.lineWidth = 1; g.beginPath(); g.moveTo(this.pileX + this.pileW / 2 + this.widthOf(t) / 2 + 3, real); g.lineTo(x - 3, y); g.stroke(); }
      const focus = this.focused && this.focused !== 'day' && 'bill' in this.focused && this.focused.bill === t.id;
      if (focus) { g.lineWidth = 3; g.strokeRect(x - 5, y - (two ? least : least / 2) - 2, max + 2, (two ? least * 2 : least) + 3); }
      if (two) {
        const name = cut(this.nameOf(t), size, max); this.font(g, size, 700); g.fillText(name, x + slide, y - least / 2);
        const alpha = g.globalAlpha; later.push(() => { g.globalAlpha = alpha; this.font(g, size, 500); g.fillText(amount, x + slide, y + least / 2); });
      } else {
        const small = Math.floor(size * clamp((max - 4) / (this.wide(g, this.nameOf(t), size, 700) + this.wide(g, amount, size, 500)), 0.84, 1) * 4) / 4;
        const aw = this.wide(g, amount, small, 500), label = cut(this.nameOf(t), small, max - aw - 4), nw = this.wide(g, label, small, 700);
        this.font(g, small, 700); g.fillText(label, x + slide, y);
        const alpha = g.globalAlpha; later.push(() => { g.globalAlpha = alpha; this.font(g, small, 500); g.fillText(amount, x + slide + nw + 4, y); });
      }
    }
    later.forEach((write) => write());
    g.globalAlpha = 1;
  }

  /** The piece that is missing: as tall as what is still open, and as white as the bills it would pay */
  protected drawOpen(g: CanvasRenderingContext2D, R: number) {
    // On top of what stands there, also of what the losses took
    const left = this.left(), stands = this.full(), h = Math.max(0, this.spent() / 100 - Math.max(stands, 0)) * this.scale * this.gapOpen; if (!left || h < 3) return;
    R = this.Y(stands);
    const x = this.stackX, w = this.stackW, size = this.phone ? 12.5 : this.stackW < 150 ? 14 : 17;
    g.globalAlpha = Math.min(1, this.gapOpen * 1.4);
    g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x + 1, R - h, w - 2, h - 2, 4); g.fill(); g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]);
    const text = `${usd(left)} open`, wide = this.wide(g, text, size, 800), at = wide > w - 12 ? Math.floor((size * (w - 12)) / wide) : size;
    this.font(g, at, 800); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, h > at + 5 ? R - h / 2 : R - h - at * 0.7);
    g.globalAlpha = 1;
  }

  /**
   * What the stocks gained, left of the stack where no hand and no missing piece covers it. If some lost,
   * the sum stands there as a sum. Returns where its line starts
   */
  protected drawTotal(g: CanvasRenderingContext2D, R: number) {
    const right = this.stackX - (this.phone ? 10 : 20), room = right - (this.phone ? 4 : this.shelfX - 34);
    const text = usd(this.reach()).replace('-', '−'), big = this.phone ? 19 : 34, note = this.phone ? 12 : 15;
    const gains = this.gains(), up = gains.filter((v) => v > 0).reduce((a, v) => a + v, 0), lost = up - gains.reduce((a, v) => a + v, 0);
    const words = !this.phone && room >= 150, sums = lost ? [`+${usd(up)}${words ? ' gained' : ''}`, `−${usd(lost)}${words ? ' lost' : ''}`] : [this.book.stocks.some((s) => s.guest) ? (words ? 'would have gained' : 'would gain') : words ? `gained in ${monthName(this.month.month)}` : 'gained'];
    // Sized for the length of the text, not for its digits, so that it stands still while it counts
    const size = Math.max(10, Math.min(big, Math.floor(room / (text.length * 0.585))));
    g.fillStyle = INK; g.textBaseline = 'alphabetic';
    if (this.phone && size < 13) {
      // Too long to stand beside the stack, so it stands on top of what is there
      const open = this.left() ? Math.max(0, this.spent() / 100 - this.full()) * this.scale * this.gapOpen : 0, names = gains.filter((v) => v < 0).length * 15;
      const y = Math.min(R, this.Y(this.full())) - (open >= 3 && open < 18 ? open + 14 : open) - names - 8, wide = this.wide(g, text, 17, 800);
      g.textAlign = 'left'; this.font(g, 17, 800); g.fillText(text, 6, y);
      this.font(g, note, 600); g.fillText(sums.join(' '), wide + 11, y);
      return 4;
    }
    let shelf = 0; this.blocks.forEach((b, i) => { if (this.isOut(i)) shelf = Math.max(shelf, b.y + Math.abs(b.h)); });
    const y = Math.min(R, shelf ? this.Y(shelf) - 4 : R) - 8;
    g.textAlign = 'right'; this.font(g, size, 800); g.fillText(text, right, y);
    [...sums].reverse().forEach((line, k) => {
      const at = Math.min(note, Math.floor((note * room) / this.wide(g, line, note, 600)));
      this.font(g, at, 600); g.fillText(line, right, y - size * 0.86 - 3 - k * (note + 3));
    });
    // Not across what stands on the shelf
    return shelf && this.Y(shelf) < R + 4 ? this.stackX - 4 : this.phone ? 4 : right - room;
  }

  /** What the month's bills come to, on top of them as the gain stands on top of the stack */
  protected drawSpent(g: CanvasRenderingContext2D) {
    if (this.hold?.thing && this.glove.seen) return; // the glove is there
    const lying = this.things.filter((t) => t.on && t.label > 0 && this.hold?.thing !== t); if (!lying.length) return;
    const total = lying.reduce((a, t) => a + this.centsOf(t), 0), text = `${usd(total)} in bills`, base = this.phone ? 12 : 16, wide = this.wide(g, text, base, 700);
    const size = wide > this.pileW ? Math.max(8, Math.floor((base * this.pileW) / wide)) : base, top = this.Y(total / 100), line = this.Y(this.top());
    // Never on the line that shows the reach
    const y = (line < top && line > top - 34 ? line : top) - (this.phone ? 10 : 14);
    g.globalAlpha = 1 - this.dim * 0.5; g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; this.font(g, size, 700);
    g.fillText(text, this.pileX + this.pileW / 2, y); g.globalAlpha = 1;
  }

  protected drawGlove(g: CanvasRenderingContext2D) {
    const { x, y, shut, seen } = this.glove; if (!seen) return;
    const s = this.phone ? 0.86 : 1.15;
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(0.5); g.translate(-6, -5);
    const finger = shut ? 13 : 24;
    const shapes = [[0, 0, 11, finger + 12], [11, -3, 11, finger + 15], [22, -1, 11, finger + 13], [32, 4, 10, finger + 8]].map(([fx, fy, fw, fh]) => [fx, fy + (shut ? 6 : 0), fw, fh, 5.5]);
    const all = [...shapes, [0, 18, 42, 26, 12], [-9, shut ? 22 : 16, 14, 22, 7]], cuff = [5, 42, 32, 13, 3];
    g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = INK; g.lineWidth = 5;
    for (const [a, b, c, d, e] of [...all, cuff]) { g.beginPath(); g.roundRect(a, b, c, d, e); g.stroke(); }
    g.fillStyle = PAPER; for (const [a, b, c, d, e] of all) { g.beginPath(); g.roundRect(a, b, c, d, e); g.fill(); }
    g.fillStyle = INK; { const [a, b, c, d, e] = cuff; g.beginPath(); g.roundRect(a, b, c, d, e); g.fill(); }
    g.lineWidth = 2; g.beginPath(); for (const fx of [11, 22, 32]) { g.moveTo(fx, shut ? 10 : 6); g.lineTo(fx, finger + 9); } g.stroke();
    g.restore();
  }

  protected draw(_dt: number) {
    const { g, pg, dpr } = this; if (!g || !pg || !this.W) return;
    if (this.dim > 0.02) this.share();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = SKY; g.fillRect(0, 0, this.W, this.H);
    g.fillStyle = INK; g.fillRect(0, this.ground, this.W, this.H - this.ground);
    this.moneyPath(g, 0, true);

    const dx = this.pileX - 30, carried = this.hold?.thing ?? null;
    pg.setTransform(dpr, 0, 0, dpr, 0, 0); pg.clearRect(0, 0, this.pileW + 60, this.ground);
    const seen = [...this.leaving, ...this.things].filter((t) => !t.gone && t !== carried && this.Y(t.y) > -80);
    this.budget = this.opts.calm ? 99 : 1;
    for (const t of seen) this.drawThing(pg, t, dx, true);
    pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.globalCompositeOperation = 'source-atop'; this.moneyPath(pg, dx, false);
    // A bill someone looks at keeps its colours; the others step back
    if (this.dim > 0.02) for (const t of seen) {
      const by = this.back(t); if (!by || !('bills' in (this.spot ?? this.lastSpot ?? {}))) continue;
      pg.globalAlpha = by * 0.78; pg.fillStyle = '#d3e8fb'; pg.fillRect(0, this.Y(t.y + this.centsOf(t) / 100), this.pileW + 60, (this.centsOf(t) / 100) * this.scale + 0.5);
    }
    pg.globalAlpha = 1; pg.globalCompositeOperation = 'source-over';
    for (const t of seen) { pg.globalAlpha = 1 - this.back(t) * 0.68; this.drawThing(pg, t, dx, false); }
    pg.globalAlpha = 1;
    if (carried) { this.drawThing(pg, carried, dx, true); this.drawThing(pg, carried, dx, false); }
    pg.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.blocks.forEach((_, i) => { if (this.hold?.stock !== i) this.drawBlock(g, i); });
    for (const s of this.slabs) {
      g.save(); g.translate(s.x + s.w / 2, s.y + s.h / 2); g.rotate(s.turn); g.fillStyle = s.fill; g.beginPath(); g.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, Math.min(4, s.h / 2)); g.fill();
      if (s.h > 13) { this.font(g, Math.min(this.phone ? 13 : 18, s.h * 0.8), 800); g.fillStyle = s.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.text, 0, 1); }
      g.restore(); this.fonts.delete(g); // the font went back with it
    }

    if (this.day > 0 && this.book.stocks.length) {
      const R = this.Y(this.top());
      this.drawLosses(g);
      this.drawOpen(g, R);
      g.fillStyle = pg.fillStyle = INK; pg.fillRect(0, R - 1.5, this.pileW + 36, 3);
      const from = this.drawTotal(g, R);
      g.fillStyle = INK; g.fillRect(from, R - 1.5, this.pileX - 30 - from + 0.5, 3);
    }
    this.labels(g);
    this.drawSpent(g);
    if (this.hold && this.hold.stock >= 0) this.drawBlock(g, this.hold.stock);
    if (carried) { this.drawThing(g, carried, 0, true); this.drawThing(g, carried, 0, false); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    if (!this.inset) this.drawDays(g);
    this.drawGlove(g);
  }
  protected drawDays(g: CanvasRenderingContext2D) {
    const { trackA: a, trackB: b, trackY: y, month } = this; if (month.days < 1) return;
    const X = (d: number) => a + ((b - a) * (d - 1)) / Math.max(1, month.days - 1);
    g.fillStyle = '#6b679c'; g.fillRect(a, y - 1, b - a, 2);
    for (const t of month.bills) { g.beginPath(); g.arc(X(t.day), y, 2.5, 0, 7); g.fill(); }
    const kw = this.phone ? 78 : 104, kh = this.phone ? 28 : 34, kx = clamp(X(this.dayShown) - kw / 2, 8, this.W - kw - 8);
    g.fillStyle = PAPER; g.beginPath(); g.roundRect(kx, y - kh / 2, kw, kh, 7); g.fill();
    if (this.focused === 'day') { g.strokeStyle = '#ffc928'; g.lineWidth = 4; g.stroke(); }
    g.fillStyle = INK; this.font(g, this.phone ? 14 : 17, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    const at = Math.max(1, this.day); g.fillText(shortDay(`${month.month}-${String(at).padStart(2, '0')}`), kx + kw / 2, y + 1);
    // Points both ways: it can be pulled
    for (const [side, px] of [[-1, kx + 9], [1, kx + kw - 9]] as const) { g.beginPath(); g.moveTo(px + side * 3, y); g.lineTo(px - side * 2, y - 5); g.lineTo(px - side * 2, y + 5); g.fill(); }
  }
}
