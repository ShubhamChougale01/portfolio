import { useEffect, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { MESSAGES, NAME } from './intro-lines';

interface EntryProps {
  /** The answer they gave last time, shown as the main button. */
  preferred: boolean;
  /** They have answered and the swarm is telling the story. */
  playing: boolean;
  /** No swarm to spell the name, so it has to be written. */
  plain: boolean;
  onChoose: (sound: boolean) => void;
  onSkip: () => void;
}

/** Scroll this far, in pixels, and we take it as "let me in". */
const IMPATIENT = 160;

/** The controls over the intro. The swarm behind draws everything else. */
const Entry = ({ preferred, playing, plain, onChoose, onSkip }: EntryProps) => {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    let scrolled = 0;
    let touchedAt = 0;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onSkip();
    };
    const onWheel = (event: WheelEvent) => {
      scrolled += Math.abs(event.deltaY);
      if (scrolled > IMPATIENT) onSkip();
    };
    const onTouchStart = (event: TouchEvent) => {
      touchedAt = event.touches[0].clientY;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (Math.abs(event.touches[0].clientY - touchedAt) > IMPATIENT / 2) onSkip();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, [onSkip]);

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Welcome to ${NAME}’s portfolio`}
      tabIndex={-1}
      className="awake-entry"
      data-sound
    >
      {plain && <p className="awake-entry-name">{NAME}</p>}
      {/* The same words the particles spell, for anyone who can't see them. */}
      <p className="sr-only">{MESSAGES.map(({ wide }) => wide.join(' ')).join(' ')}</p>
      <div className="awake-entry-choices" data-gone={playing} ref={(node) => node?.toggleAttribute('inert', playing)}>
        {[true, false].map((sound) => (
          <button
            key={String(sound)}
            type="button"
            className={sound === preferred ? 'site-button' : 'site-button site-button-quiet'}
            onClick={() => onChoose(sound)}
          >
            {sound ? <Volume2 size={19} aria-hidden="true" /> : <VolumeX size={19} aria-hidden="true" />}
            {sound ? 'Enter with sound' : 'Enter in silence'}
          </button>
        ))}
      </div>
      <button type="button" className="awake-skip" onClick={onSkip}>
        Skip intro
      </button>
    </div>
  );
};

export default Entry;
