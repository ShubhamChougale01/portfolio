import { useEffect } from 'react';

/** Colours the browser's own bar on Android and iPhone to match what's on screen. */
export function useThemeColor(color: string) {
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [color]);
}
