import { STORIES } from '@/site/content';
import { CHAPTERS } from './chapters';

/**
 * Turns the scroll position into a place in the story.
 *
 * Neighbouring stories overlap, so both are pinned while the camera flies from
 * one shape to the next: the old words fade where they stand, and the new ones
 * appear in the same place. The distances match awake.css.
 */

const clamp = (n: number) => Math.min(Math.max(n, 0), 1);
/** 0 at `from`, 1 at `to`, eased at both ends. `to` may be the smaller. */
const ramp = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export interface Journey {
  /** Fractional chapter: 2.5 is halfway between the third and fourth. */
  progress: number;
  /** How visible each story's words are, 0..1, in order. */
  shown: number[];
}

export function readJourney(still: boolean): Journey {
  const height = window.innerHeight;
  /** Tops in screens: 1 is just below the screen, 0 is where a story pins. */
  const top = (id: string) =>
    (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) / height;
  const overlaps = (id: string) => !still && STORIES.findIndex((story) => story.id === id) > 0;

  const progress = CHAPTERS.slice(1).reduce((sum, { id }) => {
    const y = top(id);
    return sum + clamp(overlaps(id) ? 0.25 - y : (0.9 - y) / 0.7);
  }, 0);
  const shown = STORIES.map(({ id }, i) => {
    const next = STORIES[i + 1];
    const arrived = overlaps(id) ? ramp(-0.4, -0.7, top(id)) : 1;
    const leaving = next && overlaps(next.id) ? ramp(0.12, -0.2, top(next.id)) : 0;
    return arrived * (1 - leaving);
  });
  return { progress, shown };
}
