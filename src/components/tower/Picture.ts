import { monthName, shortDay } from '../../utils/shortDay';
import { formatCurrency } from '../../utils/formatters';
import { bandsOf, payersOf } from '../../utils/tower';
import { above, INK, Look, PAPER, Pen } from './art';
import { fade, paintOf } from './colours';
import { clamp, ROWS, Thing, Towers, usd } from './Towers';

const SKY = '#b1d9ff', FONT = 'Archivo, sans-serif';
interface Print { body: HTMLCanvasElement; ink: HTMLCanvasElement; w: number; h: number; up: number }

/** How it looks. The pile has a layer of its own, so that it never has to be copied */
export abstract class Picture extends Towers {
  protected g: CanvasRenderingContext2D | null;
  protected pg: CanvasRenderingContext2D | null;
  /** By drawing, then by bill. The last one stands in for a bill that has none of its own yet */
  protected prints = new Map<Look, { last: Print; byBill: Map<string, Print> }>();
  protected widths = new Map<string, number>();
  /** Who pays for what, worked out once a frame */
  protected table = new Map<string, { stock: number; cents: number }[]>();
  protected budget = 0;

  constructor(protected canvas: HTMLCanvasElement, protected pile: HTMLCanvasElement) {
    super();
    // A page without a canvas (a test, an old browser) still has the same figures around it
    const context = (c: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings) => {
      try { return c.getContext('2d', options); } catch { return null; }
    };
    this.g = context(canvas, { alpha: false });
    this.pg = context(pile);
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
    const { fill } = paintOf(this.book.stocks[i].symbol);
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
      if (gapOnly) {
        for (let k = r; k < e; k++) c.lineTo(x0 + tail[k] * gap - dx, this.Y((k + 0.5) * rung));
        c.lineTo(x0 + tail[e - 1] * gap - dx, this.Y(z)); c.lineTo(Math.min(half, x0 + front[e - 1] * way) - dx, this.Y(z));
        for (let k = e - 1; k >= r; k--) c.lineTo(Math.min(half, x0 + front[k] * way) - dx, this.Y((k + 0.5) * rung));
        c.lineTo(Math.min(half, x0 + front[r] * way) - dx, this.Y(a)); c.lineTo(x0 + tail[r] * gap - dx, this.Y(a));
      } else {
        c.moveTo(pileX - 30 - dx, this.Y(a) + 0.6); c.lineTo(pileX - 30 - dx, this.Y(z)); c.lineTo(x0 + front[e - 1] * way * 1.08 - dx, this.Y(z));
        for (let k = e - 1; k >= r; k--) c.lineTo(x0 + front[k] * way * 1.08 - dx, this.Y((k + 0.5) * rung));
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
    const make = (body: boolean, c = document.createElement('canvas')) => {
      c.width = Math.ceil((w + 6) * this.dpr); c.height = Math.ceil((h + up + 6) * this.dpr);
      const k = c.getContext('2d')!; k.scale(this.dpr, this.dpr); k.translate(3, up + 3); t.look.draw(new Pen(k, body, line), w, h); return c;
    };
    const print = { body: make(true, old?.body), ink: make(false, old?.ink), w, h, up };
    if (known) { known.byBill.set(t.id, print); known.last = print; } else this.prints.set(t.look, { last: print, byBill: new Map([[t.id, print]]) });
    return print;
  }
  protected drawThing(c: CanvasRenderingContext2D, t: Thing, dx: number, body: boolean) {
    const h = Math.max(1, (this.centsOf(t) / 100) * this.scale), w = this.widthOf(t), base = this.Y(t.y);
    if (base < -80) return;
    const p = this.printOf(t), a = Math.cos(t.turn) * this.dpr, b = Math.sin(t.turn) * this.dpr;
    const sx = ((1 + t.squash * 0.35) * w) / p.w, sy = ((1 - t.squash) * h) / p.h;
    c.setTransform(a * sx, b * sx, -b * sy, a * sy, (this.pileX + this.pileW / 2 + t.x - dx) * this.dpr, base * this.dpr);
    c.drawImage(body ? p.body : p.ink, -p.w / 2 - 3, -p.h - p.up - 3, p.body.width / this.dpr, p.body.height / this.dpr);
  }
  /** How far a bill has stepped back while something else is looked at */
  protected back(t: Thing) {
    const spot = this.spot ?? this.lastSpot;
    if (this.dim < 0.02 || !spot) return 0;
    if ('bills' in spot) return spot.bills.includes(t.id) ? 0 : this.dim;
    const i = this.book.stocks.findIndex((s) => s.symbol === spot.stock);
    return (this.table.get(t.id) ?? []).some((p) => p.stock === i) ? 0 : this.dim;
  }

  protected drawBlock(g: CanvasRenderingContext2D, i: number) {
    const b = this.blocks[i], s = this.book.stocks[i], { text } = paintOf(s.symbol), fill = this.colour(i), out = this.isOut(i), held = this.hold?.stock === i;
    if (b.h < -0.01) {
      if (out) return;
      const deep = -b.h * this.scale; let from = 0;
      for (let j = 0; j < i; j++) if (this.blocks[j].h < 0 && !this.isOut(j)) from += -this.blocks[j].h * this.scale;
      const lip = this.phone ? 10 : 16, px = this.stackX - lip, pw = this.stackW + 2 * lip;
      g.fillStyle = SKY; g.fillRect(px, this.ground + from - 1, pw, deep + 1);
      g.save(); g.beginPath(); g.rect(px, this.ground + from, pw, deep); g.clip(); g.strokeStyle = fill; g.lineWidth = 5; g.beginPath();
      for (let q = -deep; q < pw; q += 13) { g.moveTo(px + q, this.ground + from + deep); g.lineTo(px + q + deep, this.ground + from); }
      g.stroke(); g.restore();
      const row = this.blocks.slice(0, i).filter((o, j) => o.h < -0.01 && !this.isOut(j)).length, size = this.phone ? 11.5 : 14;
      this.font(g, size, 700); g.fillStyle = PAPER; g.textAlign = 'right'; g.textBaseline = 'middle';
      if (!this.phone && row < 4) g.fillText(`${s.name} ${usd(this.gain(i))}`, px - 8, this.ground + 12 + row * (size + 2));
      if (this.phone && !row) g.fillText(usd(-this.pit() * -100), this.stackX + this.stackW, this.ground - 9);
      return;
    }
    const h = b.h * this.scale; if (h < 0.4) return;
    const w = this.stackW + (this.shelfW - this.stackW) * clamp(out && !held ? b.x / (this.shelfX - this.stackX) : 0, 0, 1);
    const y = this.Y(b.y), sq = 1 - clamp(b.sink, -0.05, 0.09), H1 = h * sq, bulge = (1 - sq) * 26, x = this.stackX + b.x - b.peek * 5;
    // A tab you can take hold of
    if (H1 > 15) {
      const tw = (this.phone ? 8 : 12) + b.peek * 5, th = Math.min(this.phone ? 30 : 42, H1 * 0.62), ty = y - H1 / 2;
      g.fillStyle = fill; g.beginPath(); g.roundRect(x - tw, ty - th / 2, tw + 6, th, [5, 0, 0, 5]); g.fill();
      g.fillStyle = text; const n = th > 26 ? 3 : 2;
      for (let k = 0; k < n; k++) g.fillRect(x - tw + 3, ty + (k - (n - 1) / 2) * 6 - 1, tw - 5, 2);
    }
    g.fillStyle = fill; g.beginPath(); g.roundRect(x - bulge, y - H1, w + 2 * bulge, H1, Math.min(4, H1 / 2)); g.fill();
    const focus = this.focused && this.focused !== 'day' && 'stock' in this.focused && this.focused.stock === s.symbol;
    if (b.press > 0.02 || focus) { g.strokeStyle = INK; g.lineWidth = focus ? 4 : 3 * b.press; g.strokeRect(x + 1.5, y - H1 + 1.5, w - 3, Math.max(0, H1 - 3)); }
    const size = this.phone ? 13 : this.stackW < 150 ? 15 : 18, small = w < 74;
    if (H1 < size + 1) return;
    g.fillStyle = this.dim > 0.5 && !this.isLit(i) && this.spot && 'stock' in this.spot ? INK : text; g.textBaseline = 'middle'; g.textAlign = 'left';
    const money = usd(this.gain(i)), pad = small ? 4 : this.phone ? 8 : 16, n = this.sharesOf(i), share = `${n} ${n === 1 ? 'share' : 'shares'}`;
    const changed = held || n !== s.shares, two = H1 > size * (this.phone ? 2.5 : 2.9);
    // In whole steps: a size that is new in every frame makes the browser draw every letter anew
    const fit = (t: string, at: number, weight: number) => { const wide = this.wide(g, t, at, weight), max = w - 2 * pad, by = wide > max ? Math.max(8, Math.floor((at * max) / wide)) : at; this.font(g, by, weight); return (wide * by) / at; };
    if (!two) {
      const used = fit(s.name, small ? 11.5 : size, 800); g.fillText(s.name, x + pad, y - H1 / 2 + 1);
      const right = changed ? share : money, by = this.phone ? 12 : size - 1, rw = this.wide(g, right, by, 600); this.font(g, by, 600);
      if (!small && used + rw + 2 * pad + 4 < w) { g.textAlign = 'right'; g.fillText(right, x + w - pad, y - H1 / 2 + 1); }
    } else {
      const lines = [s.name, money, ...(changed && !small && H1 > size * 4 ? [share] : [])], lh = size * 1.3; let ty = y - H1 / 2 - ((lines.length - 1) * lh) / 2 + 1;
      lines.forEach((l, k) => { fit(l, small ? 11.5 : k ? size - 1 : size, k ? 600 : 800); g.fillText(l, x + pad, ty); ty += lh; });
    }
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
        if (!l.two && this.wide(g, l.t.look.name, size, 700) + this.wide(g, usd(l.cents), size, 500) + 4 > max * 1.14) { l.two = true; l.h = least * 2; }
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
        const name = cut(t.look.name, size, max); this.font(g, size, 700); g.fillText(name, x + slide, y - least / 2);
        const alpha = g.globalAlpha; later.push(() => { g.globalAlpha = alpha; this.font(g, size, 500); g.fillText(amount, x + slide, y + least / 2); });
      } else {
        const small = Math.floor(size * clamp((max - 4) / (this.wide(g, t.look.name, size, 700) + this.wide(g, amount, size, 500)), 0.84, 1) * 4) / 4;
        const aw = this.wide(g, amount, small, 500), label = cut(t.look.name, small, max - aw - 4), nw = this.wide(g, label, small, 700);
        this.font(g, small, 700); g.fillText(label, x + slide, y);
        const alpha = g.globalAlpha; later.push(() => { g.globalAlpha = alpha; this.font(g, small, 500); g.fillText(amount, x + slide + nw + 4, y); });
      }
    }
    later.forEach((write) => write());
    g.globalAlpha = 1;
  }

  /** The piece that is missing: as tall as what is still open, and as white as the bills it would pay */
  protected drawOpen(g: CanvasRenderingContext2D, R: number) {
    const left = this.left(), h = (left / 100) * this.scale * this.gapOpen; if (!left || h < 3) return;
    const x = this.stackX, w = this.stackW, size = this.phone ? 12.5 : this.stackW < 150 ? 14 : 17;
    g.globalAlpha = Math.min(1, this.gapOpen * 1.4);
    g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x + 1, R - h, w - 2, h - 2, 4); g.fill(); g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]);
    const text = `${usd(left)} open`, wide = this.wide(g, text, size, 800), at = wide > w - 12 ? Math.floor((size * (w - 12)) / wide) : size;
    this.font(g, at, 800); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, h > at + 5 ? R - h / 2 : R - h - at * 0.7);
    g.globalAlpha = 1;
  }

  /** What the stocks gained, left of the stack where no hand and no missing piece covers it. Returns where its line starts */
  protected drawTotal(g: CanvasRenderingContext2D, R: number) {
    const right = this.stackX - (this.phone ? 10 : 20), room = right - (this.phone ? 4 : this.shelfX - 34);
    const text = formatCurrency(Math.round(this.shown) / 100), big = this.phone ? 19 : 34;
    // Sized for the length of the text, not for its digits, so that it stands still while it counts
    const size = Math.max(10, Math.min(big, Math.floor(room / (text.length * 0.585)))), note = this.phone ? 12 : 15;
    if (this.phone && size < 13) {
      // Too long to stand beside the stack, so it stands on top of what is there
      const open = this.left() ? (this.left() / 100) * this.scale * this.gapOpen : 0;
      const over = open >= 3 && open < 18 ? open + 14 : open, label = this.shown < 0 ? 'lost' : 'gained';
      g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      const wide = this.wide(g, text, 17, 800);
      this.font(g, 17, 800); g.fillText(text, 6, R - over - 8); this.font(g, note, 600); g.fillText(label, wide + 11, R - over - 8);
      return 4;
    }
    let shelf = 0; this.blocks.forEach((b, i) => { if (this.isOut(i)) shelf = Math.max(shelf, b.y + Math.max(0, b.h)); });
    const y = Math.min(R, shelf ? this.Y(shelf) - note * 1.5 : R);
    g.fillStyle = INK; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    this.font(g, size, 800); g.fillText(text, right, y - 8);
    this.font(g, note, 600); g.fillText(this.shown < 0 ? 'lost' : this.phone || room < 150 ? 'gained' : `gained in ${monthName(this.month.month)}`, right, y + note * 1.15);
    return this.phone ? 4 : right - room;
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

    this.blocks.forEach((b, i) => { if (b.h < 0) this.drawBlock(g, i); });
    this.blocks.forEach((b, i) => { if (b.h >= 0 && this.hold?.stock !== i) this.drawBlock(g, i); });
    for (const s of this.slabs) {
      g.save(); g.translate(s.x + s.w / 2, s.y + s.h / 2); g.rotate(s.turn); g.fillStyle = s.fill; g.beginPath(); g.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, Math.min(4, s.h / 2)); g.fill();
      if (s.h > 13) { this.font(g, Math.min(this.phone ? 13 : 18, s.h * 0.8), 800); g.fillStyle = s.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.text, 0, 1); }
      g.restore(); this.fonts.delete(g); // the font went back with it
    }

    if (this.day > 0 && this.book.stocks.length) {
      const R = this.Y(this.top());
      this.drawOpen(g, R);
      g.fillStyle = pg.fillStyle = INK; pg.fillRect(0, R - 1.5, this.pileW + 36, 3);
      const from = this.drawTotal(g, R);
      g.fillStyle = INK; g.fillRect(from, R - 1.5, this.pileX - 30 - from + 0.5, 3);
    }
    this.labels(g);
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
