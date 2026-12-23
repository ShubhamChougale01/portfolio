import {
  HalfFloatType,
  LinearFilter,
  NoBlending,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  type IUniform,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * What the lens and the film add: bloom, grain, a vignette, a trace of colour
 * fringing, and the tear between sections.
 *
 * The canvas stays transparent. Light is written with little or no alpha, so it
 * adds to the page's own background, and darkness as alpha alone. The words are
 * HTML above the canvas, so none of this can soften them.
 */

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Averages down to a quarter of the size, keeping only what is bright. */
const BRIGHT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec3 c = (
      texture2D(uMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb +
      texture2D(uMap, vUv + uTexel * vec2( 1.0, -1.0)).rgb +
      texture2D(uMap, vUv + uTexel * vec2(-1.0,  1.0)).rgb +
      texture2D(uMap, vUv + uTexel * vec2( 1.0,  1.0)).rgb) * 0.25;
    gl_FragColor = vec4(c * smoothstep(0.08, 0.6, max(c.r, max(c.g, c.b))), 1.0);
  }
`;

/** A nine-tap Gaussian in five reads, one direction at a time. */
const BLUR = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uStep;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(uMap, vUv).rgb * 0.227027;
    c += (texture2D(uMap, vUv + uStep * 1.384615).rgb + texture2D(uMap, vUv - uStep * 1.384615).rgb) * 0.316216;
    c += (texture2D(uMap, vUv + uStep * 3.230769).rgb + texture2D(uMap, vUv - uStep * 3.230769).rgb) * 0.070270;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const COMPOSITE = /* glsl */ `
  uniform sampler2D uScene, uGlow;
  uniform float uBloom, uVignette, uGrain, uFringe, uTear, uSeed;
  varying vec2 vUv;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  void main() {
    vec2 uv = vUv;
    // Only some bands slip, each by its own amount.
    float band = floor(uv.y * 34.0 + hash(vec2(uSeed, 1.7)) * 9.0);
    float slips = step(0.66, hash(vec2(band, uSeed)));
    uv.x += slips * (hash(vec2(band + 41.0, uSeed)) - 0.5) * 0.11 * uTear;

    vec2 off = vUv - 0.5;
    vec2 fringe = off * dot(off, off) * uFringe + vec2(slips * uTear * 0.004, 0.0);
    vec4 mid = texture2D(uScene, uv);
    vec3 color = vec3(texture2D(uScene, uv + fringe).r, mid.g, texture2D(uScene, uv - fringe).b);
    color += texture2D(uGlow, uv).rgb * uBloom;

    float dark = smoothstep(0.38, 0.78, length(off)) * uVignette;
    color *= 1.0 - dark;
    float alpha = mix(mid.a, 1.0, dark);

    float grain = (hash(gl_FragCoord.xy + uSeed * 61.0) - 0.5) * uGrain;
    color += max(grain, 0.0);
    alpha = min(alpha + max(-grain, 0.0), 1.0);
    gl_FragColor = vec4(color, alpha);
  }
`;

export interface Look {
  /** 0 on bright grounds, where added light would only bleach the colour. */
  bloom: number;
  vignette: number;
  /** 0..1, the strength of the horizontal tear. */
  tear: number;
  /** Changes whenever the grain and the tear should. */
  seed: number;
}

export function createFinish(renderer: WebGLRenderer) {
  // Overlapping particles go brighter than white, and bloom needs to see that.
  const canFloat =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
  const target = () =>
    new WebGLRenderTarget(1, 1, {
      type: canFloat ? HalfFloatType : UnsignedByteType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
  const full = target();
  const near = target();
  const far = target();

  const pass = <U extends Record<string, IUniform>>(fragmentShader: string, uniforms: U) => {
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader,
      uniforms,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    return { material, uniforms };
  };
  const bright = pass(BRIGHT, { uMap: { value: full.texture }, uTexel: { value: new Vector2() } });
  const blur = pass(BLUR, { uMap: { value: near.texture }, uStep: { value: new Vector2() } });
  const composite = pass(COMPOSITE, {
    uScene: { value: full.texture },
    uGlow: { value: near.texture },
    uBloom: { value: 0 },
    uVignette: { value: 0 },
    uGrain: { value: 0.05 },
    uFringe: { value: 0.006 },
    uTear: { value: 0 },
    uSeed: { value: 0 },
  });

  const quad = new FullScreenQuad();
  const paint = (material: ShaderMaterial, to: WebGLRenderTarget | null) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    quad.render(renderer);
  };

  return {
    /** In real pixels. */
    setSize(width: number, height: number) {
      full.setSize(width, height);
      const w = Math.max(Math.round(width / 4), 1);
      const h = Math.max(Math.round(height / 4), 1);
      near.setSize(w, h);
      far.setSize(w, h);
      bright.uniforms.uTexel.value.set(1 / width, 1 / height);
    },

    render(scene: Scene, camera: PerspectiveCamera, look: Look) {
      renderer.setRenderTarget(full);
      renderer.render(scene, camera);

      if (look.bloom > 0.01) {
        paint(bright.material, near);
        // The second, wider round gives the glow a soft skirt.
        for (const reach of [1, 2.4]) {
          blur.uniforms.uMap.value = near.texture;
          blur.uniforms.uStep.value.set(reach / near.width, 0);
          paint(blur.material, far);
          blur.uniforms.uMap.value = far.texture;
          blur.uniforms.uStep.value.set(0, reach / near.height);
          paint(blur.material, near);
        }
      }

      composite.uniforms.uBloom.value = look.bloom > 0.01 ? look.bloom : 0;
      composite.uniforms.uVignette.value = look.vignette;
      composite.uniforms.uTear.value = look.tear;
      composite.uniforms.uSeed.value = look.seed;
      paint(composite.material, null);
    },

    dispose() {
      for (const item of [full, near, far, bright.material, blur.material, composite.material, quad]) {
        item.dispose();
      }
    },
  };
}
