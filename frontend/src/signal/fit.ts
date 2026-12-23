import type { BufferAttribute } from 'three';

/** A phone on its side: too short to stack the shape on the copy, so they go side by side. */
export const isLandscapePhone = () => window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches;

/** How far a shape reaches from its middle, ignoring the few strays at its edge. */
export function halfHeight(form: BufferAttribute) {
  const heights = Array.from({ length: form.count }, (_, i) => Math.abs(form.getY(i))).sort((a, b) => a - b);
  return heights[Math.floor(heights.length * 0.98)];
}

/** Below this many pixels a shape is too small to be worth fitting in. */
const WORTH_FITTING = 110;
const MARGIN = 10;

/**
 * The free space above a pinned story's copy, in world units from the middle of
 * the screen. Null when there is no such story or hardly any space.
 */
export function gapAbove(id: string, barHeight: number, unitsPerPixel: number) {
  const copy = document.querySelector<HTMLElement>(`#${id} .sig-story-copy`);
  if (!copy?.parentElement) return null;
  const middle = window.innerHeight / 2;
  const below = parseFloat(getComputedStyle(copy.parentElement).paddingBottom);
  // The pin's height, not the window's: phones grow the window as their toolbars hide.
  const copyTop = copy.parentElement.offsetHeight - below - copy.offsetHeight - MARGIN;
  if (copyTop - barHeight < WORTH_FITTING) return null;
  return { ceiling: (middle - barHeight) * unitsPerPixel, floor: (middle - copyTop) * unitsPerPixel };
}

/** Shrinks and shifts a shape, only as far as needed, to stand inside the gap. */
export function fitInto(gap: { ceiling: number; floor: number }, half: number, y: number, scale: number) {
  const size = Math.min(scale, (gap.ceiling - gap.floor) / (2 * half));
  return { scale: size, y: Math.min(Math.max(y, gap.floor + half * size), gap.ceiling - half * size) };
}
