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
