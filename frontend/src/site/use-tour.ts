import { useCallback, useEffect, useState } from 'react';
import { STORIES } from './content';

interface Leg {
  /** Read when the leg starts, so a resize mid-tour can't throw it off. */
  target: () => number;
  travel: number;
  /** Seconds to rest on arrival. */
  hold: number;
}

const box = (id: string) => {
  const rect = document.getElementById(id)?.getBoundingClientRect();
  return { top: (rect?.top ?? 0) + window.scrollY, height: rect?.height ?? 0 };
};
const intoView = (id: string, share: number) => () => box(id).top + window.innerHeight * share;
const toBottomOf = (id: string) => () => {
  const { top, height } = box(id);
  return top + height - window.innerHeight;
};

const legs = (dwell: number): Leg[] => [
  ...STORIES.map(({ id }) => ({ target: intoView(id, dwell), travel: 2, hold: 4 })),
  { target: intoView('work', 0.08), travel: 2, hold: 1.2 },
  { target: toBottomOf('work'), travel: 8, hold: 0.6 },
  { target: intoView('path', 0.08), travel: 2, hold: 2 },
  { target: toBottomOf('path'), travel: 4, hold: 1.5 },
  { target: toBottomOf('contact'), travel: 2.5, hold: 0 },
];

const TAKE_OVER = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Plays the page from top to bottom until it ends or the visitor steps in.
 * `dwell` is how far into each story to stop, in screens.
 */
export function useTour(dwell: number) {
  const [touring, setTouring] = useState(false);
  const start = useCallback(() => setTouring(true), []);

  useEffect(() => {
    if (!touring) return;
    const LEGS = legs(dwell);
    const stop = () => setTouring(false);
    const takeOver = (event: Event) => {
      // Changing the sound shouldn't cost them the tour.
      if (!(event.target as Element | null)?.closest?.('[data-sound]')) stop();
    };
    let frame = 0;
    let last = performance.now();
    let index = 0;
    let elapsed = 0;
    let from = window.scrollY;
    let to = LEGS[0].target();

    const step = (now: number) => {
      // Clamped so a backgrounded tab resumes where it paused.
      elapsed += Math.min((now - last) / 1000, 0.05);
      last = now;
      const leg = LEGS[index];
      const t = Math.min(elapsed / leg.travel, 1);
      const eased = 0.5 - Math.cos(t * Math.PI) / 2;
      if (elapsed <= leg.travel + 0.1) {
        window.scrollTo({ top: from + (to - from) * eased, behavior: 'instant' });
      }
      if (elapsed >= leg.travel + leg.hold) {
        index += 1;
        if (index === LEGS.length) {
          stop();
          return;
        }
        elapsed = 0;
        from = window.scrollY;
        // Never backwards, even where a section is shorter than the screen.
        to = Math.max(LEGS[index].target(), from);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    TAKE_OVER.forEach((type) => window.addEventListener(type, takeOver, { passive: true }));
    return () => {
      cancelAnimationFrame(frame);
      TAKE_OVER.forEach((type) => window.removeEventListener(type, takeOver));
    };
  }, [touring, dwell]);

  return { touring, start };
}
