import { useSyncExternalStore } from 'react';

/**
 * The site's sound: an endless ambient piece composed as it plays, plus small
 * responses to the visitor. Everything is synthesised, so there are no audio
 * files to download or license.
 *
 * Nothing is created until sound is switched on, which has to happen inside a
 * click or key press: browsers keep audio suspended until then.
 */

/** How the music is arranged for a part of the site. */
export interface Mood {
  /** Low-pass cutoff in Hz: low is muffled and distant, high is open. */
  open: number;
  /** Chance of a melody note on each half-beat, 0..1. */
  melody: number;
  /** Loudness of the heartbeat, 0..1. */
  pulse: number;
}

const MUFFLED: Mood = { open: 420, melody: 0.12, pulse: 0 };

const STEP = 60 / 72 / 2; // half a beat at 72 bpm
const STEPS_PER_CHORD = 16;
/** A minor 9, F major 9, C major 9, E minor 7, as MIDI notes; the first is the bass. */
const CHORDS = [
  [33, 57, 60, 64, 71],
  [29, 57, 60, 64, 67],
  [36, 55, 59, 62, 64],
  [28, 55, 59, 62, 66],
];
/** A minor pentatonic: any two of these sound right together, over any chord. */
const SCALE = [69, 72, 74, 76, 79, 81, 84, 86, 88, 91];
const LOUDNESS = 1.1;
const PREFERENCE = 'sound';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

interface Rig {
  ctx: AudioContext;
  master: GainNode;
  /** Music passes through here, so moods can muffle it without dulling effects. */
  tone: BiquadFilterNode;
  effects: GainNode;
  /** An always-running hush of air, silent until something moves. */
  air: { level: GainNode; band: BiquadFilterNode; pan: StereoPannerNode };
  noise: AudioBuffer;
  analyser: AnalyserNode;
  wave: Uint8Array<ArrayBuffer>;
}

let rig: Rig | null = null;
let on = false;
let mood = MUFFLED;
let step = 0;
let nextStepAt = 0;
let clock = 0;
let sleep = 0;
const listeners = new Set<() => void>();

function noiseBuffer(ctx: AudioContext, seconds: number, shape: (t: number) => number) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * shape(i / length);
  }
  return buffer;
}

function buildRig(): Rig {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  // Catches the rare moment when everything lands at once.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 8;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  master.connect(limiter).connect(analyser).connect(ctx.destination);

  const hall = ctx.createConvolver();
  hall.buffer = noiseBuffer(ctx, 3.4, (t) => (1 - t) ** 3);
  const hallLevel = ctx.createGain();
  hallLevel.gain.value = 0.5;
  hall.connect(hallLevel).connect(master);

  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = mood.open;
  tone.Q.value = 0.7;
  tone.connect(master);
  tone.connect(hall);

  const effects = ctx.createGain();
  effects.connect(master);
  effects.connect(hall);

  const noise = noiseBuffer(ctx, 2, () => 1);
  const airSource = ctx.createBufferSource();
  airSource.buffer = noise;
  airSource.loop = true;
  const air = {
    band: ctx.createBiquadFilter(),
    level: ctx.createGain(),
    pan: ctx.createStereoPanner(),
  };
  air.band.type = 'bandpass';
  air.band.Q.value = 1.6;
  air.level.gain.value = 0;
  airSource.connect(air.band).connect(air.level).connect(air.pan).connect(effects);
  airSource.start();

  return {
    ctx,
    master,
    tone,
    effects,
    noise,
    air,
    analyser,
    wave: new Uint8Array(analyser.fftSize),
  };
}

interface Note {
  frequency: number;
  at: number;
  peak: number;
  attack: number;
  length: number;
  type?: OscillatorType;
  detune?: number;
  pan?: number;
  /** Stay at full level until this many seconds in, for chords rather than plucks. */
  hold?: number;
  /** Glide to this frequency over the first tenth of a second. */
  drop?: number;
}

function playNote({ ctx }: Rig, out: AudioNode, note: Note) {
  const { frequency, at, peak, attack, length, type = 'sine', detune = 0, pan = 0, drop, hold } = note;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const panner = ctx.createStereoPanner();
  osc.type = type;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(frequency, at);
  if (drop) osc.frequency.exponentialRampToValueAtTime(drop, at + 0.1);
  panner.pan.value = pan;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  if (hold) gain.gain.setValueAtTime(peak, at + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(panner).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

function bell(r: Rig, out: AudioNode, midi: number, at: number, peak: number, pan = 0) {
  playNote(r, out, { frequency: hz(midi), at, peak, attack: 0.006, length: 1.3, pan });
  playNote(r, out, { frequency: hz(midi) * 2.005, at, peak: peak * 0.3, attack: 0.004, length: 0.4, type: 'triangle', pan });
}

function playStep(r: Rig, at: number) {
  const beat = step % STEPS_PER_CHORD;
  const [bass, ...voices] = CHORDS[Math.floor(step / STEPS_PER_CHORD) % CHORDS.length];

  if (beat === 0) {
    // Chords overlap, so one melts into the next.
    const hold = STEP * STEPS_PER_CHORD;
    const length = hold + 4;
    voices.forEach((midi, i) => {
      for (const detune of [-6, 6]) {
        playNote(r, r.tone, {
          frequency: hz(midi), at, peak: 0.035, attack: 2.4, hold, length, type: 'sawtooth', detune,
          pan: (i / (voices.length - 1) - 0.5) * 1.2,
        });
      }
    });
    playNote(r, r.tone, { frequency: hz(bass + 12), at, peak: 0.13, attack: 1.2, hold, length });
  }
  if (mood.pulse > 0 && beat % 4 === 0) {
    playNote(r, r.master, { frequency: 105, drop: 46, at, peak: 0.3 * mood.pulse, attack: 0.008, length: 0.4 });
  }
  if (Math.random() < mood.melody) {
    // The echo is written in as quieter repeats.
    const midi = pick(SCALE.slice(0, 7));
    const pan = Math.random() * 1.4 - 0.7;
    [0.07, 0.03, 0.013].forEach((peak, i) => bell(r, r.tone, midi, at + i * STEP * 1.5, peak, i % 2 ? -pan : pan));
  }
  step += 1;
}

function tick() {
  if (!rig) return;
  while (nextStepAt < rig.ctx.currentTime + 0.5) {
    playStep(rig, nextStepAt);
    nextStepAt += STEP;
  }
}

function run(r: Rig) {
  window.clearTimeout(sleep);
  void r.ctx.resume();
  if (!clock) {
    nextStepAt = Math.max(nextStepAt, r.ctx.currentTime + 0.08);
    clock = window.setInterval(tick, 150);
    tick();
  }
}

function rest(r: Rig) {
  window.clearInterval(clock);
  clock = 0;
  void r.ctx.suspend();
}

function remember(value: boolean) {
  try {
    sessionStorage.setItem(PREFERENCE, value ? 'on' : 'off');
  } catch {
    // Storage blocked: sound just starts off on the next page load.
  }
}

/** Turning on must happen inside a click or key press. */
export function setSound(next: boolean, fadeSeconds = next ? 0.8 : 0.6) {
  if (next === on || (next && typeof AudioContext === 'undefined')) return;
  on = next;
  if (next) rig ??= buildRig();
  if (rig) {
    const { ctx, master } = rig;
    if (next) run(rig);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(next ? LOUDNESS : 0, ctx.currentTime, fadeSeconds / 4);
    const silent = rig;
    if (!next) sleep = window.setTimeout(() => rest(silent), fadeSeconds * 1000 + 400);
  }
  listeners.forEach((listener) => listener());
}

/** The visitor's own choice, kept for the rest of the visit. */
export function chooseSound(next: boolean) {
  remember(next);
  setSound(next);
}

export function useSound() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => on
  );
}

/** Only an explicit "no" counts; someone who never answered gets the sound. */
export function soundDeclined() {
  try {
    return sessionStorage.getItem(PREFERENCE) === 'off';
  } catch {
    return false;
  }
}

/** Start at the first click, tap or key press, the earliest a browser allows. */
export function startSoundOnGesture(gestures = ['pointerup', 'keydown']) {
  const controller = new AbortController();
  const begin = (event: Event) => {
    // Sound controls speak for themselves; don't fight their own click.
    if ((event.target as Element | null)?.closest?.('[data-sound]')) return;
    controller.abort();
    if (!soundDeclined()) setSound(true);
  };
  for (const type of gestures) {
    window.addEventListener(type, begin, { signal: controller.signal });
  }
  return () => controller.abort();
}

/** Drop whatever the filter was going to do, and carry on from where it is. */
function holdTone({ ctx, tone }: Rig) {
  const now = ctx.currentTime;
  const { value } = tone.frequency;
  tone.frequency.cancelScheduledValues(now);
  tone.frequency.setValueAtTime(value, now);
  return now;
}

export function setMood(next: Mood) {
  mood = next;
  if (rig) rig.tone.frequency.setTargetAtTime(next.open, holdTone(rig), 0.7);
}

/** Open or close the filter slowly and evenly, over a set time. */
export function glideTone(open: number, seconds: number) {
  if (rig) rig.tone.frequency.exponentialRampToValueAtTime(open, holdTone(rig) + seconds);
}

/**
 * A rush of air for big transitions. `direction` sends it left to right (1) or
 * right to left (-1); without one it picks.
 */
export function whoosh(strength = 1, direction?: 1 | -1) {
  if (!rig || !on) return;
  const { ctx, noise, effects } = rig;
  const now = ctx.currentTime;
  const source = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const panner = ctx.createStereoPanner();
  source.buffer = noise;
  band.type = 'bandpass';
  band.Q.value = 1.1;
  band.frequency.setValueAtTime(180, now);
  band.frequency.exponentialRampToValueAtTime(1900, now + 0.55);
  band.frequency.exponentialRampToValueAtTime(240, now + 1.5);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.2 * strength, now + 0.5);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
  const side = 0.7 * (direction ?? (Math.random() < 0.5 ? -1 : 1));
  panner.pan.setValueAtTime(-side, now);
  panner.pan.linearRampToValueAtTime(side, now + 1.4);
  source.connect(band).connect(gain).connect(panner).connect(effects);
  source.start(now);
  source.stop(now + 1.6);
}

let lastHover = 0;
/** A note for whatever is under the cursor; neighbours climb the scale. */
export function hoverNote(index: number, pan: number) {
  if (!rig || !on || performance.now() - lastHover < 60) return;
  lastHover = performance.now();
  bell(rig, rig.effects, SCALE[index % SCALE.length], rig.ctx.currentTime, 0.05, pan);
}

/** Pixels of travel between notes. */
const NOTE_EVERY = { pointer: 170, scroll: 260 };
const travelled = { pointer: 0, scroll: 0 };
let lastMoveNote = 0;

/**
 * Play the visitor's movement: air that rises with speed, and a note each time
 * they cover some ground. `place` (0..1) is where they are, low to high.
 */
export function playMovement(kind: 'pointer' | 'scroll', pixels: number, place: number, pan: number) {
  if (!rig || !on) return;
  const { ctx, air, effects } = rig;
  const now = ctx.currentTime;
  const speed = Math.min(pixels / 90, 1);

  air.band.frequency.setTargetAtTime(350 + speed * 1500, now, 0.08);
  air.pan.pan.setTargetAtTime(pan, now, 0.1);
  air.level.gain.cancelScheduledValues(now);
  air.level.gain.setTargetAtTime(speed * (kind === 'scroll' ? 0.16 : 0.09), now, 0.06);
  // Settles by itself when no further movement arrives.
  air.level.gain.setTargetAtTime(0, now + 0.12, 0.22);

  travelled[kind] += pixels;
  if (travelled[kind] < NOTE_EVERY[kind] || performance.now() - lastMoveNote < 90) return;
  travelled[kind] = 0;
  lastMoveNote = performance.now();
  const index = Math.round(Math.min(Math.max(place, 0), 1) * (SCALE.length - 1));
  bell(rig, effects, SCALE[index], now, kind === 'scroll' ? 0.06 : 0.045, pan);
}

/** Seconds of texture before it loops. */
const TEXTURE_SECONDS = 2.6;
interface Texture {
  forward: { source: AudioBufferSourceNode; level: GainNode };
  backward: { source: AudioBufferSourceNode; level: GainNode };
}
let texture: Texture | null = null;

/**
 * Hundreds of tiny plucks, each a sharp start and a fading tail. That lopsided
 * shape is what makes the reversed copy sound like time running backwards.
 */
function buildTexture({ ctx, effects }: Rig): Texture {
  const length = Math.floor(ctx.sampleRate * TEXTURE_SECONDS);
  const forward = ctx.createBuffer(2, length, ctx.sampleRate);
  const [left, right] = [forward.getChannelData(0), forward.getChannelData(1)];
  for (let grain = 0; grain < 150; grain++) {
    const start = Math.floor(Math.random() * length);
    const tail = 0.03 + Math.random() * 0.13;
    const pitch = hz(pick(SCALE) - 12);
    const breath = Math.random();
    const loud = 0.1 + Math.random() * 0.25;
    const side = Math.random();
    let hush = 0;
    for (let i = 0; i < tail * 5 * ctx.sampleRate; i++) {
      const t = i / ctx.sampleRate;
      hush += (Math.random() * 2 - 1 - hush) * 0.25;
      const value =
        (Math.sin(t * pitch * Math.PI * 2) * (1 - breath) * 0.6 + hush * breath) *
        Math.min(t / 0.002, 1) * Math.exp(-t / tail) * loud;
      // Tails run past the end and back round to the start, so the loop has no seam.
      const at = (start + i) % length;
      left[at] += value * (1 - side);
      right[at] += value * side;
    }
  }
  const backward = ctx.createBuffer(2, length, ctx.sampleRate);
  backward.copyToChannel(left.slice().reverse(), 0);
  backward.copyToChannel(right.slice().reverse(), 1);

  const play = (buffer: AudioBuffer) => {
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    source.connect(level).connect(effects);
    source.start();
    return { source, level };
  };
  return { forward: play(forward), backward: play(backward) };
}

/** Scrolling, as a quiet texture: faster is fuller, and going back plays it in reverse. */
export function playScroll(pixels: number, seconds: number) {
  if (!rig || !on || pixels === 0) return;
  texture ??= buildTexture(rig);
  const now = rig.ctx.currentTime;
  const speed = Math.min(Math.abs(pixels) / Math.max(seconds, 0.008) / 3200, 1);
  for (const [{ source, level }, playing] of [
    [texture.forward, pixels > 0],
    [texture.backward, pixels < 0],
  ] as const) {
    source.playbackRate.setTargetAtTime(0.75 + speed * 0.7, now, 0.08);
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(playing ? 0.05 + speed * 0.3 : 0, now, 0.05);
    // Settles by itself when no further movement arrives.
    level.gain.setTargetAtTime(0, now + 0.12, 0.2);
  }
}

/** The sound of the shockwave. */
export function thump() {
  if (!rig || !on) return;
  playNote(rig, rig.effects, { frequency: 190, drop: 42, at: rig.ctx.currentTime, peak: 0.42, attack: 0.006, length: 0.75 });
}

/** Current loudness, 0..1, for visuals that move with the music. */
export function soundLevel() {
  if (!rig || !on) return 0;
  rig.analyser.getByteTimeDomainData(rig.wave);
  let sum = 0;
  for (const sample of rig.wave) sum += ((sample - 128) / 128) ** 2;
  return Math.min(Math.sqrt(sum / rig.wave.length) * 4, 1);
}

// A hidden tab goes quiet, and picks up where it left off.
document.addEventListener('visibilitychange', () => {
  if (!rig || !on) return;
  if (document.hidden) rest(rig);
  else run(rig);
});
