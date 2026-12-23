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

export function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Storage blocked: the intro simply shows again next load.
  }
}
