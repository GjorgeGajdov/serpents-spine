import { decideQuality } from "./detect";

export { Calibrator } from "./Calibrator";
export { markRunning } from "./Crash";
export { Governor } from "./Governor";
export type { Quality } from "./types";

/**
 * How much the game draws on this device, decided once when the page loads (before anything is built, since the
 * renderer's edge smoothing and the sky's baked sizes cannot change later).
 */
export const quality = decideQuality();

/** Remember the level the game settled on (measured behind the loading screen, or stepped down to), and when. */
export function rememberLevel(level: number) {
  try {
    localStorage.setItem(
      quality.storageKey,
      JSON.stringify({ level, at: Date.now() }),
    );
  } catch {
    // Storage can be blocked: the level just lasts for this visit.
  }
}
