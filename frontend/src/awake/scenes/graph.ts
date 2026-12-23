import { build, fibonacci, onLine, onSphere, type Vec3 } from '@/signal/shapes';
import { seeded } from './random';

/**
 * Signal's graph, but the same one every time, so routes through it can be
 * chosen in advance.
 */
const random = seeded(7);
export const NODES: Vec3[] = fibonacci(34, 1).map(([x, y, z]) => {
  const r = random(1.3, 3);
  return [x * r, y * r, z * r];
});

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const EDGES = NODES.flatMap((node, i) =>
  NODES.map((other, j) => ({ j, d: distance(node, other) }))
    .filter(({ j }) => j !== i)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map(({ j }) => [i, j] as const)
);

const neighbours = (i: number) => EDGES.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []));
/** Three joined nodes starting from `i`, spread as widely as the graph allows. */
export function routeFrom(i: number): [number, number, number] {
  const options = neighbours(i).flatMap((j) =>
    neighbours(j)
      .filter((k) => k !== i)
      .map((k): [number, number, number] => [i, j, k])
  );
  const reach = ([a, , c]: [number, number, number]) => distance(NODES[a], NODES[c]);
  return options.reduce((best, option) => (reach(option) > reach(best) ? option : best));
}

export const companyGraph = (count: number) =>
  build(count, () => {
    if (Math.random() < 0.45) {
      const i = Math.floor(Math.random() * NODES.length);
      const large = i % 5 === 0;
      return [...onSphere(large ? 0.24 : 0.12, NODES[i]), large ? 1 : 0];
    }
    const [a, b] = EDGES[Math.floor(Math.random() * EDGES.length)];
    return [...onLine(NODES[a], NODES[b], 0.012), 0];
  });
