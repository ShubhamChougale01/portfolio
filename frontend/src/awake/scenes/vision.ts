import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type IUniform,
} from 'three';
import { seeded } from './random';
import { approach, moveTo, onScreen, setLive, type SceneInput, type Stage } from './stage';

/** Half the width and height of the wall that can be scanned, in the eye's own units. */
const WALL = { x: 3.4, y: 2.7 };
/** Seconds for the scanner to follow the crack by itself. */
const SWEEP = 3;
/** Seconds a tap keeps the scanner in place. */
const LINGER = 2;
/** Pixels from the crack that count as finding it. */
const CLOSE = 34;

type Spot = [number, number];

/** A jagged line that wanders from one point to another. */
function crackLine([x0, y0]: Spot, [x1, y1]: Spot, steps: number, wander: number, random: ReturnType<typeof seeded>) {
  return Array.from({ length: steps + 1 }, (_, i): Spot => {
    const t = i / steps;
    const loose = i === 0 || i === steps ? 0 : wander;
    return [x0 + (x1 - x0) * t + random(-loose, loose), y0 + (y1 - y0) * t + random(-loose, loose)];
  });
}

const random = seeded(11);
const MAIN = crackLine([-2.9, 2.2], [2.8, -2.3], 19, 0.2, random);
const BRANCHES = [
  crackLine(MAIN[4], [-0.7, 2.35], 6, 0.1, random),
  crackLine(MAIN[7], [-2.5, -0.7], 7, 0.12, random),
  crackLine(MAIN[13], [2.9, -0.4], 6, 0.12, random),
  crackLine(MAIN[15], [0.7, -2.4], 5, 0.1, random),
];

/** Even spacing along a line; branches thin out towards their tips. */
function scatter(line: Spot[], count: number, width: number, taper: boolean) {
  return Array.from({ length: count }, (_, i) => {
    const at = (i / count) * (line.length - 1);
    const [a, b] = [line[Math.floor(at)], line[Math.floor(at) + 1]];
    const t = at % 1;
    const spread = width * (taper ? 1 - i / count : 1);
    return [
      a[0] + (b[0] - a[0]) * t + random(-spread, spread),
      a[1] + (b[1] - a[1]) * t + random(-spread, spread),
      0.75,
      random(0.5, 1),
    ];
  });
}

const VERTEX = /* glsl */ `
  attribute vec4 aSpot;
  uniform vec2 uScan;
  uniform float uSize, uAspect, uScanOn, uKnown, uHere, uReach;
  varying float vShow;
  void main() {
    vec4 view = modelViewMatrix * vec4(aSpot.xyz, 1.0);
    gl_Position = projectionMatrix * view;
    vec2 away = (gl_Position.xy / gl_Position.w - uScan) * vec2(uAspect, 1.0);
    float seen = (1.0 - smoothstep(uReach * 0.7, uReach, length(away))) * uScanOn;
    vShow = max(seen, uKnown * 0.4) * uHere;
    gl_PointSize = uSize * aSpot.w * (1.1 + seen * 0.6) * (10.0 / -view.z);
  }
`;
const FRAGMENT = /* glsl */ `
  varying float vShow;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5 || vShow < 0.01) discard;
    float a = smoothstep(0.5, 0.2, d) * vShow;
    gl_FragColor = vec4(vec3(1.0, 0.42, 0.24) * a, a * 0.4);
  }
`;

/** The eye becomes a scanner: move it over the wall and the hidden crack shows. */
export function createVision(input: SceneInput, swarm: { uSize: IUniform<number>; uAspect: IUniform<number> }) {
  const spots = [
    ...scatter(MAIN, 1500, 0.035, false),
    ...BRANCHES.flatMap((branch) => scatter(branch, 330, 0.022, true)),
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('aSpot', new BufferAttribute(new Float32Array(spots.flat()), 4));
  geometry.setDrawRange(0, spots.length);
  const uniforms = {
    uSize: swarm.uSize,
    uAspect: swarm.uAspect,
    uScan: { value: new Vector2() },
    uScanOn: { value: 0 },
    uKnown: { value: 0 },
    uHere: { value: 0 },
    uReach: { value: 0.26 },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    premultipliedAlpha: true,
  });
  const crack = new Points(geometry, material);
  crack.frustumCulled = false;
  crack.visible = false;

  const pointer = { x: -999, y: -999, until: Infinity, busy: true };
  const place = (event: PointerEvent) => {
    const target = event.target as Element;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    // Words and buttons keep the ordinary cursor.
    pointer.busy = Boolean(target.closest?.('a, button, .sig-story-copy, header, [role="dialog"]'));
    pointer.until = event.pointerType === 'mouse' ? Infinity : performance.now() + LINGER * 1000;
  };
  window.addEventListener('pointermove', place, { passive: true });
  window.addEventListener('pointerdown', place, { passive: true });

  let sweep = 0;
  let found = false;
  const corner = new Vector3();
  const path = MAIN.map(([x, y]) => new Vector3(x, y, 0.75));

  const update = (stage: Stage) => {
    const presence = stage.presence('vision');
    const live = presence > 0.6;
    const layer = setLive(stage, 'vision', live);
    crack.visible = presence > 0;
    uniforms.uHere.value = presence;
    if (!live) {
      input.sweeping = false;
      sweep = 0;
      delete document.documentElement.dataset.scanning;
      return;
    }

    let at: { x: number; y: number } | null = null;
    if (input.sweeping && stage.still) {
      input.sweeping = false;
      found = true;
      input.onFound();
    } else if (input.sweeping) {
      sweep += stage.dt / SWEEP;
      const along = Math.min(sweep, 1) * (path.length - 1);
      const i = Math.min(Math.floor(along), path.length - 2);
      at = onScreen(stage, corner.lerpVectors(path[i], path[i + 1], along - i));
      if (sweep >= 1.15) {
        input.sweeping = false;
        sweep = 0;
      }
    } else if (!stage.still && !pointer.busy && performance.now() < pointer.until) {
      const a = onScreen(stage, corner.set(-WALL.x, WALL.y, 0));
      const b = onScreen(stage, corner.set(WALL.x, -WALL.y, 0));
      const inside = pointer.x > a.x && pointer.x < b.x && pointer.y > a.y && pointer.y < b.y;
      if (inside) at = { x: pointer.x, y: pointer.y };
    }

    const near =
      at !== null &&
      path.some((point) => {
        const p = onScreen(stage, point);
        return Math.hypot(p.x - at.x, p.y - at.y) < CLOSE;
      });
    if (near && !found) {
      found = true;
      input.onFound();
    }

    uniforms.uKnown.value = stage.still ? Number(found) * 2.5 : approach(uniforms.uKnown.value, Number(found), stage.dt);
    uniforms.uScanOn.value = approach(uniforms.uScanOn.value, at ? 1 : 0, stage.dt * 6);
    if (at) uniforms.uScan.value.set((at.x / window.innerWidth) * 2 - 1, 1 - (at.y / window.innerHeight) * 2);

    const scanner = layer?.querySelector<HTMLElement>('[data-scanner]');
    if (scanner) {
      if (at) moveTo(scanner, at);
      scanner.dataset.on = String(at !== null);
      scanner.dataset.near = String(near);
    }
    // The cursor steps aside for the scanner, but not while it runs by itself.
    if (at && !input.sweeping) document.documentElement.dataset.scanning = 'true';
    else delete document.documentElement.dataset.scanning;
  };

  return {
    crack,
    update,
    dispose() {
      window.removeEventListener('pointermove', place);
      window.removeEventListener('pointerdown', place);
      delete document.documentElement.dataset.scanning;
      geometry.dispose();
      material.dispose();
    },
  };
}
