import { en } from "./translations/en";
import type { TextKey } from "./types";

/**
 * Look up player-visible text. Only English exists for now; other languages will be partial dictionaries that
 * fall back to it.
 */
export function t(key: TextKey): string {
  return en[key];
}

export type { TextKey };
