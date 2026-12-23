import { createAgents } from './agents';
import { createPathUniforms } from './path';
import type { SceneInput, Stage } from './stage';
import { createVoice, createVoiceUniforms } from './voice';

/** The four story scenes the visitor can play with. */
export function createScenes(input: SceneInput) {
  const uniforms = { ...createPathUniforms(), ...createVoiceUniforms() };
  const parts = [createAgents(input, uniforms), createVoice(input, uniforms)];
  return {
    uniforms,
    update: (stage: Stage) => parts.forEach((part) => part(stage)),
    /** Something is being looked at, so the shape should stop turning. */
    held: () => input.node !== null,
  };
}
