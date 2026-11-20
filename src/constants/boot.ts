/** The loading screen (index.html, src/boot.ts). */

/** The shortest time it stays up, in milliseconds, so a fast load reads as a screen and not as a flicker. */
export const BOOT_MIN_SHOWN_MS = 700;
/** How long its fade-out lasts, in milliseconds. Keep it a little over the CSS transition in index.html. */
export const BOOT_FADE_MS = 900;

/**
 * How much of the bar each step fills (they add up to 1): the code arriving, the models downloading, the far sky being
 * baked, and the device being measured. The bar only ever moves forward.
 */
export const BOOT_WEIGHTS = {
  code: 0.05,
  models: 0.5,
  sky: 0.2,
  tune: 0.25,
} as const;

/**
 * A download that fails (a dropped connection, a server answering badly) is tried again, up to LOAD_TRIES attempts in all,
 * waiting LOAD_RETRY_MS after the first failure, twice that after the second (see net.ts). After that the game says
 * something went wrong and offers to start again.
 */
export const LOAD_TRIES = 3;
export const LOAD_RETRY_MS = 1200;

/**
 * How long the models may take, in milliseconds, before the loading screen's line says what is being waited for (a
 * fast load goes by without the line changing).
 */
export const BOOT_SLOW_MS = 1500;
