import { useEffect, useRef } from 'react';

const NOISE = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Milliseconds between letters, and before the first. */
const EACH = 26;
const PAUSE = 250;

/**
 * A label that resolves letter by letter the first time it is seen. The real
 * text is always in the page, for selecting and for screen readers; the noise is
 * a separate layer on top that is gone once it has finished.
 */
const Decode = ({ text }: { text: string }) => {
  const realRef = useRef<HTMLSpanElement>(null);
  const noiseRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const real = realRef.current;
    const noise = noiseRef.current;
    if (!real || !noise || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let frame = 0;
    let start = 0;
    const finish = () => {
      noise.textContent = '';
      real.style.opacity = '';
    };
    const step = (now: number) => {
      start ||= now + PAUSE;
      const settled = Math.floor((now - start) / EACH);
      if (settled >= text.length) {
        finish();
        return;
      }
      const ahead = Array.from(text.slice(Math.max(settled, 0), Math.max(settled, 0) + 5), (letter) =>
        letter === ' ' ? ' ' : NOISE[Math.floor(Math.random() * NOISE.length)]
      );
      if (settled >= 0) noise.textContent = text.slice(0, settled) + ahead.join('');
      frame = requestAnimationFrame(step);
    };

    real.style.opacity = '0';
    const watcher = new IntersectionObserver(
      ([entry]) => {
        // Pinned labels can be on screen while their story is still faded out.
        if (!entry.isIntersecting || real.closest('[data-away]')) return;
        watcher.disconnect();
        window.clearInterval(again);
        frame = requestAnimationFrame(step);
      },
      { threshold: 0.5 }
    );
    watcher.observe(real);
    // Fading in moves nothing, so the observer has to be asked again.
    const again = window.setInterval(() => {
      watcher.unobserve(real);
      watcher.observe(real);
    }, 300);
    return () => {
      watcher.disconnect();
      window.clearInterval(again);
      cancelAnimationFrame(frame);
      finish();
    };
  }, [text]);

  return (
    <span className="awake-decode">
      <span ref={realRef}>{text}</span>
      <span ref={noiseRef} aria-hidden="true" />
    </span>
  );
};

export default Decode;
