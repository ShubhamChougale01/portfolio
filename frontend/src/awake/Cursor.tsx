import { useEffect, useRef } from 'react';

/**
 * A bright core with a trail of particles in place of the system pointer. Over
 * anything clickable the trail opens into a slowly turning ring.
 *
 * Only for a real mouse, and only once it has moved, so there is never a moment
 * with no cursor at all. Text fields keep the normal text cursor.
 */

const TRAIL = 20;
const RING = 16;
const PRESSED_RING = 9;
/** Radians a second. */
const TURN = 0.9;
const TAU = Math.PI * 2;

const CLICKABLE = 'a[href], button, select, label, summary, [role="button"]';
const TYPING = 'textarea, input:not([type="button"], [type="submit"], [type="checkbox"], [type="radio"]), [contenteditable="true"]';
const HIDE_SYSTEM = 'awake-cursor';

interface Mote {
  x: number;
  y: number;
  /** How eagerly it follows, per second. Each is different, which makes the tail. */
  pull: number;
  size: number;
  restX: number;
  restY: number;
}

const settle = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

function run(canvas: HTMLCanvasElement, accent: { current: string }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => undefined;

  const motes: Mote[] = Array.from({ length: TRAIL }, (_, i) => {
    const angle = Math.random() * TAU;
    const reach = 2 + Math.random() * 5;
    return {
      x: 0,
      y: 0,
      pull: 30 * 0.89 ** i,
      size: 2 - (i / TRAIL) * 1.1,
      restX: Math.cos(angle) * reach,
      restY: Math.sin(angle) * reach,
    };
  });

  let x = 0;
  let y = 0;
  let seen = false;
  let visible = false;
  let over: 'page' | 'clickable' | 'typing' = 'page';
  let pressed = false;
  let radius = 0;
  let speed = 0;
  let angle = 0;
  /** 0 trailing, 1 in ring formation. */
  let ring = 0;
  let fade = 0;
  let frame = 0;
  let last = 0;

  const resize = () => {
    const pixels = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * pixels;
    canvas.height = window.innerHeight * pixels;
    ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
    wake();
  };

  /** The dark rim keeps it readable on cream and yellow; on black it disappears. */
  const dot = (px: number, py: number, size: number, color: string) => {
    ctx.fillStyle = 'rgba(8, 8, 11, 0.6)';
    ctx.beginPath();
    ctx.arc(px, py, size + 1.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, size, 0, TAU);
    ctx.fill();
  };

  const draw = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.04);
    last = now;
    const open = over === 'clickable';
    // Over the vision scene the scanner is the cursor.
    const shown = visible && over !== 'typing' && !document.documentElement.dataset.scanning;

    // A loose spring, so the ring overshoots a little when released.
    const target = open ? (pressed ? PRESSED_RING : RING) : 0;
    speed += ((target - radius) * 420 - speed * 20) * dt;
    radius += speed * dt;
    angle += TURN * dt;
    ring += ((open ? 1 : 0) - ring) * settle(14, dt);
    fade += ((shown ? 1 : 0) - fade) * settle(18, dt);

    let moving = 0;
    motes.forEach((mote, i) => {
      const slot = angle + (i / TRAIL) * TAU;
      const goalX = x + mote.restX * (1 - ring) + Math.cos(slot) * radius * ring;
      const goalY = y + mote.restY * (1 - ring) + Math.sin(slot) * radius * ring;
      // The ring has to keep up with the pointer; the tail doesn't.
      const ease = settle(mote.pull + (34 - mote.pull) * ring, dt);
      mote.x += (goalX - mote.x) * ease;
      mote.y += (goalY - mote.y) * ease;
      moving = Math.max(moving, Math.abs(goalX - mote.x), Math.abs(goalY - mote.y));
    });

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (fade > 0.01) {
      for (let i = TRAIL - 1; i >= 0; i--) {
        const mote = motes[i];
        const tail = 1 - (i / TRAIL) * 0.65;
        ctx.globalAlpha = fade * (tail + (1 - tail) * ring);
        dot(mote.x, mote.y, mote.size + (1.7 - mote.size) * ring, accent.current);
      }
      ctx.globalAlpha = fade;
      dot(x, y, pressed ? 2.4 : 3.4 - ring * 0.6, '#fff');
    }

    // Nothing left to animate until the next event.
    const resting = !open && ring < 0.01 && moving < 0.1 && Math.abs(fade - (shown ? 1 : 0)) < 0.01;
    frame = resting ? 0 : requestAnimationFrame(draw);
  };

  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  const vanish = () => {
    visible = false;
    wake();
  };
  const read = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    if (target.closest(TYPING)) over = 'typing';
    else {
      const hit = target.closest(CLICKABLE);
      over = hit && !hit.matches(':disabled') ? 'clickable' : 'page';
    }
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') {
      vanish();
      return;
    }
    x = event.clientX;
    y = event.clientY;
    if (!seen) {
      seen = true;
      document.documentElement.classList.add(HIDE_SYSTEM);
    }
    if (!visible) {
      for (const mote of motes) {
        mote.x = x;
        mote.y = y;
      }
    }
    visible = true;
    read(event.target);
    wake();
  };
  // Scrolling moves things under a still pointer, which only this event reports.
  const onOver = (event: PointerEvent) => {
    read(event.target);
    wake();
  };
  const onDown = () => {
    pressed = true;
    wake();
  };
  const onUp = () => {
    pressed = false;
    wake();
  };

  resize();
  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  window.addEventListener('resize', resize, options);
  window.addEventListener('pointermove', onMove, options);
  window.addEventListener('pointerover', onOver, options);
  window.addEventListener('pointerdown', onDown, options);
  for (const type of ['pointerup', 'pointercancel', 'dragend', 'blur']) {
    window.addEventListener(type, onUp, options);
  }
  document.documentElement.addEventListener('pointerleave', vanish, options);

  return () => {
    controller.abort();
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    document.documentElement.classList.remove(HIDE_SYSTEM);
  };
}

/** `accent` is the colour of the trail and ring. */
const Cursor = ({ accent }: { accent: string }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const color = useRef(accent);
  useEffect(() => {
    color.current = accent;
  }, [accent]);

  useEffect(() => {
    // Watched rather than read once: a mouse can be plugged in mid-visit.
    const suits = window.matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
    );
    let stop: (() => void) | undefined;
    const update = () => {
      stop?.();
      stop = suits.matches && canvasRef.current ? run(canvasRef.current, color) : undefined;
    };
    update();
    suits.addEventListener('change', update);
    return () => {
      suits.removeEventListener('change', update);
      stop?.();
    };
  }, []);

  return <canvas ref={canvasRef} className="awake-cursor-canvas" aria-hidden="true" />;
};

export default Cursor;
