export interface Box { x: number; y: number; w: number; h: number }
export interface Wall {
  boxes: Box[];
  width: number;
  height: number;
  /** Height of every paper, when there are too many in two columns to size them by amount */
  row?: number;
}

/** The smallest paper that still holds a name and an amount */
const MIN_W = 104;
const MIN_H = 48;
/** Below this width the papers stand in two columns of equal width */
const NARROW = 700;
/** Pixels a dollar may take, so that a month with one coffee is not a wall-sized coffee */
const MOST_PER_CENT = 14;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

// About as wide as tall, never a sliver
const cost = (w: number, h: number) =>
  Math.log(w / h / 1.2) ** 2 +
  (w < MIN_W + 10 ? ((MIN_W + 10 - w) / 14) ** 2 : 0) +
  (h < 56 ? ((56 - h) / 14) ** 2 : 0);

/** Shares out a length in proportion, but nobody gets less than the least */
const shareOut = (length: number, sizes: number[], least: number): number[] => {
  const pinned = new Set<number>();
  for (;;) {
    const free = length - pinned.size * least;
    const rest = sum(sizes.filter((_, i) => !pinned.has(i)));
    const short = sizes.findIndex((size, i) => !pinned.has(i) && (free * size) / rest < least);
    if (short < 0) return sizes.map((size, i) => (pinned.has(i) ? least : (free * size) / rest));
    pinned.add(short);
    if (pinned.size === sizes.length) return sizes.map(() => length / sizes.length);
  }
};

/** Each box takes an area in proportion to its amount, unless that is too small to read */
const mosaic = (amounts: number[], width: number, height: number): Box[] => {
  const least = (MIN_W * MIN_H * sum(amounts)) / (width * height);
  const sizes = amounts.map((amount) => Math.max(amount, least));
  const total = sum(sizes);
  const rows = Math.max(1, Math.floor(height / MIN_H));
  const mostColumns = Math.max(1, Math.floor(width / MIN_W));

  // best[n] is the lowest cost of placing the first n boxes, from[n] where their last column starts
  const best = [0];
  const from = [0];
  for (let end = 1; end <= sizes.length; end++) {
    best[end] = Infinity;
    let column = 0;
    for (let start = end - 1; start >= Math.max(0, end - rows); start--) {
      column += sizes[start];
      let here = best[start];
      for (let i = start; i < end; i++) here += cost((width * column) / total, (height * sizes[i]) / column);
      if (here < best[end]) {
        best[end] = here;
        from[end] = start;
      }
    }
  }

  let columns: number[][] = [];
  for (let end = sizes.length; end > 0; end = from[end]) columns.unshift(sizes.slice(from[end], end));
  if (columns.length > mostColumns) {
    // Too many to choose freely: as many in each column as in the next
    const each = sizes.length / mostColumns;
    columns = Array.from({ length: mostColumns }, (_, c) => sizes.slice(Math.round(c * each), Math.round((c + 1) * each)));
  }
  const widths = shareOut(width, columns.map(sum), Math.min(MIN_W, width / columns.length));

  let x = 0;
  return columns.flatMap((column, c) => {
    let y = 0;
    const boxes = shareOut(height, column, Math.min(MIN_H, height / column.length)).map((h) => {
      const box = { x, y, w: widths[c], h };
      y += h;
      return box;
    });
    x += widths[c];
    return boxes;
  });
};

/** Two columns, split where they come out most alike, every height in proportion above the smallest */
const twoColumns = (amounts: number[], width: number, height: number, band: number): Pick<Wall, 'boxes' | 'row'> => {
  const place = (perCent: number) => {
    const heights = amounts.map((amount) => Math.max(MIN_H, amount * perCent));
    const total = sum(heights);
    let split = 0;
    let first = 0;
    for (let i = 0, run = 0; i < heights.length; i++) {
      run += heights[i];
      if (Math.max(run, total - run) <= Math.max(first, total - first)) {
        first = run;
        split = i + 1;
      }
    }
    return { heights, split, tallest: Math.max(first, total - first) };
  };

  // The largest scale that fits the room, or none if the smallest papers already fill it
  let low = 0;
  let high = 0.03;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (place(middle).tallest <= height) low = middle;
    else high = middle;
  }
  const { heights, split, tallest } = place(low);
  // More than fits: whole rows fill what shows of the wall, above the band that counts the rest
  const row = tallest > height ? Math.max(MIN_H, (height - band) / Math.max(1, Math.floor((height - band) / MIN_H))) : undefined;
  let y = 0;
  const boxes = (row ? heights.map(() => row) : heights).map((h, i) => {
    if (i === split) y = 0;
    const box = { x: i < split ? 0 : width / 2, y, w: width / 2, h };
    y += h;
    return box;
  });
  return { boxes, row };
};

/**
 * Lays papers out by date, down one column and then the next, a bigger amount on a bigger paper.
 * The wall grows past the given height when there are too many to read otherwise. In two columns whole
 * rows then fill that height, less a band kept free at its foot.
 */
export const packInOrder = (amounts: number[], width: number, height: number, band = 0): Wall => {
  if (!amounts.length || !width) return { boxes: [], width: 0, height };
  if (width < NARROW) {
    const { boxes, row } = twoColumns(amounts, width, height, band);
    return { boxes, row, width, height: Math.max(...boxes.map(({ y, h }) => y + h)) };
  }
  // Only as tall as the count needs at the smallest size, and wide enough for that many columns
  const tall = Math.max(height, Math.ceil(amounts.length / Math.floor(width / MIN_W)) * MIN_H);
  const columns = Math.ceil(amounts.length / Math.floor(tall / MIN_H));
  const used = Math.min(width, Math.max(240, (sum(amounts) * MOST_PER_CENT) / tall, columns * MIN_W * 1.4));
  return { boxes: mosaic(amounts, used, tall), width: used, height: tall };
};
