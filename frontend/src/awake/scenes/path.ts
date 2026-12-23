import { Vector3 } from 'three';

/**
 * Light that runs along a line between points of a shape. Agents sends a pulse
 * down one spoke; knowledge lights a route and leaves it lit.
 */
export const PATH_UNIFORMS = /* glsl */ `
  uniform vec3 uPath[3];
  uniform float uPathEnd, uPathHead, uPathStay, uPathOn, uPathReach, uFlash;
`;

/** How lit a particle resting at \`p\` is, 0..1. */
export const PATH_LIGHT = /* glsl */ `
  float pathLight(vec3 p) {
    float lit = uFlash * (1.0 - smoothstep(0.6, 0.95, length(p)));
    for (int i = 0; i < 2; i++) {
      if (float(i) >= uPathEnd) break;
      vec3 leg = uPath[i + 1] - uPath[i];
      float t = clamp(dot(p - uPath[i], leg) / dot(leg, leg), 0.0, 1.0);
      float close = 1.0 - smoothstep(uPathReach * 0.8, uPathReach, length(p - uPath[i] - leg * t));
      float along = float(i) + t;
      float passed = 1.0 - smoothstep(uPathHead - 0.05, uPathHead + 0.02, along);
      float passing = exp(-pow((along - uPathHead) * 7.0, 2.0));
      lit = max(lit, close * mix(passing, passed, uPathStay));
    }
    // Whatever the pulse set out from stays lit behind it.
    lit = max(lit, step(0.001, uPathHead) * 0.7 * (1.0 - smoothstep(0.34, 0.46, length(p - uPath[0]))));
    return lit * uPathOn;
  }
`;

export const createPathUniforms = () => ({
  uPath: { value: [new Vector3(), new Vector3(1, 0, 0), new Vector3(2, 0, 0)] },
  /** Number of legs in use. */
  uPathEnd: { value: 0 },
  /** How far the light has got, in legs. */
  uPathHead: { value: 0 },
  uPathStay: { value: 0 },
  uPathOn: { value: 0 },
  uPathReach: { value: 0.4 },
  /** Lights the middle of the shape. */
  uFlash: { value: 0 },
});
export type PathUniforms = ReturnType<typeof createPathUniforms>;
