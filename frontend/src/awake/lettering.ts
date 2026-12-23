/** Lettering turned into points for the swarm to stand on. */

type Points = Array<[number, number]>;

/** The width has to be in the shorthand: setting it separately is undone by the next font. */
const font = (size: number) => `condensed 900 ${size}px Anybody, "Arial Black", sans-serif`;

function shuffle(points: Points) {
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [points[i], points[j]] = [points[j], points[i]];
  }
  return points;
}

/** Every inked pixel, in random order. */
function inked(ctx: CanvasRenderingContext2D): Points {
  const { width, height } = ctx.canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  const points: Points = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 128) points.push([x, y]);
    }
  }
  return shuffle(points);
}

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(Math.ceil(width), 1);
  canvas.height = Math.max(Math.ceil(height), 1);
  return canvas.getContext('2d', { willReadFrequently: true });
}

/**
 * A swarm shape spelling `rows`, centred, fitted inside `width` by `height`
 * world units. Packed like every other shape: x, y, z, accent.
 */
export function spell(rows: string[], count: number, width: number, height: number) {
  const out = new Float32Array(count * 4);
  const size = 150;
  const leading = size * 0.98;
  const ruler = sheet(1, 1);
  if (!ruler) return out;
  ruler.font = font(size);
  const widest = Math.max(...rows.map((row) => ruler.measureText(row).width));

  const ctx = sheet(widest + 20, leading * rows.length + size * 0.3);
  if (!ctx) return out;
  ctx.font = font(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  rows.forEach((row, i) => ctx.fillText(row, ctx.canvas.width / 2, leading * (i + 0.6)));

  const points = inked(ctx);
  if (points.length === 0) return out;
  const unit = Math.min(width / ctx.canvas.width, height / ctx.canvas.height);
  for (let i = 0; i < count; i++) {
    const [x, y] = points[i % points.length];
    out.set(
      [
        (x + Math.random() - ctx.canvas.width / 2) * unit,
        (ctx.canvas.height / 2 - y - Math.random()) * unit,
        (Math.random() - 0.5) * 0.08,
        Math.random() < 0.04 ? 1 : 0,
      ],
      i * 4
    );
  }
  return out;
}

/**
 * Where a heading's ink is, so particles can write it exactly there. One
 * particle in `every` writes. For each: x and y in pixels from the heading's
 * corner, how far along it is (0..1), and 1 if it writes at all.
 */
export function trace(heading: HTMLElement, count: number, every: number) {
  const box = heading.getBoundingClientRect();
  const points = new Float32Array(count * 4);
  const ctx = sheet(box.width + 8, box.height + 24);
  const text = heading.firstChild;
  if (!ctx || !(text instanceof Text)) return points;

  const size = parseFloat(getComputedStyle(heading).fontSize);
  ctx.font = font(size);
  ctx.textBaseline = 'alphabetic';
  const range = document.createRange();
  // Word by word, so it follows the browser's own line breaks and spacing.
  for (const { 0: word, index } of text.data.matchAll(/\S+/g)) {
    range.setStart(text, index);
    range.setEnd(text, index + word.length);
    const at = range.getBoundingClientRect();
    const ink = ctx.measureText(word);
    const tall = ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent;
    ctx.save();
    ctx.translate(at.left - box.left, at.top - box.top + (ink.fontBoundingBoxAscent / tall) * at.height);
    ctx.scale(at.width / ink.width, 1);
    ctx.fillText(word, 0, 0);
    ctx.restore();
  }

  const spots = inked(ctx);
  if (spots.length === 0) return points;
  for (let i = 0, n = 0; i < count; i += every, n++) {
    const [x, y] = spots[n % spots.length];
    points.set([x + Math.random(), y + Math.random(), x / box.width, 1], i * 4);
  }
  return points;
}
