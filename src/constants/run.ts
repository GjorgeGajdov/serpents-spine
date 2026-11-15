/**
 * The run: how far it is and how fast the player goes. Placeholder numbers until the real movement is built.
 */

/** How far it is from the serpent's tail to its head, in metres: about five minutes at an easy run. */
export const RUN_LENGTH = 2400;

/** Metres a second: the default run, holding W (flat out), holding S. */
export const SPEED_RUN = 8;
export const SPEED_FAST = 16;
export const SPEED_SLOW = 3.5;
/** How quickly the speed settles on a new target (larger is snappier). */
export const SPEED_RESPONSE = 3;

/**
 * Balance (see game/Balance.ts). It is -1 to 1 across the dial; at either end the player falls off. All of these
 * are scaled by speed: at an easy run as given, gentler when slow, much harder flat out (by speed / SPEED_RUN to
 * the power BALANCE_SPEED_POWER).
 * - TIP: once off-centre, how hard the player tips further (like standing on a ball).
 * - GUST: how hard the serpent's movement shoves the player about. It grows with the serpent's motion (calm at
 *   the tail, wild at the head), so the run starts forgiving and the serpent brings the challenge.
 * - SLOPE: how hard the serpent's back, banked into a turn, pulls the player toward its low side (not scaled).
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
