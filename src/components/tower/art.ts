import { ExpenseCategory } from '../../types';

/**
 * The things in the pile. Each fills its box from edge to edge, because the
 * height of the box is its price. Drawn twice: first the body, which takes the
 * colour of whoever paid for it, then the ink on top.
 */
export const INK = '#1a1446';
export const PAPER = '#ffffff';

type Draw = (p: Pen, w: number, h: number) => void;

export class Pen {
  constructor(private c: CanvasRenderingContext2D, private body: boolean, public t: number) {}
  private path(d: (c: CanvasRenderingContext2D) => void) { this.c.beginPath(); d(this.c); }
  /** Takes colour, with an ink outline */
  shape(d: (c: CanvasRenderingContext2D) => void) {
    this.path(d);
    if (this.body) { this.c.fillStyle = PAPER; this.c.fill(); } else this.ink();
  }
  /** Stays white whoever pays */
  white(d: (c: CanvasRenderingContext2D) => void) {
    if (this.body) return;
    this.path(d); this.c.fillStyle = PAPER; this.c.fill(); this.ink();
  }
  solid(d: (c: CanvasRenderingContext2D) => void) {
    if (this.body) return;
    this.path(d); this.c.fillStyle = INK; this.c.fill();
  }
  line(d: (c: CanvasRenderingContext2D) => void, t = this.t) {
    if (this.body) return;
    this.path(d); this.ink(t);
  }
  /** Back to an unbroken line */
  plain() { this.c.setLineDash([]); }
  private ink(t = this.t) {
    this.c.strokeStyle = INK; this.c.lineWidth = t; this.c.lineJoin = this.c.lineCap = 'round'; this.c.stroke();
  }
}

const rr = (x: number, y: number, w: number, h: number, r: number | number[]) => (c: CanvasRenderingContext2D) =>
  c.roundRect(x, y, Math.max(0, w), Math.max(0, h), r);
const dot = (x: number, y: number, r: number) => (c: CanvasRenderingContext2D) => { c.arc(x, y, Math.max(0, r), 0, 7); };
const oval = (x: number, y: number, rx: number, ry: number) => (c: CanvasRenderingContext2D) => {
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, 7);
};

// An old handset, lying on its back
const phone: Draw = (p, w, h) => {
  const o = p.t / 2, e = w * 0.25;
  p.shape((c) => {
    c.moveTo(o, h * 0.42);
    c.quadraticCurveTo(o, o, e * 0.6, o);
    c.lineTo(w - e * 0.6, o);
    c.quadraticCurveTo(w - o, o, w - o, h * 0.42);
    c.lineTo(w - o, h - o); c.lineTo(w - e, h - o);
    c.quadraticCurveTo(w - e, h * 0.56, w - e * 1.35, h * 0.56);
    c.lineTo(e * 1.35, h * 0.56);
    c.quadraticCurveTo(e, h * 0.56, e, h - o);
    c.lineTo(o, h - o); c.closePath();
  });
  p.line((c) => { c.moveTo(o, h * 0.72); c.lineTo(e, h * 0.72); c.moveTo(w - e, h * 0.72); c.lineTo(w - o, h * 0.72); });
  p.line((c) => { c.moveTo(w * 0.36, h * 0.26); c.lineTo(w * 0.64, h * 0.26); });
};

const loaf: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape((c) => {
    c.moveTo(w * 0.05, h - o);
    c.quadraticCurveTo(o - w * 0.02, h * 0.62, w * 0.03, h * 0.4);
    c.quadraticCurveTo(w * 0.08, o, w * 0.25, o);
    c.lineTo(w * 0.75, o);
    c.quadraticCurveTo(w * 0.92, o, w * 0.97, h * 0.4);
    c.quadraticCurveTo(w * 1.02 - o, h * 0.62, w * 0.95, h - o);
    c.closePath();
  });
  for (let i = 0; i < 4; i++) {
    const x = w * (0.2 + i * 0.18);
    p.white((c) => {
      c.moveTo(x, h * 0.5); c.quadraticCurveTo(x + w * 0.02, h * 0.2, x + w * 0.1, h * 0.15);
      c.quadraticCurveTo(x + w * 0.09, h * 0.4, x, h * 0.5);
    });
  }
  p.line((c) => { c.moveTo(w * 0.09, h * 0.78); c.lineTo(w * 0.4, h * 0.78); c.moveTo(w * 0.47, h * 0.78); c.lineTo(w * 0.53, h * 0.78); });
};

const bus: Draw = (p, w, h) => {
  const o = p.t / 2, r = h * 0.14, base = h - r * 0.75;
  p.shape(rr(o, o, w - 2 * o, base - o, [h * 0.14, h * 0.2, h * 0.06, h * 0.06]));
  p.solid(rr(o, h * 0.6, w - 2 * o, h * 0.09, 0));
  const n = Math.max(3, Math.round(w / (h * 0.42))), door = w * 0.15, gap = w * 0.022, left = w * 0.045;
  const ww = (w - left * 1.2 - door - gap * (n + 1)) / n;
  for (let i = 0; i < n; i++) p.white(rr(left + i * (ww + gap), h * 0.18, ww, h * 0.31, h * 0.04));
  p.white(rr(w - door - left * 0.6, h * 0.18, door, base - h * 0.23, h * 0.04));
  p.line((c) => { const x = w - left * 0.6 - door / 2; c.moveTo(x, h * 0.18); c.lineTo(x, base - h * 0.05); });
  for (const x of [w * 0.2, w * 0.7]) { p.solid(dot(x, h - r, r)); p.white(dot(x, h - r, r * 0.42)); }
};

// A strip of film: flat, and still known by its holes
const film: Draw = (p, w, h) => {
  const o = p.t / 2, n = Math.max(3, Math.round(w / (h * 2.1))), frame = (w - 2 * o) / n, hole = Math.max(1.2, h * 0.13);
  p.shape(rr(o, o, w - 2 * o, h - 2 * o, 1));
  for (let i = 0; i < n; i++) p.white(rr(o + frame * (i + 0.1), h * 0.28, frame * 0.8, h * 0.44, 1));
  for (let x = o + hole; x < w - hole * 1.5; x += hole * 2.3) for (const y of [h * 0.1, h * 0.9 - hole]) p.solid((c) => c.rect(x, y, hole, hole));
  const x = o + frame * (Math.floor(n / 2) + 0.5), s = h * 0.17;
  p.solid((c) => { c.moveTo(x - s * 0.8, h / 2 - s); c.lineTo(x + s, h / 2); c.lineTo(x - s * 0.8, h / 2 + s); });
};

const dinner: Draw = (p, w, h) => {
  const o = p.t / 2, plate = h * 0.17, knob = h * 0.12;
  p.shape(dot(w / 2, knob + o, knob));
  p.shape((c) => {
    c.moveTo(w * 0.1, h - plate);
    c.bezierCurveTo(w * 0.12, h * 0.1, w * 0.88, h * 0.1, w * 0.9, h - plate);
    c.closePath();
  });
  p.line((c) => { c.moveTo(w * 0.2, h * 0.66); c.quadraticCurveTo(w * 0.24, h * 0.42, w * 0.38, h * 0.36); });
  p.shape(rr(o, h - plate, w - 2 * o, plate - o, [1, 1, plate, plate]));
};

const router: Draw = (p, w, h) => {
  const o = p.t / 2, top = h * 0.44, a = w * 0.045;
  for (const x of [w * 0.1, w * 0.9 - a]) p.shape(rr(x, o, a, h * 0.6, a / 2));
  for (const r of [0.34, 0.2]) p.line((c) => { c.arc(w / 2, h * 0.4, h * r, Math.PI * 1.2, Math.PI * 1.8); }, p.t * 1.3);
  p.solid(dot(w / 2, h * 0.35, p.t * 1.1));
  p.shape(rr(o, top, w - 2 * o, h - top - o, h * 0.12));
  for (let i = 0; i < 4; i++) p.solid(dot(w * (0.14 + i * 0.09), h * 0.72, h * 0.045));
  p.line((c) => { c.moveTo(w * 0.62, h * 0.72); c.lineTo(w * 0.86, h * 0.72); });
};

const melon: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape(oval(w / 2, h / 2, w / 2 - o, h / 2 - o));
  for (const s of [-0.62, -0.2, 0.2, 0.62]) p.line((c) => {
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const u = -0.93 + (1.86 * i) / n, y = h / 2 + s * Math.sqrt(1 - u * u) * h * 0.46 + (i % 2 ? 1 : -1) * h * 0.022;
      c.lineTo(w / 2 + u * w * 0.48, y);
    }
  }, p.t * 1.7);
};

const pad: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape((c) => {
    c.moveTo(w * 0.2, o); c.lineTo(w * 0.8, o);
    c.bezierCurveTo(w * 0.95, o, w - o, h * 0.6, w * 0.97, h * 0.85);
    c.bezierCurveTo(w * 0.94, h * 1.08, w * 0.8, h * 0.98, w * 0.72, h * 0.7);
    c.lineTo(w * 0.28, h * 0.7);
    c.bezierCurveTo(w * 0.2, h * 0.98, w * 0.06, h * 1.08, w * 0.03, h * 0.85);
    c.bezierCurveTo(o, h * 0.6, w * 0.05, o, w * 0.2, o);
  });
  const s = h * 0.2, x = w * 0.22, y = h * 0.4;
  p.line((c) => { c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s); }, h * 0.13);
  p.solid(dot(w * 0.74, h * 0.46, h * 0.09)); p.solid(dot(w * 0.82, h * 0.3, h * 0.09));
};

const bulb: Draw = (p, w, h) => {
  const o = p.t / 2, r = h / 2 - o, cx = w - r - o, cap = w * 0.27;
  p.shape((c) => {
    c.moveTo(cap, h * 0.3);
    c.bezierCurveTo(cx - r * 1.2, h * 0.28, cx - r * 0.9, o, cx, o);
    c.arc(cx, h / 2, r, -Math.PI / 2, Math.PI / 2);
    c.bezierCurveTo(cx - r * 0.9, h - o, cx - r * 1.2, h * 0.72, cap, h * 0.7);
    c.closePath();
  });
  p.shape(rr(w * 0.07, h * 0.27, cap - w * 0.07, h * 0.46, h * 0.05));
  p.solid(rr(0, h * 0.38, w * 0.07, h * 0.24, 2));
  for (const x of [0.12, 0.17, 0.22]) p.line((c) => { c.moveTo(w * x, h * 0.27); c.lineTo(w * (x + 0.015), h * 0.73); });
  p.line((c) => {
    c.moveTo(cap, h * 0.42); c.lineTo(cx - r * 0.2, h * 0.38);
    for (let i = 0; i < 5; i++) c.lineTo(cx + (i % 2 ? -0.08 : 0.16) * r, h * (0.4 + i * 0.05));
    c.lineTo(cx - r * 0.2, h * 0.62); c.lineTo(cap, h * 0.58);
  });
};

// The saucer is the price. The cup only stands on the end that sticks out
const coffee: Draw = (p, w, h) => {
  const s = Math.max(24, Math.min(36, w * 0.17)), x = w - s * 1.12, y = -s * 0.86;
  p.shape((c) => { c.arc(x + s * 0.8, y + s * 0.36, s * 0.22, -1.3, 1.5); });
  p.shape((c) => {
    c.moveTo(x, y); c.lineTo(x + s * 0.8, y);
    c.quadraticCurveTo(x + s * 0.8, 0, x + s * 0.5, 0); c.lineTo(x + s * 0.3, 0);
    c.quadraticCurveTo(x, 0, x, y); c.closePath();
  });
  p.solid(rr(x, y, s * 0.8, s * 0.17, 1));
  p.line((c) => { for (const u of [0.28, 0.54]) { c.moveTo(x + s * u, y - s * 0.14); c.quadraticCurveTo(x + s * (u + 0.13), y - s * 0.3, x + s * u, y - s * 0.46); } });
  p.shape(rr(0, 0, w, h, h / 2));
  p.line(rr(p.t * 0.25, p.t * 0.25, w - p.t * 0.5, Math.max(1, h - p.t * 0.5), h / 2), p.t * 0.6);
};

const eggs: Draw = (p, w, h) => {
  const o = p.t / 2, n = Math.max(4, Math.round(w / (h * 0.62))), s = (w - 2 * o) / n;
  for (let i = 0; i < n; i++) p.white((c) => {
    const x = o + s * (i + 0.5);
    c.moveTo(x - s * 0.36, h * 0.6); c.bezierCurveTo(x - s * 0.36, o - h * 0.02, x + s * 0.36, o - h * 0.02, x + s * 0.36, h * 0.6);
  });
  p.shape((c) => {
    c.moveTo(o, h * 0.42);
    for (let i = 0; i < n; i++) { const x = o + s * i; c.quadraticCurveTo(x + s / 2, h * 0.76, x + s, h * 0.42); }
    c.lineTo(w - o - w * 0.025, h - o); c.lineTo(o + w * 0.025, h - o); c.closePath();
  });
  for (let i = 1; i < n; i++) p.line((c) => { c.moveTo(o + s * i, h * 0.6); c.lineTo(o + s * i, h * 0.86); });
};

// What stands under a sink: a spray bottle, a roll of paper and a sponge
const supplies: Draw = (p, w, h) => {
  const o = p.t / 2, b = Math.min(w * 0.3, h * 0.62);
  p.shape((c) => {
    c.moveTo(b * 0.4, h * 0.34); c.lineTo(b * 0.72, h * 0.34); c.quadraticCurveTo(b, h * 0.46, b, h * 0.62);
    c.lineTo(b, h - o); c.lineTo(b * 0.12, h - o); c.lineTo(b * 0.12, h * 0.62); c.quadraticCurveTo(b * 0.12, h * 0.46, b * 0.4, h * 0.34); c.closePath();
  });
  p.shape((c) => { c.moveTo(o, o); c.lineTo(b * 0.86, o); c.lineTo(b * 0.86, h * 0.2); c.lineTo(b * 0.72, h * 0.34); c.lineTo(b * 0.4, h * 0.34); c.lineTo(b * 0.4, h * 0.2); c.lineTo(o, h * 0.15); c.closePath(); });
  p.line((c) => { c.moveTo(b * 0.3, h * 0.2); c.quadraticCurveTo(b * 0.12, h * 0.26, b * 0.2, h * 0.38); });
  p.solid(rr(b * 0.3, h * 0.62, b * 0.54, h * 0.2, 2));
  const x = b + w * 0.06, r = Math.min(w * 0.3, h * 0.78), e = h * 0.11;
  p.shape((c) => { c.moveTo(x, e); c.lineTo(x, h - e); c.quadraticCurveTo(x + r / 2, h + e * 0.7, x + r, h - e); c.lineTo(x + r, e); c.closePath(); });
  p.white(oval(x + r / 2, e + o, r / 2, e)); p.solid(oval(x + r / 2, e + o, r * 0.16, e * 0.42));
  p.line((c) => { c.setLineDash([p.t * 1.4, p.t * 1.6]); c.moveTo(x + r * 0.68, e * 2.2); c.lineTo(x + r * 0.68, h * 0.92); }); p.plain();
  const y = x + r + w * 0.06, sw = w - y - o;
  p.shape(rr(y, h * 0.52, sw, h * 0.48 - o, h * 0.09));
  p.solid(rr(y, h * 0.52, sw, h * 0.13, [h * 0.09, h * 0.09, 0, 0]));
  for (const [u, v] of [[0.2, 0.78], [0.42, 0.88], [0.62, 0.76], [0.82, 0.87]]) p.solid(dot(y + sw * u, h * v, h * 0.028));
};

// It was a long ride
const taxi: Draw = (p, w, h) => {
  const o = p.t / 2, r = h * 0.21, base = h - r * 0.8;
  p.shape((c) => {
    c.moveTo(o, base); c.lineTo(o, h * 0.46); c.lineTo(w * 0.09, h * 0.42);
    c.lineTo(w * 0.17, h * 0.12); c.lineTo(w * 0.72, h * 0.12); c.lineTo(w * 0.82, h * 0.42);
    c.lineTo(w * 0.97, h * 0.5); c.lineTo(w - o, base); c.closePath();
  });
  p.solid(rr(w * 0.4, 0, w * 0.1, h * 0.13, 1));
  const n = 3, a = w * 0.19, s = (w * 0.71 - a) / n;
  for (let i = 0; i < n; i++) p.white(rr(a + s * i, h * 0.2, s * 0.86, h * 0.22, 1));
  for (let i = 0; i < 11; i++) p.solid((c) => c.rect(w * (0.14 + i * 0.066), h * (i % 2 ? 0.54 : 0.62), w * 0.036, h * 0.08));
  for (const x of [w * 0.16, w * 0.84]) { p.solid(dot(x, h - r, r)); p.white(dot(x, h - r, r * 0.36)); }
};

// A full bath
const water: Draw = (p, w, h) => {
  const o = p.t / 2, rim = h * 0.34;
  p.shape(rr(w * 0.86, o, w * 0.045, rim, 1)); p.shape(rr(w * 0.76, o, w * 0.145, h * 0.11, h * 0.05));
  p.white((c) => {
    c.moveTo(w * 0.08, rim); for (let i = 0; i < 4; i++) c.arc(w * (0.15 + i * 0.12), rim, w * 0.065, Math.PI, 0); c.closePath();
  });
  for (const x of [0.2, 0.74]) p.solid(rr(w * x, h * 0.86, w * 0.06, h * 0.14, 1));
  p.shape((c) => {
    c.moveTo(w * 0.05, rim); c.lineTo(w * 0.95, rim);
    c.bezierCurveTo(w * 0.94, h * 0.8, w * 0.86, h * 0.92, w * 0.76, h * 0.92); c.lineTo(w * 0.24, h * 0.92);
    c.bezierCurveTo(w * 0.14, h * 0.92, w * 0.06, h * 0.8, w * 0.05, rim); c.closePath();
  });
  p.shape(rr(o, rim, w - 2 * o, h * 0.15, h * 0.07));
};

const cheese: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape((c) => {
    c.moveTo(o, h * 0.44); c.lineTo(w * 0.72, o); c.quadraticCurveTo(w * 0.96, o, w - o, h * 0.44);
    c.lineTo(w - o, h - o); c.lineTo(o, h - o); c.closePath();
  });
  p.line((c) => { c.moveTo(o, h * 0.44); c.lineTo(w - o, h * 0.44); });
  for (const [x, y, r] of [[0.16, 0.7, 0.1], [0.42, 0.62, 0.075], [0.6, 0.8, 0.12], [0.84, 0.64, 0.09]]) p.white(dot(w * x, h * y, h * r));
};

const lunch: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape(rr(o, h * 0.62, w - 2 * o, h * 0.38 - o, [1, 1, h * 0.3, h * 0.3]));
  p.shape(rr(o, o, w - 2 * o, h * 0.42, [h * 0.4, h * 0.4, 1, 1]));
  p.line((c) => { for (let i = 0; i <= 16; i++) c.lineTo(w * (0.02 + i * 0.06), h * (i % 2 ? 0.62 : 0.5)); });
};

const shirt: Draw = (p, w, h) => {
  const o = p.t / 2, n = 3, s = (h - 2 * o) / n;
  for (let i = 0; i < n; i++) {
    p.shape(rr(o + (i % 2) * w * 0.03, o + s * i, w * 0.95 - 2 * o, s, s * 0.3));
    p.line((c) => { c.moveTo(w * 0.2, o + s * (i + 0.5)); c.lineTo(w * 0.93, o + s * (i + 0.5)); });
  }
};

const tickets: Draw = (p, w, h) => {
  const o = p.t / 2, n = h * 0.14;
  p.shape((c) => {
    c.moveTo(o, o); c.lineTo(w - o, o); c.lineTo(w - o, h / 2 - n); c.arc(w - o, h / 2, n, -Math.PI / 2, Math.PI / 2, true);
    c.lineTo(w - o, h - o); c.lineTo(o, h - o); c.lineTo(o, h / 2 + n); c.arc(o, h / 2, n, Math.PI / 2, -Math.PI / 2, true); c.closePath();
  });
  p.line((c) => { for (let y = h * 0.1; y < h * 0.9; y += h * 0.16) { c.moveTo(w * 0.72, y); c.lineTo(w * 0.72, y + h * 0.07); } });
  p.solid((c) => { for (let i = 0; i < 10; i++) { const r = h * (i % 2 ? 0.12 : 0.28), a = -Math.PI / 2 + (i * Math.PI) / 5; c.lineTo(w * 0.36 + r * Math.cos(a), h / 2 + r * Math.sin(a)); } });
};

const tube: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape((c) => { c.moveTo(o, o); c.lineTo(w * 0.84, h * 0.18); c.lineTo(w * 0.84, h * 0.82); c.lineTo(o, h - o); c.closePath(); });
  p.shape(rr(w * 0.84, h * 0.12, w * 0.15, h * 0.76, 2));
  p.line((c) => { c.moveTo(w * 0.07, h * 0.06); c.lineTo(w * 0.07, h * 0.94); });
  p.solid(rr(w * 0.25, h * 0.4, w * 0.4, h * 0.2, 2));
};

// The roof is the price too, and a higher rent is a house with more floors
const house: Draw = (p, w, h) => {
  const o = p.t / 2, eaves = Math.min(h * 0.42, w * 0.42), floors = Math.max(1, Math.round((h - eaves) / (w * 0.36))), floor = (h - eaves) / floors;
  p.shape(rr(w * 0.74, eaves * 0.1, w * 0.08, eaves * 0.8, 0));
  p.shape((c) => { c.moveTo(o, eaves); c.lineTo(w * 0.2, o); c.lineTo(w * 0.8, o); c.lineTo(w - o, eaves); c.closePath(); });
  p.shape(rr(w * 0.07, eaves, w * 0.86, h - eaves - o, 0));
  p.solid(rr(w * 0.44, h - floor * 0.72, w * 0.12, floor * 0.72, [2, 2, 0, 0]));
  for (let f = 0; f < floors; f++) for (const x of f < floors - 1 ? [0.14, 0.3, 0.45, 0.6, 0.76] : [0.14, 0.28, 0.62, 0.76]) {
    p.white(rr(w * x, eaves + floor * (f + 0.22), w * 0.1, floor * 0.42, 0));
  }
  p.line((c) => { c.moveTo(w * 0.12, eaves * 0.48); c.lineTo(w * 0.88, eaves * 0.48); });
};

const weight: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape(rr(w * 0.2, h * 0.4, w * 0.6, h * 0.2, 1));
  for (const x of [0, 0.83]) p.shape(rr(o + w * x, h * 0.2, w * 0.17 - 2 * o, h * 0.6, h * 0.08));
  for (const x of [0.12, 0.72]) p.shape(rr(w * x, o, w * 0.16, h - 2 * o, h * 0.1));
};

const letter: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape(rr(o, o, w - 2 * o, h - 2 * o, Math.min(4, h * 0.1)));
  p.line((c) => { c.moveTo(w * 0.02, h * 0.08); c.lineTo(w / 2, h * 0.62); c.lineTo(w * 0.98, h * 0.08); });
};

const parcel: Draw = (p, w, h) => {
  const o = p.t / 2;
  p.shape(rr(o, o, w - 2 * o, h - 2 * o, 2));
  p.white(rr(w * 0.42, o, w * 0.16, h - 2 * o, 0));
  p.line((c) => { c.moveTo(w * 0.72, h * 0.72); c.lineTo(w * 0.9, h * 0.72); });
};

/** Name on the page, drawing, share of the pile's width, and how long it may get for its height */
export type Look = { name: string; draw: Draw; wide: number; aspect: number };
const looks: Record<string, Look> = {
  'Phone bill': { name: 'Phone', draw: phone, wide: 0.9, aspect: 5.2 },
  'Monthly transit pass': { name: 'Transit pass', draw: bus, wide: 1, aspect: 2.7 },
  'Streaming subscription': { name: 'Streaming', draw: film, wide: 0.78, aspect: 11 },
  'Restaurant dinner': { name: 'Dinner', draw: dinner, wide: 0.86, aspect: 4.4 },
  'Internet bill': { name: 'Internet', draw: router, wide: 0.94, aspect: 3.6 },
  'Video game': { name: 'Game', draw: pad, wide: 0.66, aspect: 3.9 },
  'Electric bill': { name: 'Electric', draw: bulb, wide: 0.9, aspect: 2.1 },
  'Coffee shop': { name: 'Coffee', draw: coffee, wide: 1, aspect: 99 },
  'Home supplies': { name: 'Supplies', draw: supplies, wide: 0.72, aspect: 2.5 },
  'Ride share': { name: 'Ride', draw: taxi, wide: 0.72, aspect: 5.6 },
  'Water bill': { name: 'Water', draw: water, wide: 0.8, aspect: 3.5 },
  'Lunch takeout': { name: 'Lunch', draw: lunch, wide: 0.6, aspect: 6.5 },
  Clothes: { name: 'Clothes', draw: shirt, wide: 0.9, aspect: 3 },
  Gift: { name: 'Gift', draw: parcel, wide: 0.72, aspect: 1.9 },
  Books: { name: 'Books', draw: shirt, wide: 0.8, aspect: 4 },
  'Movie tickets': { name: 'Movies', draw: tickets, wide: 0.86, aspect: 3 },
  'Concert tickets': { name: 'Concert', draw: tickets, wide: 0.86, aspect: 3 },
  'Personal care': { name: 'Toiletries', draw: tube, wide: 0.8, aspect: 7 },
};
const groceries: Look[] = [
  { name: 'Groceries', draw: loaf, wide: 0.86, aspect: 3.4 },
  { name: 'Groceries', draw: melon, wide: 0.96, aspect: 2.7 },
  { name: 'Groceries', draw: eggs, wide: 0.6, aspect: 4.2 },
  { name: 'Groceries', draw: cheese, wide: 0.86, aspect: 2.5 },
];

// A bill someone wrote themselves gets the drawing its words suggest, or else that of its category
const words: [RegExp, ExpenseCategory, Omit<Look, 'name'>][] = [
  [/\b(rent|mortgage|house|apartment|condo)/i, 'bills', { draw: house, wide: 1, aspect: 2.6 }],
  [/\b(gym|fitness|sport|yoga)/i, 'other', { draw: weight, wide: 0.86, aspect: 3 }],
  [/\b(coffee|tea|caf[eé])/i, 'food', looks['Coffee shop']],
  [/\b(grocer|supermarket)/i, 'food', groceries[0]],
  [/\b(phone|mobile|cell)/i, 'bills', looks['Phone bill']],
  [/\b(internet|wi-?fi|broadband)/i, 'bills', looks['Internet bill']],
  [/\b(electric|power|hydro|light)/i, 'bills', looks['Electric bill']],
  [/\b(water)/i, 'bills', looks['Water bill']],
  [/\b(netflix|spotify|stream|tv|disney)/i, 'entertainment', looks['Streaming subscription']],
  [/\b(bus|transit|train|metro|subway)/i, 'transport', looks['Monthly transit pass']],
  [/\b(taxi|uber|lyft|ride|car|gas|fuel|parking)/i, 'transport', looks['Ride share']],
  [/\b(game|steam|xbox|playstation)/i, 'entertainment', looks['Video game']],
  [/\b(concert|ticket|movie|cinema|show)/i, 'entertainment', looks['Concert tickets']],
  [/\b(cloth|shirt|shoe|jeans)/i, 'other', looks.Clothes],
  [/\b(dinner|restaurant)/i, 'food', looks['Restaurant dinner']],
  [/\b(lunch|sandwich|burger|pizza)/i, 'food', looks['Lunch takeout']],
  [/\b(care|dentist|doctor|pharmacy|hair)/i, 'other', looks['Personal care']],
];
const kinds: Record<ExpenseCategory, Omit<Look, 'name'>> = {
  food: groceries[0],
  transport: looks['Ride share'],
  entertainment: looks['Concert tickets'],
  bills: { draw: letter, wide: 0.8, aspect: 2.2 },
  other: { draw: parcel, wide: 0.72, aspect: 1.9 },
};
const own = new Map<string, Look>();

/** The same object for the same bill, so its picture can be kept */
export const lookOf = (what: string, category: ExpenseCategory, nth: number): Look => {
  if (what === 'Grocery shopping') return groceries[nth % groceries.length];
  if (Object.prototype.hasOwnProperty.call(looks, what)) return looks[what];
  const key = `${category} ${what}`;
  if (!own.has(key)) own.set(key, { name: what, ...pick(words.find(([word]) => word.test(what))?.[2] ?? kinds[category]) });
  return own.get(key)!;
};
const pick = ({ draw, wide, aspect }: Omit<Look, 'name'>) => ({ draw, wide, aspect });
/** Several small bills in one bag */
const bag: Draw = (p, w, h) => {
  const o = p.t / 2, n = Math.max(3, Math.round(w / (h * 0.5)));
  for (let i = 0; i < n; i++) { const x = w * (0.08 + (0.84 * i) / n), s = (w * 0.84) / n; p.white(rr(x + s * 0.1, o + (i % 2) * h * 0.12, s * 0.8, h * 0.6, 1)); }
  p.shape((c) => { c.moveTo(o, h * 0.42); c.lineTo(w - o, h * 0.42); c.lineTo(w * 0.94, h - o); c.lineTo(w * 0.06, h - o); c.closePath(); });
  p.line((c) => { c.moveTo(w * 0.1, h * 0.66); c.lineTo(w * 0.9, h * 0.66); });
};
export const BAG: Look = { name: '', draw: bag, wide: 0.84, aspect: 5 };
/** All that can be seen of a bill a few pixels high */
export const flat: Draw = (p, w, h) => p.shape(rr(p.t / 2, p.t / 2, w - p.t, Math.max(1, h - p.t), 2));
/** What kind of bill its name suggests */
export const kindOf = (what: string): ExpenseCategory => words.find(([word]) => word.test(what))?.[1] ?? 'other';
/** The cup stands above its own price */
export const above = (look: Look) => (look.draw === coffee ? 48 : 0);
