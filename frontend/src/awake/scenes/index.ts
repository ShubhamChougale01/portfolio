import type { IUniform, Object3D } from 'three';
import { createAgents } from './agents';
import { createDimUniform, createKnowledge } from './knowledge';
import { createPathUniforms } from './path';
import type { SceneInput, Stage } from './stage';
import { createVision } from './vision';
import { createVoice, createVoiceUniforms } from './voice';

/** The four story scenes the visitor can play with. */
export function createScenes(input: SceneInput) {
  const uniforms = { ...createPathUniforms(), ...createVoiceUniforms(), ...createDimUniform() };
  let vision: ReturnType<typeof createVision> | undefined;
  const parts = [createAgents(input, uniforms), createVoice(input, uniforms), createKnowledge(input, uniforms)];
  return {
    uniforms,
    /** Scenes that draw something of their own hang it on the swarm. */
    attach(swarm: Object3D, shared: { uSize: IUniform<number>; uAspect: IUniform<number> }) {
      vision = createVision(input, shared);
      swarm.add(vision.crack);
    },
    update(stage: Stage) {
      parts.forEach((part) => part(stage));
      vision?.update(stage);
    },
    dispose: () => vision?.dispose(),
    /** Changes whenever the visitor does something, for pages that only redraw then. */
    state: () => [input.node, input.speaker, input.sweeping, input.question].join(),
    /** The pointer is a tool here, so it shouldn't push particles out of its way. */
    scanning: (stage: Pick<Stage, 'presence'>) => stage.presence('vision') > 0,
    /** Something is being looked at, so the shape should stop turning. */
    held: (stage: Pick<Stage, 'presence'>) =>
      input.node !== null || (input.question !== null && stage.presence('knowledge') > 0),
  };
}
