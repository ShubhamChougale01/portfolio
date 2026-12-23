import { chooseSound } from '@/lib/soundtrack';

const KEY = 'awake-sound';

/** What they chose on an earlier visit, or null if they never have. */
export function rememberedSound(): boolean | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === null ? null : saved === 'on';
  } catch {
    return null;
  }
}

/** Must run inside a click or key press, or the browser keeps it silent. */
export function chooseAndRemember(sound: boolean) {
  try {
    localStorage.setItem(KEY, sound ? 'on' : 'off');
  } catch {
    // Storage blocked: they are simply asked again next time.
  }
  chooseSound(sound);
}
