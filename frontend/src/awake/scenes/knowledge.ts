import { Vector3 } from 'three';
import { NODES, routeFrom } from './graph';
import type { PathUniforms } from './path';
import { QUESTIONS } from './questions';
import { approach, moveTo, onScreen, setLive, type SceneInput, type Stage } from './stage';

/** Legs of the route lit each second. */
const PACE = 1.3;
/** Highest a label's node may be, in pixels, before the label meets the menu bar. */
const BELOW_BAR = 106;
const ROUTES = QUESTIONS.map(({ from }) => routeFrom(from).map((i) => new Vector3(...NODES[i])));

export const createDimUniform = () => ({
  /** How far everything off the route steps back, 0..1. */
  uDim: { value: 0 },
});

/** Ask a question and the route to its answer lights up, stop by stop. */
export function createKnowledge(input: SceneInput, path: PathUniforms & ReturnType<typeof createDimUniform>) {
  let asked: number | null = null;

  return (stage: Stage) => {
    const presence = stage.presence('knowledge');
    const layer = setLive(stage, 'knowledge', presence > 0.6);
    const on = input.question === null ? 0 : presence;
    path.uDim.value = stage.still ? on : approach(path.uDim.value, on, stage.dt * 3);
    if (presence === 0) {
      asked = null;
      return;
    }

    if (input.question !== asked) {
      asked = input.question;
      path.uPathHead.value = 0;
      if (asked !== null) ROUTES[asked].forEach((stop, i) => path.uPath.value[i].copy(stop));
    }
    path.uPathEnd.value = 2;
    path.uPathStay.value = 1;
    path.uPathReach.value = 0.24;
    path.uFlash.value = 0;
    path.uPathOn.value = on;
    path.uPathHead.value = stage.still ? 3 : Math.min(path.uPathHead.value + stage.dt * PACE, 3);

    layer?.querySelectorAll<HTMLElement>('[data-stop]').forEach((label, i) => {
      if (asked === null) return;
      const at = onScreen(stage, ROUTES[asked][i]);
      const half = label.offsetWidth / 2 + 12;
      moveTo(label, { x: Math.min(Math.max(at.x, half), window.innerWidth - half), y: Math.max(at.y, BELOW_BAR) });
      label.dataset.on = String(path.uPathHead.value >= i);
    });
  };
}
