import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { chooseSound, setSound, soundDeclined, useSound, whoosh } from '@/lib/soundtrack';

/**
 * Full-screen entry: a cloud of particles assembles into the name, then bursts
 * apart to uncover the portfolio, which is already mounted underneath.
 */

const WORD = 'shubham';
const TONES = {
  night: { ground: '#030712', colors: ['#e8ecff', '#8fb4ff', '#b79bff', '#7fe3f2'], glow: 'rgba(79,140,255,0.10)' },
  black: { ground: '#08080b', colors: ['#f4f1e8', '#f4f1e8', '#d8d2c4', '#ff6a40'], glow: 'rgba(244,241,232,0.05)' },
  blueprint: { ground: '#1546c8', colors: ['#ffffff', '#ffffff', '#dbe6ff', '#a9c4ff'], glow: 'rgba(79,140,255,0.10)' },
};
const EXIT_MS = 1000;
/** The sound pop-up waits until the name has formed. */
const ASK_AFTER_MS = 1800;
const SEEN_KEY = 'intro-seen';

/** Once per tab, and never in the way of deep links or reduced motion. */
export function shouldShowIntro() {
  if (window.location.hash) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    return sessionStorage.getItem(SEEN_KEY) === null;
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Storage blocked: the intro simply shows again next load.
  }
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  /** Seconds before it starts heading for the word. */
  delay: number;
  size: number;
  alpha: number;
  /** Dust never joins the word; it just drifts. */
  dust: boolean;
}

/** Points inside the rendered word, in CSS pixels. */
function sampleWord(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  const font = (size: number) => `700 ${size}px Inter, system-ui, sans-serif`;
  ctx.font = font(100);
  const wanted = Math.min(width * 0.8, 620);
  ctx.font = font((100 * wanted) / ctx.measureText(WORD).width);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(WORD, width / 2, height * 0.34);

  const { data } = ctx.getImageData(0, 0, width, height);
  const points: Array<[number, number]> = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] > 128) points.push([x, y]);
    }
  }
  return points;
}

/** Rough bell curve in -1..1. */
const spread = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;

function createParticles(width: number, height: number): Particle[] {
  const points = sampleWord(width, height);
  const dustCount = width < 768 ? 120 : 260;
  const wordCount = points.length ? (width < 768 ? 2600 : 6500) : 0;

  return Array.from({ length: wordCount + dustCount }, (_, i) => {
    const dust = i >= wordCount;
    const [tx, ty] = dust ? [0, 0] : points[Math.floor(Math.random() * points.length)];
    return {
      x: dust ? Math.random() * width : width / 2 + spread() * width * 0.5,
      y: dust ? Math.random() * height : height * 0.34 + spread() * height * 0.45,
      vx: (Math.random() - 0.5) * 16,
      vy: (Math.random() - 0.5) * 16,
      tx: tx + Math.random() * 2,
      ty: ty + Math.random() * 2,
      delay: 0.5 + Math.random() * 1.1,
      size: dust ? 1 + Math.random() * 2 : 0.8 + Math.random() * 0.9,
      alpha: dust ? 0.15 + Math.random() * 0.2 : 0.55 + Math.random() * 0.45,
      dust,
    };
  });
}

interface SignalIntroProps {
  /** The exit animation has finished and the intro can be unmounted. */
  onDone: () => void;
  /** The visitor chose to enter; the page behind is about to be uncovered. */
  onEnter?: () => void;
  /** Matches the page it opens on to. */
  tone?: keyof typeof TONES;
  /**
   * Replaces "Enter" and the sound pop-up with one button for each answer.
   * `preferred` is the one they chose last time.
   */
  choice?: { preferred: boolean; onChoose: (sound: boolean) => void };
}

const SignalIntro = ({ onDone, onEnter, tone = 'night', choice }: SignalIntroProps) => {
  const { ground, colors, glow } = TONES[tone];
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leavingRef = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [ask, setAsk] = useState<'waiting' | 'asking' | 'answered'>('waiting');
  const soundOn = useSound();

  useEffect(() => {
    const timer = window.setTimeout(() => setAsk('asking'), ASK_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const answer = (on: boolean) => {
    setAsk('answered');
    chooseSound(on);
  };

  const enter = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    whoosh(1.4);
    markSeen();
    setLeaving(true);
    onEnter?.();
  }, [onEnter]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onDone, EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, onDone]);

  // Scrolling or Escape means "let me in", so neither should feel blocked.
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') enter();
    };
    window.addEventListener('wheel', enter, { passive: true });
    window.addEventListener('touchmove', enter, { passive: true });
    window.addEventListener('keydown', onKey);

    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('wheel', enter);
      window.removeEventListener('touchmove', enter);
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [enter]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let frame = 0;
    let last = 0;
    let elapsed = 0;
    let burst = false;
    let cancelled = false;
    const pointer = { x: -9999, y: -9999 };

    const setup = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createParticles(width, height);
      elapsed = 0;
    };

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      elapsed += dt;

      if (leavingRef.current && !burst) {
        burst = true;
        for (const p of particles) {
          const dx = p.x - width / 2;
          const dy = p.y - height * 0.34;
          const distance = Math.hypot(dx, dy) || 1;
          const force = 350 + Math.random() * 900;
          p.vx = (dx / distance) * force + (Math.random() - 0.5) * 300;
          p.vy = (dy / distance) * force + (Math.random() - 0.5) * 300;
        }
      }

      const damping = Math.exp(-7 * dt);
      for (const p of particles) {
        if (!burst && !p.dust && elapsed > p.delay) {
          p.vx = (p.vx + (p.tx - p.x) * 34 * dt) * damping;
          p.vy = (p.vy + (p.ty - p.y) * 34 * dt) * damping;

          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 80 && distance > 0) {
            const push = (1 - distance / 80) * 2600 * dt;
            p.vx += (dx / distance) * push;
            p.vy += (dy / distance) * push;
          }
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.dust && !burst) {
          p.x = (p.x + width) % width;
          p.y = (p.y + height) % height;
        }
      }

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      const step = colors.length;
      colors.forEach((color, offset) => {
        ctx.fillStyle = color;
        for (let i = offset; i < particles.length; i += step) {
          const p = particles[i];
          ctx.globalAlpha = p.alpha;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        }
      });
      frame = requestAnimationFrame(draw);
    };

    const onPointer = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };
    // Mobile URL bars change only the height; rebuilding then would restart it.
    const onResize = () => {
      if (window.innerWidth !== width && !leavingRef.current) setup();
    };

    // Sample with the real webfont, but don't wait long for a slow network.
    const fontReady = document.fonts?.load('700 100px Inter', WORD) ?? Promise.resolve();
    const timeout = new Promise((resolve) => window.setTimeout(resolve, 800));
    void Promise.race([fontReady, timeout])
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        setup();
        last = performance.now();
        frame = requestAnimationFrame(draw);
        window.addEventListener('pointermove', onPointer);
        window.addEventListener('resize', onResize);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', onResize);
    };
  }, [colors]);

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Shubham Chougale's portfolio"
      tabIndex={-1}
      onClick={() => {
        // With two answers on offer, a click elsewhere isn't one of them.
        if (choice) return;
        // A click is the first moment a browser lets us play anything.
        if (!soundDeclined()) setSound(true);
        enter();
      }}
      className={`fixed inset-0 z-[100] outline-none transition-opacity ease-in ${
        leaving ? 'opacity-0 pointer-events-none' : ''
      } ${choice ? '' : 'cursor-pointer'}`}
      style={{ transitionDuration: `${EXIT_MS}ms`, backgroundColor: ground }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            `radial-gradient(640px circle at 50% 34%, ${glow}, transparent 65%)`,
        }}
      />
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />

      <div
        className={`absolute inset-x-0 top-1/2 flex flex-col items-center gap-10 px-6 transition-opacity duration-300 ${
          leaving ? 'opacity-0' : ''
        }`}
      >
        <p className="font-mono text-xs text-white/75">
          incoming transmission
          <span aria-hidden="true" className="signal-caret">
            _
          </span>
        </p>
        {choice ? (
          <div className="flex flex-col gap-3 sm:flex-row" data-sound>
            {[true, false].map((sound) => (
              <button
                key={String(sound)}
                type="button"
                onClick={() => {
                  choice.onChoose(sound);
                  enter();
                }}
                className={`inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-full px-7 text-[17px] font-semibold transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                  sound === choice.preferred
                    ? 'bg-[#f4f1e8] text-[#08080b]'
                    : 'text-[#f4f1e8] ring-2 ring-inset ring-[#f4f1e8]'
                }`}
              >
                {sound ? <Volume2 size={19} aria-hidden="true" /> : <VolumeX size={19} aria-hidden="true" />}
                {sound ? 'Enter with sound' : 'Enter in silence'}
              </button>
            ))}
          </div>
        ) : (
          // No handler of its own: the click bubbles to the root, which enters.
          <button
            type="button"
            className="signal-glitch rounded px-6 py-3 text-lg font-medium text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/60"
          >
            Enter
          </button>
        )}
      </div>

      {/* Clicks in here are about sound, so they must not also enter the site. */}
      <div
        role="group"
        aria-label="Sound"
        data-sound
        onClick={(event) => event.stopPropagation()}
        className={`absolute bottom-6 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 cursor-default transition-opacity duration-300 ${
          leaving ? 'opacity-0' : ''
        }`}
      >
        {!choice && ask === 'asking' && (
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 rounded-2xl border border-white/15 bg-[#0d1424] p-3 pl-5 shadow-2xl duration-500 animate-in fade-in slide-in-from-bottom-6">
            <p className="flex items-center gap-3 text-[15px] text-white">
              <Volume2 size={18} aria-hidden="true" />
              This site plays sound when you enter.
            </p>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => answer(true)}
                className="min-h-11 rounded-xl bg-white px-4 text-[15px] font-semibold text-[#030712] transition-colors hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Play now
              </button>
              <button
                type="button"
                onClick={() => answer(false)}
                className="min-h-11 rounded-xl px-4 text-[15px] text-slate-300 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                Keep it silent
              </button>
            </div>
          </div>
        )}
        {ask === 'answered' && (
          <button
            type="button"
            autoFocus
            onClick={() => answer(!soundOn)}
            className="flex min-h-11 items-center gap-2.5 rounded-full px-4 text-[15px] text-slate-300 outline-none transition-colors duration-300 animate-in fade-in hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          >
            {soundOn ? (
              <Volume2 size={17} aria-hidden="true" />
            ) : (
              <VolumeX size={17} aria-hidden="true" />
            )}
            {soundOn ? 'Sound is on' : 'Sound is off'}
          </button>
        )}
      </div>
    </div>
  );
};

export default SignalIntro;
