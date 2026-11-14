import type { en } from "./translations/en";

/** The name of a piece of player-visible text. English is the source: every key exists there. */
export type TextKey = keyof typeof en;
