import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { soundLevel } from '@/lib/soundtrack';
import { CHAPTERS, type Chapter } from './chapters';
import { createFinish } from './finish';
import { MESSAGES, NAME_ROWS } from './intro-lines';
import { spell, trace } from './lettering';
import { createScenes } from './scenes';
import { companyGraph } from './scenes/graph';
import { PATH_LIGHT, PATH_UNIFORMS } from './scenes/path';
import type { SceneInput, Stage } from './scenes/stage';
import { VOICE_HUMAN, VOICE_UNIFORMS } from './scenes/voice';
import { SHAPES } from '@/signal/shapes';
import { fitInto, gapAbove, halfHeight, isLandscapePhone } from '@/signal/fit';

/**
 * One particle system for the whole page. All shapes live on the GPU as vertex
 * attributes; scrolling only changes which two are bound and how far between
 * them we are, so morphing tens of thousands of points costs no CPU.
 */

const VERTEX = /* glsl */ `
  #define FOCUS 9.3
  attribute vec4 aFrom;
  attribute vec4 aTo;
  attribute vec4 aSeed;
  attribute vec4 aWord;
  uniform float uMix, uTime, uArrive, uWave, uSpeed, uAspect, uSize, uPointerOn, uFly, uSweep;
  uniform vec2 uPointer, uWordAt, uView;
  uniform float uWordIn, uWordOut;
  uniform vec3 uPulse;
  varying float vAccent;
  varying float vAlpha;
  varying float vSoft;
  varying float vWord;
  varying float vLit;
  varying float vHuman;
  uniform float uDim;
  ${PATH_UNIFORMS}
  ${PATH_LIGHT}
  ${VOICE_UNIFORMS}
  ${VOICE_HUMAN}

  void main() {
    // Most particles fly: the old shape swells past the camera and the new one
    // comes out of the distance, trading places while neither can be seen. The
    // rest morph across, so the two are never quite separate.
    float flies = step(0.3, fract(aSeed.x * 13.7)) * uFly;
    float lag = aSeed.x * mix(0.45, 0.15, flies);
    float m = smoothstep(lag, lag + mix(0.55, 0.85, flies), uMix);
    // Lettering lets go from left to right.
    float along = clamp(aFrom.x / uSweep + 0.5, 0.0, 1.0) * 0.6 + aSeed.x * 0.1;
    if (uSweep > 0.0) m = smoothstep(along, along + 0.3, uMix);
    float arriving = step(0.5, m);
    float gone = (0.5 - abs(m - 0.5)) * 2.0;
    vec3 p = mix(aFrom.xyz, aTo.xyz, mix(m, arriving, flies));
    vLit = uPathOn > 0.0 ? pathLight(p) : 0.0;
    vec3 dir = normalize(aSeed.xyz - 0.5 + 0.001);

    // Voice: strings ring in the middle and stay pinned at the ends.
    // A person's voice is rounder than the agent's.
    vHuman = human(p);
    float envelope = exp(-p.x * p.x * 0.14) * mix(1.0, uQuiet, uVoiceOn);
    p.y += uWave * envelope * (
      sin(p.x * 2.1 + uTime * 2.6 + p.z * 1.7) * 0.75 +
      sin(p.x * 5.3 - uTime * 3.9 + p.z * 3.0) * 0.4 * (1.0 - vHuman * 0.75));

    // Loosen mid-morph, then settle.
    p += dir * sin(m * 3.14159) * (0.7 + aSeed.w * 1.7) * (1.0 - flies * 0.75);
    p += sin(uTime * 0.8 + aSeed.xyz * 40.0) * 0.022;
    p.y += uSpeed * (aSeed.w - 0.5) * 2.0;

    float arrive = smoothstep(aSeed.w * 0.4, aSeed.w * 0.4 + 0.6, uArrive);
    p = mix(dir * (9.0 + aSeed.w * 9.0), p, arrive);

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    // Aim for the middle of the shape on the way in, wherever it stands.
    view.xy -= (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xy * gone * flies * (1.0 - arriving);
    view.z += gone * gone * mix(3.0 * uFly, 13.0 * (1.0 - 2.0 * arriving), flies);
    // Some leave the shape to write the headline, then drift back.
    float writes = aWord.w *
      smoothstep(aWord.z * 0.5, aWord.z * 0.5 + 0.5, uWordIn) *
      (1.0 - smoothstep(aWord.z * 0.4, aWord.z * 0.4 + 0.6, uWordOut));
    view.z = mix(view.z, -10.0, writes);
    vWord = writes;

    vec4 clip = projectionMatrix * view;
    vec2 square = vec2(uAspect, 1.0);
    vec2 spot = (uWordAt + aWord.xy) / uView * 2.0 - 1.0;
    vec2 screen = mix(clip.xy / clip.w, vec2(spot.x, -spot.y), writes);
    screen += dir.xy * sin(writes * 3.14159) * 0.12 / square;

    vec2 away = (screen - uPointer) * square;
    float near = length(away) + 0.0001;
    screen += away / near / square * exp(-near * near * 26.0) * 0.13 * uPointerOn;

    vec2 out2 = (screen - uPulse.xy) * square;
    float dist = length(out2) + 0.0001;
    float front = (dist - uPulse.z * 1.7) * 5.0;
    screen += out2 / dist / square * exp(-front * front) * exp(-uPulse.z * 1.8) * 0.3;

    clip.xy = screen * clip.w;
    gl_Position = clip;
    // The lens is focused just in front of centre. Away from there, a point
    // spreads over a larger area and thins out to match.
    vSoft = smoothstep(0.5, 5.0, abs(-view.z - FOCUS));
    float spread = 1.0 + vSoft * 3.2;
    gl_PointSize = min(uSize * (0.6 + aSeed.y * 0.9) * (10.0 / max(-view.z, 1.0)) * spread, 64.0);
    gl_PointSize = mix(gl_PointSize, uSize * (0.75 + aSeed.y * 0.3), writes);
    vAccent = mix(aFrom.w, aTo.w, m);
    vAlpha = (0.45 + aSeed.z * 0.55) * smoothstep(17.0, 8.0, -view.z) * smoothstep(0.5, 3.5, -view.z) / pow(spread, 1.35);
    gl_PointSize *= 1.0 + vLit * 0.7;
    vAlpha = mix(vAlpha * (1.0 - uDim * 0.72), 1.0, vLit);
    vAlpha = mix(vAlpha, 0.95, writes);
    vSoft *= 1.0 - writes;
  }
`;

// Premultiplied output: uGlow slides the blend from normal (dark ink on a bright
// ground) to additive (light on black) without switching blend modes.
const FRAGMENT = /* glsl */ `
  uniform vec3 uInk, uAccent, uText, uHumanInk;
  uniform float uOpacity, uGlow;
  varying float vAccent;
  varying float vAlpha;
  varying float vSoft;
  varying float vWord;
  varying float vLit;
  varying float vHuman;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.25 * (1.0 - vSoft), d) * vAlpha * uOpacity;
    gl_FragColor = vec4(mix(mix(mix(uInk, uHumanInk, vHuman), uAccent, vAccent), uText, max(vWord, vLit)) * a, a * (1.0 - uGlow));
  }
`;

export interface SwarmInput {
  /** Fractional chapter: 2.5 is halfway between the third and fourth. */
  progress: number;
  /** Null once the intro is over, or when there isn't one. */
  intro: {
    /** Waiting on the name, telling the story, or cutting it short. */
    phase: 'waiting' | 'playing' | 'skipping';
    /** The brain has started to form, so the page can appear around it. */
    onReveal: () => void;
  } | null;
  /** A heading waiting to be written. Cleared once it has been. */
  headline: HTMLElement | null;
  scene: SceneInput;
  /** The page element holding the scenes' controls. */
  root: () => HTMLElement | null;
  /** Where the hero's words begin, in pixels down the page. The brain stays above. */
  heroTop: () => number;
}

/** Steps down, one at a time, when frames run slow. */
const QUALITY = [
  { pixels: 1.75, share: 1, bloom: true },
  { pixels: 1.25, share: 1, bloom: true },
  { pixels: 1, share: 0.7, bloom: true },
  { pixels: 1, share: 0.45, bloom: false },
];
/** Below about 45 frames a second counts as slow. */
const SLOW_FRAME = 0.022;
/** Pixels kept clear above the name, and for the menu bar. */
const HERO_GAP = 14;
const BAR = 56;
/** The bar and, below it, the line that explains a scene. */
const NOTE = 90;
/** Opacity of a shape with no room of its own, so the copy over it stays readable. */
const BEHIND = 0.2;
/** How far the brain reaches above and below its centre, with room to tilt. */
const BRAIN = { up: 2.25, down: 2.75 };
/** Seconds for the intro's lettering to change, and to be read. */
const INTRO = { change: 1.2, read: 1.8, brain: 1.7, hurry: 0.3 };
/** Where the intro's lettering stands, clear of the buttons below. */
const LETTERS_AT = new Vector3(0, 0.75, 0);
/** Seconds for particles to write a headline, hold it, and let it go. */
const HEADLINE = { write: 0.95, hold: 0.25, leave: 0.9 };
/** One particle in this many writes. */
const WRITERS = 3;
const FULL_SIZE = new Vector3(1, 1, 1);
const TEAR_SECONDS = 0.4;
/** Keeps a fast scroll through several sections from flickering. */
const TEAR_GAP = 0.9;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;

/** Colours go to the screen exactly as written in CSS, so skip conversion. */
const raw = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new Color((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
/** Near-black only: additive light would bleach the accents on a coloured ground. */
const isDark = (hex: string) => {
  const c = raw(hex);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.1 ? 1 : 0;
};

/** Throws when WebGL is unavailable; the page reads fine without it. */
export function createSwarm(canvas: HTMLCanvasElement, input: SwarmInput, still: boolean) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance' });
  const count = window.innerWidth < 768 ? 11000 : 26000;

  const finish = createFinish(renderer);
  let quality = 0;

  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 60);
  camera.position.z = 10;

  const forms = CHAPTERS.map((c) => new BufferAttribute((c.shape === 'graph' ? companyGraph : SHAPES[c.shape])(count), 4));
  const looks = CHAPTERS.map((c) => ({
    ink: raw(c.dust ?? c.ink),
    accent: raw(c.spark ?? c.accent),
    text: raw(c.ink),
    glow: isDark(c.ground) * 0.75,
  }));

  const geometry = new BufferGeometry();
  const seeds = new Float32Array(count * 4).map(() => Math.random());
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  const word = new BufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute('aWord', word);
  geometry.setAttribute('aFrom', forms[0]);
  geometry.setAttribute('aTo', forms[1]);

  const scenes = createScenes(input.scene);
  const uniforms = {
    ...scenes.uniforms,
    uMix: { value: 0 },
    uTime: { value: 0 },
    uArrive: { value: still ? 1 : 0 },
    uFly: { value: still ? 0 : 1 },
    /** Width of the lettering being dissolved, or 0 when it isn't lettering. */
    uSweep: { value: 0 },
    uWave: { value: 0 },
    uSpeed: { value: 0 },
    uAspect: { value: 1 },
    uSize: { value: 3 },
    uPointer: { value: new Vector2(9, 9) },
    uPointerOn: { value: still ? 0 : 1 },
    uPulse: { value: new Vector3(0, 0, 99) },
    uWordAt: { value: new Vector2() },
    uView: { value: new Vector2(1, 1) },
    uWordIn: { value: 0 },
    uWordOut: { value: 0 },
    uText: { value: new Color() },
    uInk: { value: new Color() },
    uAccent: { value: new Color() },
    uOpacity: { value: 1 },
    uGlow: { value: 1 },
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
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  scenes.attach(points, uniforms);

  /** The chapter whose shapes are bound; -1 when the intro has bound its own. */
  let bound = 0;
  let viewWidth = 1;
  let lettersWidth = 0;
  /** The name, then each message. */
  let letters: BufferAttribute[] = [];
  let revealed = false;
  const letteringWidth = () => Math.min(viewWidth * 0.84, 10.5);
  const setLetters = () => {
    if (!input.intro || revealed || lettersWidth === viewWidth) return;
    lettersWidth = viewWidth;
    letters = [NAME_ROWS, ...MESSAGES].map(
      (rows) => new BufferAttribute(spell(viewWidth < 6.5 ? rows.narrow : rows.wide, count, letteringWidth(), 3.4), 4)
    );
    bound = -1;
  };
  let narrow = false;
  let tablet = false;
  /** The space above each story's copy on a phone held upright, clear of the scene's note. */
  let gaps: ReturnType<typeof gapAbove>[] = [];
  let landscape = false;
  const halves = forms.map(halfHeight);
  /** The gap the brain has to fit in, in world units: its floor and its height. */
  let hero = { floor: -4, room: 8 };
  /** Something other than the scroll changed, so a still page must redraw. */
  let stale = true;
  const resize = () => {
    const { innerWidth: w, innerHeight: h } = window;
    const { pixels, share } = QUALITY[quality];
    const dpr = Math.min(window.devicePixelRatio || 1, pixels);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    finish.setSize(canvas.width, canvas.height);
    // Every shape is shuffled, so the first part of it is a thinner whole.
    // Lettering needs them all to stay legible.
    geometry.setDrawRange(0, input.intro ? count : Math.floor(count * share));
    stale = true;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    viewWidth = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    setLetters();
    landscape = isLandscapePhone();
    narrow = w < 900 && !landscape;
    tablet = narrow && w >= 600;
    const unitsPerPixel = viewWidth / w;
    gaps = CHAPTERS.map((c) => (narrow ? gapAbove(c.id, NOTE, unitsPerPixel) : null));
    const heroTop = input.heroTop();
    hero = {
      floor: (h / 2 - heroTop + HERO_GAP) * unitsPerPixel,
      room: (heroTop - HERO_GAP - BAR) * unitsPerPixel,
    };
    uniforms.uAspect.value = w / h;
    uniforms.uView.value.set(w, h);
    uniforms.uSize.value = 2.6 * dpr * Math.max(h / 900, landscape ? 0.55 : 0.8);
  };
  resize();

  const toScreen = (e: PointerEvent) =>
    [(e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2] as const;
  const look = new Vector2();
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    look.set(...toScreen(e));
    uniforms.uPointer.value.copy(look);
  };
  const onDown = (e: PointerEvent) => {
    const [x, y] = toScreen(e);
    uniforms.uPulse.value.set(x, y, 0);
  };

  let progress = input.progress;
  /** The lettering on show, how far it has changed into the next, and how long that has stood. */
  let line = 0;
  let changed = 0;
  let held = 0;
  let angle = 0;
  let level = 0;
  let last = performance.now();
  let frame = 0;
  let drawnState = '';
  let tornAt = -TEAR_GAP;
  let showing = Math.round(progress);
  let clock = 0;
  let frames = 0;
  let slowFrames = 0;

  let watching = true;
  let windowTime = 0;
  let paceAtFull = 0;
  /**
   * Judged by how many frames were slow, so one long hitch doesn't count. If the
   * lowest quality is no faster than the full one, the browser is holding the
   * frame rate down itself, as laptops do on battery, so give the quality back.
   */
  const watchSpeed = (seconds: number) => {
    if (!watching) return;
    frames += 1;
    windowTime += seconds;
    if (seconds > SLOW_FRAME) slowFrames += 1;
    if (frames < 60) return;
    const pace = windowTime / frames;
    const slow = slowFrames > 36;
    if (quality === 0) paceAtFull = pace;
    if (quality === QUALITY.length - 1) {
      watching = false;
      if (pace > paceAtFull * 0.9) {
        quality = 0;
        resize();
      }
    } else if (slow) {
      quality += 1;
      resize();
    }
    frames = 0;
    slowFrames = 0;
    windowTime = 0;
  };

  /** Where a chapter's shape stands on this screen. */
  const place = (c: Chapter) => {
    const beside = tablet ? c.tablet : undefined;
    const spot = narrow
      ? {
          x: (beside?.side ?? 0) * viewWidth,
          y: beside ? 0 : (c.narrowLift ?? 2.05),
          scale: Math.min(viewWidth / 7.6, 0.75) * (c.narrowScale ?? 1),
          opacity: beside?.opacity ?? c.narrowOpacity ?? c.opacity ?? 1,
          stretch: beside?.stretch ?? 1,
        }
      : {
          x: ((landscape && c.landscape?.side) || c.side) * viewWidth * 0.23,
          y: landscape ? 0 : (c.lift ?? 0),
          scale: Math.min(viewWidth / 13, 1.05) * ((landscape && c.landscape?.scale) || (c.scale ?? 1)),
          opacity: (landscape && c.landscape?.opacity) || (c.opacity ?? 1),
          stretch: 1,
        };
    if (narrow && document.getElementById(c.id)?.matches('.sig-story')) {
      const index = CHAPTERS.indexOf(c);
      const gap = gaps[index];
      if (gap) Object.assign(spot, fitInto(gap, halves[index], spot.y, spot.scale));
      else spot.opacity = BEHIND;
    }
    if (c.shape === 'brain' && !landscape) {
      spot.scale = Math.max(Math.min(spot.scale, hero.room / (BRAIN.up + BRAIN.down)), 0.2);
      spot.y = Math.max(spot.y, hero.floor + BRAIN.down * spot.scale);
    }
    return spot;
  };

  /**
   * Name, messages, brain: the same particles all the way through. Returns how
   * much of the picture is still lettering, 1 down to 0.
   */
  const playIntro = (intro: NonNullable<SwarmInput['intro']>, dt: number) => {
    const hurrying = intro.phase === 'skipping';
    // The name has to have gathered before it can come apart.
    const started = hurrying || (intro.phase === 'playing' && uniforms.uArrive.value >= 1);
    // Skipping finishes any change already under way, then goes to the brain.
    if (hurrying && changed === 0) {
      letters = [letters[line]];
      line = 0;
      bound = -1;
    }
    const last = line === letters.length - 1;
    if (started) {
      const seconds = last ? INTRO.brain : hurrying ? INTRO.hurry : INTRO.change;
      changed = Math.min(changed + dt / seconds, 1);
    }

    if (bound !== -2 - line) {
      geometry.setAttribute('aFrom', letters[line]);
      geometry.setAttribute('aTo', last ? forms[0] : letters[line + 1]);
      bound = -2 - line;
    }
    uniforms.uMix.value = changed;
    uniforms.uFly.value = 0;
    uniforms.uSweep.value = letteringWidth();
    const spelling = last ? 1 - changed * changed * (3 - 2 * changed) : 1;

    if (last && started && !revealed) {
      revealed = true;
      intro.onReveal();
    }
    if (changed === 1) {
      held += dt;
      if (last) {
        input.intro = null;
        uniforms.uFly.value = 1;
        uniforms.uSweep.value = 0;
        bound = -1;
        letters = [];
        resize();
      } else if (hurrying || held > INTRO.read) {
        line += 1;
        changed = 0;
        held = 0;
      }
    }
    return spelling;
  };

  const presence: Stage['presence'] = (id) => {
    if (input.intro) return 0;
    const away = Math.abs(progress - CHAPTERS.findIndex((c) => c.id === id));
    return 1 - Math.min(Math.max((away - 0.03) / 0.15, 0), 1);
  };

  let writing: HTMLElement | null = null;
  let written = 0;
  /** Particles write it, then the real words take over as they let go. */
  const writeHeadline = (dt: number) => {
    if (input.headline !== writing) {
      // Scrolled on before it was finished: don't leave the words missing.
      if (writing) writing.dataset.written = 'true';
      writing = input.headline;
      written = 0;
      if (writing) {
        word.array.set(trace(writing, count, WRITERS));
        word.needsUpdate = true;
      }
    }
    if (!writing) return;
    written += dt;
    const { left, top } = writing.getBoundingClientRect();
    uniforms.uWordAt.value.set(left, top);
    const leaving = written - HEADLINE.write - HEADLINE.hold;
    uniforms.uWordIn.value = Math.min(written / HEADLINE.write, 1);
    uniforms.uWordOut.value = Math.min(Math.max(leaving / HEADLINE.leave, 0), 1);
    if (leaving > 0) writing.dataset.written = 'true';
    if (leaving > HEADLINE.leave) {
      input.headline = null;
      writing = null;
      uniforms.uWordIn.value = 0;
      uniforms.uWordOut.value = 0;
    }
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const elapsed = (now - last) / 1000;
    const dt = Math.min(elapsed, 0.05);
    last = now;
    clock += dt;
    // Nothing moves on a still page, so only draw when something has changed.
    const state = scenes.state();
    if (still && !stale && Math.round(input.progress) === progress && state === drawnState) return;
    drawnState = state;
    stale = false;
    if (!still && clock > 1.5) watchSpeed(elapsed);

    const before = progress;
    if (still) progress = Math.round(input.progress);
    else progress = mix(progress, input.progress, 1 - Math.exp(-7 * dt));
    if (!still) {
      uniforms.uTime.value += dt;
      uniforms.uPulse.value.z += dt;
      uniforms.uArrive.value = Math.min(uniforms.uArrive.value + dt / 1.9, 1);
      const speed = dt > 0 ? Math.min(Math.abs(progress - before) / dt, 2) : 0;
      uniforms.uSpeed.value = mix(uniforms.uSpeed.value, speed * 0.35, 0.1);
    }

    const from = Math.min(Math.floor(progress), CHAPTERS.length - 2);
    const t = progress - from;
    if (!input.intro && from !== bound) {
      geometry.setAttribute('aFrom', forms[from]);
      geometry.setAttribute('aTo', forms[from + 1]);
      bound = from;
    }
    uniforms.uMix.value = t;
    const spelling = input.intro ? playIntro(input.intro, dt) : 0;

    const a = CHAPTERS[from];
    const b = CHAPTERS[from + 1];
    // The swarm breathes with the music, and the voice strings ring louder.
    if (!still) level = mix(level, soundLevel(), 1 - Math.exp(-8 * dt));
    uniforms.uWave.value = (1 + level * 0.7) * ((a.shape === 'wave' ? 1 - t : 0) + (b.shape === 'wave' ? t : 0));
    const [here, next] = [place(a), place(b)];
    uniforms.uOpacity.value = mix(here.opacity, next.opacity, t);

    // The ground flips at the halfway mark, so ink must flip with it.
    const near = looks[t > 0.5 ? from + 1 : from];
    uniforms.uText.value.copy(near.text);
    if (!still) writeHeadline(dt);
    const ease = still ? 1 : 1 - Math.exp(-9 * dt);
    uniforms.uInk.value.lerp(near.ink, ease);
    uniforms.uAccent.value.lerp(near.accent, ease);
    uniforms.uGlow.value = mix(uniforms.uGlow.value, near.glow, ease);

    points.position.set(mix(here.x, next.x, t), mix(here.y, next.y, t), 0);
    points.scale.setScalar(mix(here.scale, next.scale, t) * (1 + level * 0.12));
    points.scale.y *= mix(here.stretch, next.stretch, t);
    if (spelling > 0) {
      points.position.lerp(LETTERS_AT, spelling);
      points.scale.lerp(FULL_SIZE, spelling);
    }

    const held = scenes.held({ presence });
    const spin = held ? 0 : mix(a.spin ?? 0, b.spin ?? 0, t);
    // A held shape shouldn't scatter from the pointer that's holding it.
    if (!still) uniforms.uPointerOn.value = mix(uniforms.uPointerOn.value, scenes.scanning({ presence }) ? 0 : held ? 0.15 : 1, ease);
    if (!still) {
      angle = spelling > 0 ? 0 : angle + spin * dt;
      // Shapes meant to be read face-on unwind to the nearest full turn.
      if (spin < 0.04 && !held) angle = mix(angle, Math.round(angle / TAU) * TAU, 1 - Math.exp(-5 * dt));
    }
    // Things to point at mustn't slide away from the pointer, and words to read
    // should stay square to the reader.
    const lean = (1 - presence('agents') * 0.8) * (1 - spelling * 0.88);
    const turn = still || held ? 0 : 1 - Math.exp(-5 * dt);
    points.rotation.y = angle + mix(points.rotation.y - angle, look.x * 0.4 * lean, turn);
    points.rotation.x = mix(points.rotation.x, -look.y * 0.28 * lean, turn);

    const root = input.root();
    if (root) {
      points.updateMatrixWorld();
      scenes.update({ root, group: points, camera, dt, still, presence });
    }

    if (Math.round(progress) !== showing) {
      showing = Math.round(progress);
      if (!still && !input.intro && clock - tornAt > TEAR_GAP) tornAt = clock;
    }
    const torn = (clock - tornAt) / TEAR_SECONDS;
    const glow = uniforms.uGlow.value;
    finish.render(scene, camera, {
      bloom: QUALITY[quality].bloom ? glow * 0.6 : 0,
      vignette: glow * 0.55,
      tear: torn < 1 ? (1 - torn) ** 2 : 0,
      seed: still ? 1 : Math.floor(clock * 20) % 997,
    });
  };
  uniforms.uInk.value.copy(looks[Math.round(progress)].ink);
  uniforms.uAccent.value.copy(looks[Math.round(progress)].accent);
  frame = requestAnimationFrame(draw);

  window.addEventListener('resize', resize);
  if (!still) {
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
  }

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
    scenes.dispose();
    finish.dispose();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  };
}
