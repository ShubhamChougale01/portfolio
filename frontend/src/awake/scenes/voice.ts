import { Color } from 'three';
import { approach, setLive, type SceneInput, type Stage } from './stage';

/** Seconds for the line to fall quiet, to stay quiet, and to be taken over. */
const HUSH = 0.6;
const SILENCE = 0.7;
const TAKEOVER = 1.1;

export const VOICE_UNIFORMS = /* glsl */ `
  uniform float uQuiet, uHuman, uVoiceOn;
`;
/** 1 where a person has taken over the line; it spreads from the left. */
export const VOICE_HUMAN = /* glsl */ `
  float human(vec3 p) {
    return uVoiceOn * smoothstep(0.0, 0.12, uHuman * 1.12 - (p.x / 13.0 + 0.5));
  }
`;

export const createVoiceUniforms = () => ({
  /** How much of the wave is sounding, 0..1. */
  uQuiet: { value: 1 },
  uHuman: { value: 0 },
  uVoiceOn: { value: 0 },
  uHumanInk: { value: new Color(0x6f / 255, 0xe3 / 255, 0xc4 / 255) },
});

/** The wave goes quiet, then comes back as the other speaker. */
export function createVoice(input: SceneInput, uniforms: ReturnType<typeof createVoiceUniforms>) {
  let speaker = input.speaker;
  let silent = 0;

  return (stage: Stage) => {
    const presence = stage.presence('voice');
    setLive(stage, 'voice', presence > 0.6);
    uniforms.uVoiceOn.value = presence;
    const target = input.speaker === 'person' ? 1 : 0;
    if (stage.still) {
      uniforms.uHuman.value = target;
      if (speaker !== input.speaker) input.onSpeaker(input.speaker);
      speaker = input.speaker;
      return;
    }

    if (speaker !== input.speaker) {
      if (silent === 0) input.onSpeaker('nobody');
      uniforms.uQuiet.value = approach(uniforms.uQuiet.value, 0, stage.dt / HUSH);
      silent += stage.dt;
      if (silent > HUSH + SILENCE) {
        speaker = input.speaker;
        silent = 0;
        input.onSpeaker(speaker);
      }
      return;
    }
    silent = 0;
    uniforms.uHuman.value = approach(uniforms.uHuman.value, target, stage.dt / TAKEOVER);
    uniforms.uQuiet.value = approach(uniforms.uQuiet.value, 1, stage.dt / TAKEOVER);
  };
}
