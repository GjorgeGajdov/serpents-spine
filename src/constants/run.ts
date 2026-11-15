/**
 * The run: how far it is and how fast the player goes. Placeholder numbers until the real movement is built.
 */

/** How far it is from the serpent's tail to its head, in metres: about two minutes at an easy run (less flat out). */
export const RUN_LENGTH = 1000;

/** Metres a second: the default run, and holding W (flat out). Nothing slows the run down. */
export const SPEED_RUN = 8;
export const SPEED_FAST = 16;
/** How quickly the speed settles on a new target (larger is snappier). */
export const SPEED_RESPONSE = 3;

/**
 * Balance (see game/Balance.ts). It is -1 to 1 across the dial; at either end the player falls off. All of these
 * are scaled by speed: at an easy run as given, gentler when slow, much harder flat out (by speed / SPEED_RUN to
 * the power BALANCE_SPEED_POWER).
 * - TIP: once off-centre, how hard the player tips further (like standing on a ball).
 * - GUST: how hard the wind shoves the player about.
 * - SLOPE: how hard the back's curve, once the player has drifted off the spine, pulls them further that way (not
 *   scaled).
 * - PUSH: how hard A and D push back (not scaled).
 * - DAMP: how quickly a lean settles.
 */
export const BALANCE_TIP = 0.6;
export const BALANCE_GUST = 0.95;
export const BALANCE_SLOPE = 1.6;
export const BALANCE_PUSH = 3.2;
export const BALANCE_DAMP = 2.4;
export const BALANCE_SPEED_POWER = 1.5;

/**
 * Falling off: how long the fall lasts before the player is put back on the serpent's back (seconds), how far they
 * drop in that time (metres), and the speed they are put back at (metres a second).
 */
export const FALL_TIME = 2.4;
export const FALL_DROP = 70;
export const FALL_RESTART_SPEED = 3.5;

/**
 * Jumping (Space): how high the hop goes, in metres, and how long it lasts from leaving the ground to landing, in
 * seconds. Only from the ground; holding Space does not hop again.
 */
export const JUMP_HEIGHT = 1.1;
export const JUMP_TIME = 0.7;

/**
 * Sliding (S): how long a slide lasts, in seconds, and how far the eye drops for it, in metres (from EYE_HEIGHT).
 * The run keeps its speed. Only from the ground, and not again until it is over.
 */
export const SLIDE_TIME = 0.9;
export const SLIDE_DROP = 0.95;
