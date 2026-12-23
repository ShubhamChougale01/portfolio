import { Vector3 } from 'three';
import { NETWORK_NODES } from '@/signal/shapes';
import type { PathUniforms } from './path';
import { approach, moveTo, onScreen, setLive, type SceneInput, type Stage } from './stage';

/** Seconds for a pulse to reach the centre, and between pulses. */
const TRAVEL = 0.75;
const EVERY = 1.7;
const nodes = NETWORK_NODES.map((node) => new Vector3(...node));

/** Point at a node: it sends a pulse to the model in the middle. */
export function createAgents(input: SceneInput, path: PathUniforms) {
  let shown: number | null = null;
  let clock = 0;

  return (stage: Stage) => {
    const presence = stage.presence('agents');
    const layer = setLive(stage, 'agents', presence > 0.6);
    if (presence === 0) {
      shown = null;
      return;
    }
    layer?.querySelectorAll<HTMLElement>('[data-node]').forEach((button, i) => {
      const at = onScreen(stage, nodes[i]);
      moveTo(button, at);
      // Slide the label back in when its node is near the edge.
      const room = 84;
      const inside = Math.min(Math.max(at.x, room), window.innerWidth - room);
      button.style.setProperty('--nudge', `${(inside - at.x).toFixed(0)}px`);
    });

    if (input.node !== null && input.node !== shown) {
      shown = input.node;
      clock = 0;
      path.uPath.value[0].copy(nodes[shown]);
      path.uPath.value[1].set(0, 0, 0);
      path.uPathEnd.value = 1;
      path.uPathReach.value = 0.42;
    }
    clock = (clock + stage.dt) % EVERY;
    const travelled = Math.min(clock / TRAVEL, 1);
    path.uPathStay.value = stage.still ? 1 : 0;
    path.uPathHead.value = stage.still ? 2 : travelled * travelled * 1.25;
    path.uFlash.value = clock > TRAVEL * 0.8 ? Math.exp(-(clock - TRAVEL * 0.8) * 4) * 0.8 : 0;
    const on = input.node === null ? 0 : presence;
    path.uPathOn.value = stage.still ? on : approach(path.uPathOn.value, on, stage.dt * 5);
    if (input.node === null && path.uPathOn.value === 0) shown = null;
  };
}
