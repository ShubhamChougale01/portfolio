import { useEffect, useRef } from 'react';

const INK_SECONDS = 1.6;

/** A photograph printed as newspaper dots, inked from the top down on first sight. */
const Halftone = ({ src, alt }: { src: string; alt: string }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pixels: ImageData | undefined;
    let frame = 0;
    let inked = still ? 1 : 0;

    const print = () => {
      if (!pixels) return;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = width * density;
      canvas.height = height * density;
      ctx.scale(density, density);
      ctx.fillStyle = '#111';

      // Cover the canvas, keeping the face in frame.
      const zoom = Math.max(width / pixels.width, height / pixels.height);
      const left = (pixels.width - width / zoom) / 2;
      const top = (pixels.height - height / zoom) * 0.25;
      const gap = Math.max(3.4, width / 120);
      const reach = Math.ceil(Math.hypot(width, height) / gap);
      const turn = Math.SQRT1_2;
      ctx.beginPath();
      for (let row = -reach; row < reach; row += 1) {
        for (let column = -reach; column < reach; column += 1) {
          const x = (column - row) * gap * turn;
          const y = (column + row) * gap * turn;
          if (x < 0 || y < 0 || x > width || y > height) continue;
          const px = Math.min(pixels.width - 1, Math.floor(left + x / zoom));
          const py = Math.min(pixels.height - 1, Math.floor(top + y / zoom));
          const i = (py * pixels.width + px) * 4;
          const light = (pixels.data[i] * 0.3 + pixels.data[i + 1] * 0.59 + pixels.data[i + 2] * 0.11) / 255;
          const wet = Math.min(Math.max(inked * 1.5 - (y / height) * 0.5, 0), 1);
          const radius = Math.sqrt(1 - light) * gap * 0.72 * wet;
          if (radius < 0.3) continue;
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    };

    const ink = () => {
      const start = performance.now();
      const step = (now: number) => {
        inked = Math.min((now - start) / 1000 / INK_SECONDS, 1);
        print();
        if (inked < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const image = new Image();
    image.onload = () => {
      const copy = document.createElement('canvas');
      copy.width = image.width;
      copy.height = image.height;
      const reader = copy.getContext('2d');
      if (!reader) return;
      reader.drawImage(image, 0, 0);
      pixels = reader.getImageData(0, 0, copy.width, copy.height);
      if (still) print();
      else ink();
    };
    image.src = src;

    const watcher = new ResizeObserver(print);
    watcher.observe(canvas);
    return () => {
      image.onload = null;
      cancelAnimationFrame(frame);
      watcher.disconnect();
    };
  }, [src]);

  return <canvas ref={ref} role="img" aria-label={alt} />;
};

export default Halftone;
