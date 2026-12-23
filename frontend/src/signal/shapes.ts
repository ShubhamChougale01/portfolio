/**
 * Every form the swarm can take. Each returns `count` particles packed as
 * x, y, z, accent — where accent (0..1) mixes the ink colour into the chapter's
 * highlight. World units: the camera sees roughly 8.3 units of height.
 */

export type Vec3 = [number, number, number];
type Shape = (count: number) => Float32Array;

const TAU = Math.PI * 2;
const rand = (min = 0, max = 1) => min + Math.random() * (max - min);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

export function build(count: number, point: (i: number) => [number, number, number, number]) {
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) out.set(point(i), i * 4);
  return out;
}

export function onSphere(radius: number, center: Vec3 = [0, 0, 0]): Vec3 {
  const z = rand(-1, 1);
  const a = rand(0, TAU);
  const r = Math.sqrt(1 - z * z) * radius;
  return [center[0] + r * Math.cos(a), center[1] + r * Math.sin(a), center[2] + z * radius];
}

export function onLine(a: Vec3, b: Vec3, jitter: number): Vec3 {
  const t = Math.random();
  return [0, 1, 2].map((k) => lerp(a[k], b[k], t) + rand(-jitter, jitter)) as Vec3;
}

/** Evenly spread directions, so satellites never bunch up. */
export function fibonacci(n: number, radius: number): Vec3[] {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    return [Math.cos(a) * r * radius, y * radius, Math.sin(a) * r * radius];
  });
}

/** Side-on: two folded hemispheres, a cerebellum and a stem. */
const brain: Shape = (count) =>
  build(count, () => {
    const roll = Math.random();
    if (roll < 0.1) {
      const [x, y, z] = onSphere(1);
      const groove = 1 + 0.06 * Math.sin(y * 26);
      return [1.35 + x * 0.72 * groove, -1.25 + y * 0.48 * groove, z * 0.85 * groove, 0];
    }
    if (roll < 0.15) {
      const t = Math.random();
      const a = rand(0, TAU);
      const r = 0.3 - t * 0.1;
      return [0.55 + t * 0.35 + Math.cos(a) * r, -1.2 - t * 1.15, Math.sin(a) * r, 0];
    }
    // Keep only points on the ridges, so the gaps between them read as folds.
    for (;;) {
      const [x, y, z] = onSphere(1);
      const fold =
        Math.sin(x * 9 + 2.6 * Math.sin(y * 5 + z * 2)) * Math.cos(y * 8 + 2.4 * Math.sin(z * 5 - x * 3));
      const ridge = Math.abs(fold);
      if (ridge < 0.2 && Math.random() < 0.93) continue;
      const r = 1 + 0.075 * Math.min(ridge, 0.7);
      const flat = y < 0 ? 0.78 : 1;
      const half = Math.sign(z) * 0.09;
      return [x * 2.35 * r, y * 1.7 * r * flat + 0.2, z * 1.6 * r + half, Math.random() < 0.05 ? 1 : 0];
    }
  });

/** Where the network's outer nodes sit. */
export const NETWORK_NODES = fibonacci(10, 2.7);

const network: Shape = (count) => {
  const satellites = NETWORK_NODES;
  return build(count, () => {
    const roll = Math.random();
    if (roll < 0.28) return [...onSphere(0.8 * Math.cbrt(rand(0.6, 1))), 0];
    const satellite = pick(satellites);
    if (roll < 0.66) return [...onSphere(0.34, satellite), 1];
    return [...onLine([0, 0, 0], satellite, 0.018), 0];
  });
};

/** Flat strings; the shader makes them ring. */
const wave: Shape = (count) =>
  build(count, () => {
    const line = Math.floor(Math.random() * 22);
    return [rand(-6.5, 6.5), (line - 10.5) * 0.035, (line - 10.5) * 0.12, line === 10 ? 1 : 0];
  });

const eye: Shape = (count) =>
  build(count, () => {
    const roll = Math.random();
    if (roll < 0.3) {
      const x = rand(-3.1, 3.1);
      const lid = 1 - (x / 3.1) ** 2;
      const side = Math.random() < 0.55 ? 1 : -1;
      const fold = side > 0 && Math.random() < 0.3 ? 0.36 : 0;
      return [x, side * 1.55 * lid + fold + rand(-0.035, 0.035), 0.3 * lid, 0];
    }
    if (roll < 0.76) {
      // Radial streaks make the iris read as an iris, not a disc.
      const a = (Math.floor(rand(0, 84)) / 84) * TAU + rand(-0.012, 0.012);
      const r = rand(0.56, 1.28);
      return [Math.cos(a) * r, Math.sin(a) * r, 0.62 - r * 0.2, 1];
    }
    if (roll < 0.94) {
      const a = rand(0, TAU);
      const r = 0.5 * Math.sqrt(Math.random());
      return [Math.cos(a) * r, Math.sin(a) * r, 0.7, 0];
    }
    const x = rand(-2.8, 2.8);
    const lid = 1.45 * (1 - (x / 3.1) ** 2);
    return [x, rand(-lid, lid), 0.2, 0];
  });

const graph: Shape = (count) => {
  const nodes: Vec3[] = fibonacci(34, 1).map((p) => {
    const r = rand(1.1, 3);
    return [p[0] * r, p[1] * r, p[2] * r];
  });
  const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const edges = nodes.flatMap((node, i) =>
    nodes
      .map((other, j) => ({ j, d: distance(node, other) }))
      .filter(({ j }) => j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(({ j }) => [i, j] as const)
  );
  return build(count, () => {
    if (Math.random() < 0.45) {
      const i = Math.floor(Math.random() * nodes.length);
      return [...onSphere(i % 5 === 0 ? 0.24 : 0.12, nodes[i]), i % 5 === 0 ? 1 : 0];
    }
    const [a, b] = pick(edges);
    return [...onLine(nodes[a], nodes[b], 0.012), 0];
  });
};

const galaxy: Shape = (count) =>
  build(count, () => {
    const r = 0.25 + 5.6 * Math.random() ** 1.6;
    const arm = Math.floor(Math.random() * 4) * (TAU / 4);
    const a = arm + r * 0.95 + (rand(-1, 1) * rand(0, 1)) / (0.6 + r * 0.25);
    const lift = rand(-1, 1) * 0.35 * Math.exp(-r * 0.5);
    const y = Math.sin(a) * r;
    return [Math.cos(a) * r, y * 0.5 + lift, y * 0.85, Math.random() < 0.12 ? 1 : 0];
  });

const helix: Shape = (count) =>
  build(count, () => {
    const roll = Math.random();
    if (roll < 0.72) {
      const y = rand(-4.4, 4.4);
      const strand = Math.random() < 0.5 ? 0 : Math.PI;
      const a = y * 1.25 + strand;
      const [jx, jy, jz] = onSphere(0.11);
      return [Math.cos(a) * 1.4 + jx, y + jy, Math.sin(a) * 1.4 + jz, strand ? 1 : 0];
    }
    const y = Math.round(rand(-4.4, 4.4) / 0.34) * 0.34;
    const a = y * 1.25;
    const t = rand(-1, 1) * 1.35;
    return [Math.cos(a) * t, y, Math.sin(a) * t, 0];
  });

/** Particles filling rendered lettering. */
const greeting: Shape = (count) => {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 420;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const points: Array<[number, number]> = [];
  if (ctx) {
    ctx.font = "900 380px Anybody, Inter, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('hi.', 300, 215, 560);
    const { data } = ctx.getImageData(0, 0, 600, 420);
    for (let y = 0; y < 420; y += 2)
      for (let x = 0; x < 600; x += 2)
        if (data[(y * 600 + x) * 4 + 3] > 128) points.push([x, y]);
  }
  if (points.length === 0) return brain(count);
  return build(count, () => {
    const [x, y] = pick(points);
    return [(x - 300) / 95, (210 - y) / 95, rand(-0.3, 0.3), Math.random() < 0.18 ? 1 : 0];
  });
};

export const SHAPES = { brain, network, wave, eye, graph, galaxy, helix, greeting };
export type ShapeName = keyof typeof SHAPES;
