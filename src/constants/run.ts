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

/** How far the balance drifts on its own (0 to 1), how far A and D push it, and how quickly it follows. */
export const BALANCE_SWAY = 0.25;
export const BALANCE_PUSH = 0.7;
export const BALANCE_RESPONSE = 6;
