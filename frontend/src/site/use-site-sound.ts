import { useEffect } from 'react';
import { hoverNote, playMovement, playScroll, setSound, startSoundOnGesture, thump } from '@/lib/soundtrack';

/**
 * Sound for everything the visitor does inside `.site`, starting at their first
 * click. `movement` adds sound for moving the cursor and scrolling: scrolling
 * plays notes, or a texture that runs backwards on the way up. `autoStart` false
 * leaves starting to the page's own sound controls, and 'click' ignores keys.
 */
export function useSiteSound(
  movement = true,
  autoStart: boolean | 'click' = true,
  scrolling: 'notes' | 'texture' = 'notes'
) {
  useEffect(() => {
    const stopWaiting = autoStart
      ? startSoundOnGesture(autoStart === 'click' ? ['pointerup'] : undefined)
      : undefined;
    let last: Element | null = null;
    const onOver = (event: PointerEvent) => {
      const target = (event.target as Element).closest('.site a, .site button');
      if (target && target !== last && event.pointerType === 'mouse') {
        const item = target.closest('li') ?? target;
        const index = Array.from(item.parentElement?.children ?? []).indexOf(item);
        hoverNote(index, (event.clientX / window.innerWidth) * 1.4 - 0.7);
      }
      last = target;
    };
    const onDown = (event: PointerEvent) => {
      if ((event.target as Element).closest('.site')) thump();
    };
    let from: { x: number; y: number } | null = null;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const { clientX: x, clientY: y } = event;
      if (from) {
        // Higher on the screen is higher in pitch.
        const pan = (x / window.innerWidth) * 1.4 - 0.7;
        playMovement('pointer', Math.hypot(x - from.x, y - from.y), 1 - y / window.innerHeight, pan);
      }
      from = { x, y };
    };
    let scrolled = window.scrollY;
    let scrolledAt = performance.now();
    const onScroll = () => {
      const distance = window.scrollY - scrolled;
      scrolled = window.scrollY;
      const now = performance.now();
      const seconds = (now - scrolledAt) / 1000;
      scrolledAt = now;
      if (scrolling === 'texture') {
        playScroll(distance, seconds);
        return;
      }
      // The scale climbs and falls as each screenful goes by.
      const wave = 0.5 - Math.cos((scrolled / window.innerHeight) * Math.PI) / 2;
      playMovement('scroll', Math.abs(distance), wave, Math.sin(scrolled / 900) * 0.6);
    };
    if (movement) {
      document.addEventListener('pointermove', onMove);
      window.addEventListener('scroll', onScroll, { passive: true });
    }
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerdown', onDown);
    return () => {
      stopWaiting?.();
      document.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown);
      setSound(false);
    };
  }, [movement, autoStart, scrolling]);
}
