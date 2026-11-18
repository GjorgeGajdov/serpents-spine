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
 * Arriving at the head: from ARRIVE_FROM metres before the end of the run the runner slows, whatever the player does
 * (W no longer speeds up, no jump or slide starts, the balance calms so nothing can tip them off), to a walk at
 * ARRIVE_WALK_SPEED metres a second by ARRIVE_WALK_AT metres before the end, walks on, and over the last ARRIVE_STOP
 * metres comes to a stop exactly at the end.
 */
export const ARRIVE_FROM = 45;
export const ARRIVE_WALK_AT = 10;
export const ARRIVE_WALK_SPEED = 1.4;
export const ARRIVE_STOP = 2;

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
export const BALANCE_TIP = 0.54;
export const BALANCE_GUST = 0.855;
export const BALANCE_SLOPE = 1.44;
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

/**
 * Hitting a ring (not low enough in a slide to pass under it): it catches the runner at the stomach (at the legs, in
 * a jump) and they fall forward over it, head first, in a full turn (the view: down to the road, over, and up again),
 * and come down on the far side, slowed, and (see TUMBLE_FALL_FROM) off the edge: the fall darkens the view, as they pass out.
 * - RING_SLIDE_CLEAR: how far down into a slide (0 to 1, see SLIDE_DROP) the runner must be to pass under.
 * - TUMBLE_TIME and TUMBLE_HEIGHT: how long the somersault takes (seconds) and how high it carries them (metres).
 * - TUMBLE_SPEED: the share of their speed they keep.
 * - TUMBLE_FALL_FROM: off to one side (drifted out or leaning, 0 at the spine to 1 at the most), from this on the
 *   somersault throws them over the edge and they fall; nearer the middle they land on their feet. At 0 a ring
 *   always brings them down; raise it to let a hit near the middle off.
 * - TUMBLE_KICK: how far a landing shoves the balance toward the side they were on (they can catch it).
 */
export const RING_SLIDE_CLEAR = 0.6;
export const TUMBLE_TIME = 0.85;
export const TUMBLE_HEIGHT = 0.8;
export const TUMBLE_SPEED = 0.45;
export const TUMBLE_FALL_FROM = 0;
export const TUMBLE_KICK = 0.35;
