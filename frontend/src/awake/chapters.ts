import type { Mood } from '@/lib/soundtrack';
import type { ShapeName } from '@/signal/shapes';

export interface Chapter {
  id: string;
  shape: ShapeName;
  ground: string;
  /** Text. */
  ink: string;
  /** Buttons, figures and the cursor. */
  accent: string;
  /** Most of the particles. Defaults to `ink`. */
  dust?: string;
  /** The highlighted particles. Defaults to `accent`. */
  spark?: string;
  /** Where the swarm sits on wide screens: -1 left, 0 centre, 1 right. */
  side: -1 | 0 | 1;
  /** Raise the swarm, in world units, when the copy sits beneath it. */
  lift?: number;
  /** The same for small screens, where the default leaves room for a tall block of copy. */
  narrowLift?: number;
  scale?: number;
  /** Extra size on small screens. */
  narrowScale?: number;
  spin?: number;
  opacity?: number;
  /** Used on small screens where the copy has to run over the swarm. */
  narrowOpacity?: number;
  /** On a phone held sideways, where copy takes the left half and nothing is lifted. */
  landscape?: { side?: number; scale?: number; opacity?: number };
  /** 600 to 899px wide: room to stand beside the copy, full height, not behind it. */
  tablet?: { side: number; opacity: number; stretch: number };
  mood: Mood;
}

/**
 * One entry per <section>, in page order. The story sections take the colour
 * Signal used as their background and give it to the particles instead, lightened
 * where it was too dark to read on near-black.
 */
export const CHAPTERS: Chapter[] = [
  { id: 'home', shape: 'brain', ground: '#08080b', ink: '#f4f1e8', accent: '#ff4a1c', side: 0, landscape: { side: 1.05, scale: 1.2 }, lift: 1.1, narrowLift: 1.05, scale: 0.86, narrowScale: 1.4, spin: 0.22, mood: { open: 2000, melody: 0.2, pulse: 0 } },
  { id: 'agents', shape: 'network', ground: '#07070f', ink: '#f4f1e8', accent: '#9093ff', dust: '#6d71ff', spark: '#ffd21f', side: 1, spin: 0.12, mood: { open: 2400, melody: 0.5, pulse: 0.55 } },
  { id: 'voice', shape: 'wave', ground: '#0c0706', ink: '#f4f1e8', accent: '#ff6a40', dust: '#ff5427', spark: '#fff4e6', side: 0, landscape: { side: 1.1, scale: 0.6 }, lift: 2.1, mood: { open: 1700, melody: 0.32, pulse: 0.8 } },
  { id: 'vision', shape: 'eye', ground: '#0a0a08', ink: '#f4f1e8', accent: '#ece8dc', dust: '#ece8dc', spark: '#ff4526', side: -1, mood: { open: 1300, melody: 0.16, pulse: 0 } },
  { id: 'knowledge', shape: 'graph', ground: '#0a0810', ink: '#f4f1e8', accent: '#c8b6ff', dust: '#a084ff', spark: '#ff4f9a', side: 1, narrowLift: 2.45, narrowScale: 0.82, spin: 0.14, mood: { open: 2800, melody: 0.6, pulse: 0.3 } },
  { id: 'work', shape: 'galaxy', ground: '#08080b', ink: '#f4f1e8', accent: '#ff4a1c', side: 0, landscape: { opacity: 0.16 }, spin: 0.05, opacity: 0.32, narrowOpacity: 0.2, mood: { open: 1900, melody: 0.36, pulse: 0.65 } },
  { id: 'path', shape: 'helix', ground: '#ffd21f', ink: '#141002', accent: '#1f22e0', side: 1, spin: 0.35, narrowOpacity: 0.09, tablet: { side: 0.34, opacity: 0.85, stretch: 1.4 }, mood: { open: 3400, melody: 0.62, pulse: 0.9 } },
  { id: 'contact', shape: 'greeting', ground: '#08080b', ink: '#f4f1e8', accent: '#ff4a1c', side: -1, narrowOpacity: 0.11, mood: { open: 1000, melody: 0.24, pulse: 0 } },
];
