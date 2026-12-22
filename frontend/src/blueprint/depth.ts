/**
 * The camera. Scrolling moves it forward through the page: each scene starts
 * small and out of focus, sharpens as the camera arrives, then swells and blurs
 * as it passes through. Ordinary sections come into focus as they rise.
 *
 * Markup it looks for:
 *   [data-scene]  a tall section with a sticky pane; neighbours overlap by OVERLAP
 *   [data-layer]  something inside a scene, at a depth: positive sits further away
 *   [data-focus]  something in an ordinary section
 *
 * All styling is inline, so without JavaScript or motion the page is simply sharp.
 */

/** Screens over which one scene hands over to the next. Matches blueprint.css. */
const OVERLAP = 0.8;

const clamp = (n: number) => Math.min(Math.max(n, 0), 1);
const ramp = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};

interface Layer {
  node: HTMLElement;
  depth: number;
}
interface Scene {
  node: HTMLElement;
  layers: Layer[];
  top: number;
  height: number;
}
interface Riser {
  node: HTMLElement;
  top: number;
  /** Already sharp, so there is nothing to write. */
  settled: boolean;
}
interface Mark {
  x: number;
  y: number;
  z: number;
  cross: boolean;
}

function softDot() {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext('2d');
  if (ctx) {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.55, 'rgba(255,255,255,0.7)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
  }
  return sprite;
}

export function createDepth(root: HTMLElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  const sprite = softDot();
  const scenes: Scene[] = Array.from(root.querySelectorAll<HTMLElement>('[data-scene]'), (node) => ({
    node,
    layers: Array.from(node.querySelectorAll<HTMLElement>('[data-layer]'), (layer) => ({
      node: layer,
      depth: Number(layer.dataset.layer),
    })),
    top: 0,
    height: 0,
  }));
  let risers: Riser[] = [];
  const marks: Mark[] = Array.from({ length: window.innerWidth < 768 ? 45 : 90 }, () => ({
    x: Math.random() * 2 - 1,
    y: Math.random() * 2 - 1,
    z: Math.random(),
    cross: Math.random() < 0.45,
  }));

  let width = 0;
  let height = 0;
  let camera = window.scrollY;
  let frame = 0;
  let last = performance.now();
  let drift = 0;

  const measure = () => {
    const pixels = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    if (canvas.width !== Math.round(width * pixels) || canvas.height !== Math.round(height * pixels)) {
      canvas.width = Math.round(width * pixels);
      canvas.height = Math.round(height * pixels);
    }
    ctx?.setTransform(pixels, 0, 0, pixels, 0, 0);
    for (const scene of scenes) {
      const rect = scene.node.getBoundingClientRect();
      scene.top = rect.top + window.scrollY;
      scene.height = rect.height;
    }
    risers = Array.from(root.querySelectorAll<HTMLElement>('[data-focus]'), (node) => {
      // Clear our own scaling first or it would skew the measurement.
      node.style.transform = '';
      return { node, top: node.getBoundingClientRect().top + window.scrollY, settled: false };
    });
  };

  const lens = (node: HTMLElement, scale: number, blur: number, opacity: number) => {
    const { style } = node;
    style.transform = Math.abs(scale - 1) > 0.001 ? `scale(${scale.toFixed(4)})` : '';
    style.filter = blur > 0.25 ? `blur(${blur.toFixed(1)}px)` : '';
    style.opacity = opacity < 0.999 ? opacity.toFixed(3) : '';
  };

  const placeScenes = () => {
    scenes.forEach((scene, index) => {
      const enter = index === 0 ? 1 : (camera - scene.top) / (height * OVERLAP);
      const leaveFrom = scene.top + scene.height - height * (1 + OVERLAP);
      const leave = (camera - leaveFrom) / (height * OVERLAP);
      const away = enter <= 0 || leave >= 1;
      scene.node.dataset.away = String(away);
      scene.node.dataset.live = String(enter > 0.75 && leave < 0.25);
      if (away) return;

      for (const { node, depth } of scene.layers) {
        // Deeper layers reach focus later and are passed later.
        const e = clamp(enter * (1 + Math.max(depth, 0)) - Math.max(depth, 0));
        const l = clamp(leave * (1 - depth * 0.35));
        const near = 1 - (1 - e) ** 2;
        lens(
          node,
          l > 0 ? 1 / (1 - Math.min(l, 0.9) * 0.78) : 0.55 + 0.45 * near,
          l > 0 ? 30 * l : 20 * (1 - e) ** 1.4,
          ramp(0.2, 0.75, e) * (1 - ramp(0.1, 0.62, l))
        );
      }
      if (index > 0) scene.node.style.setProperty('--draw', ramp(0.45, 1, enter).toFixed(3));
    });
  };

  const raise = () => {
    for (const riser of risers) {
      const e = clamp((camera + height * 1.04 - riser.top) / (height * 0.34));
      if (e === 1 && riser.settled) continue;
      riser.settled = e === 1;
      lens(riser.node, 0.9 + 0.1 * e, 14 * (1 - e) ** 1.3, ramp(0, 0.7, e));
    }
  };

  const field = () => {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const cx = width / 2;
    const cy = height / 2;

    // Graph paper that never runs out: each grid fades as the next size replaces it.
    const zoom = (((camera / (height * 1.5)) % 1) + 1) % 1;
    for (const [size, alpha] of [
      [32 * 2 ** zoom, 0.13 * (1 - zoom)],
      [64 * 2 ** zoom, 0.13],
    ]) {
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = cx % size; x < width; x += size) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = cy % size; y < height; y += size) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    }

    // Survey marks drifting past, sharp only where the lens is focused.
    ctx.strokeStyle = '#fff';
    for (const mark of marks) {
      const z = (((mark.z - camera / (height * 5) - drift) % 1) + 1) % 1;
      const reach = 0.35 / (z + 0.08);
      const x = cx + mark.x * width * reach;
      const y = cy + mark.y * height * reach;
      const defocus = Math.abs(reach - 0.8);
      const radius = 1.6 * reach + defocus * 13;
      if (x < -radius || y < -radius || x > width + radius || y > height + radius) continue;
      const fade = Math.min((1 - z) * 4, 1) * Math.min(z * 12, 1);
      if (mark.cross && defocus < 0.16) {
        ctx.globalAlpha = 0.45 * fade;
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
      } else {
        ctx.globalAlpha = (0.5 * fade) / (1 + defocus * 3.2);
        ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
      }
    }
    ctx.globalAlpha = 1;
  };

  const step = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    drift += dt * 0.012;
    // The camera has weight, so it glides to where the scroll already is.
    camera += (window.scrollY - camera) * (1 - Math.exp(-9 * dt));
    if (Math.abs(window.scrollY - camera) < 0.3) camera = window.scrollY;
    placeScenes();
    raise();
    field();
    frame = requestAnimationFrame(step);
  };

  // Filtering the project list, or fonts arriving, moves everything below.
  const watcher = new ResizeObserver(measure);
  watcher.observe(root);
  window.addEventListener('resize', measure);
  measure();
  frame = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(frame);
    watcher.disconnect();
    window.removeEventListener('resize', measure);
  };
}
