import { Vector3, type Camera, type Object3D } from 'three';

/** What the visitor has asked each scene to do. The page writes, the swarm reads. */
export interface SceneInput {
  /** Agents: the node being pointed at, tapped or focused. */
  node: number | null;
  /** Voice: who should be talking. */
  speaker: Speaker;
  /** Voice: told as the call goes quiet and as it is picked up. */
  onSpeaker: (now: Speaker | 'nobody') => void;
  /** Vision: run the scanner along the crack. Goes back to false when it's done. */
  sweeping: boolean;
  onFound: () => void;
  /** Knowledge: which sample question is being answered. */
  question: number | null;
}
export type Speaker = 'agent' | 'person';

export const createSceneInput = (): SceneInput => ({
  node: null,
  speaker: 'agent',
  onSpeaker: () => undefined,
  sweeping: false,
  onFound: () => undefined,
  question: null,
});

/** Everything a scene can see in one frame. */
export interface Stage {
  root: HTMLElement;
  /** The swarm, for turning its coordinates into places on the screen. */
  group: Object3D;
  camera: Camera;
  dt: number;
  /** Reduced motion: jump to the end of every animation. */
  still: boolean;
  /** 1 while a chapter's shape is fully formed, 0 when it isn't there. */
  presence: (chapter: string) => number;
}

const spot = new Vector3();
/** Screen position, in pixels, of a point in the swarm's own space. */
export function onScreen({ group, camera }: Stage, point: Vector3) {
  spot.copy(point);
  group.localToWorld(spot).project(camera);
  return {
    x: ((spot.x + 1) / 2) * window.innerWidth,
    y: ((1 - spot.y) / 2) * window.innerHeight,
  };
}

export const moveTo = (node: HTMLElement, { x, y }: { x: number; y: number }) => {
  node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
};

/** Shows or hides a scene's layer; hidden ones leave the tab order too. */
export function setLive({ root }: Stage, id: string, live: boolean) {
  const layer = root.querySelector<HTMLElement>(`[data-scene-layer="${id}"]`);
  if (layer && layer.dataset.live !== String(live)) layer.dataset.live = String(live);
  return layer;
}

/** Move towards a target by a fixed amount a second. */
export const approach = (value: number, target: number, step: number) =>
  value < target ? Math.min(value + step, target) : Math.max(value - step, target);
