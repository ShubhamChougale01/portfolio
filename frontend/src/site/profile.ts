/**
 * The saved versions of the portfolio, and which one visitors get at "/".
 *
 * To switch, change MAIN below to 1, 2, 3 or 4 and redeploy. Or leave the code
 * alone and set VITE_PROFILE to the number in the hosting settings.
 * Every profile also keeps its own address, whichever one is main.
 *
 *   1  Signal      /profile-1   particles that change shape
 *   2  Blueprint   /profile-2   technical drawings seen through a lens
 *   3  Front page  /profile-3   a newspaper
 *   4  Awake       /profile-4   Signal on near-black, with a cinematic finish
 *
 * The original portfolio is separate from these and stays at /v1.
 */
const MAIN: Profile = 1;

export type Profile = 1 | 2 | 3 | 4;

const requested = Number(import.meta.env.VITE_PROFILE);

/** Anything but a real profile number falls back to MAIN instead of breaking the site. */
export const MAIN_PROFILE: Profile =
  requested === 1 || requested === 2 || requested === 3 || requested === 4 ? requested : MAIN;
