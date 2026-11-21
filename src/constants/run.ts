/**
 * The run: how far it is and how fast the player goes.
 */

/** How far it is from the serpent's tail to its head, in metres: just over three minutes at an easy run (8 m a second; less flat out). */
export const RUN_LENGTH = 1500;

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
 * The serpent's head is fetched in the background once the run has begun (it is the biggest file, and only wanted at the
 * end). On a very slow connection it may not be in when the runner gets there: they then ease to a stop this many
 * metres before the end (past ARRIVE_FROM, and inside the stretch with no obstacles) and wait for it, at the rate
 * HEAD_HOLD_EASE (a larger number brakes later and harder).
 */
export const HEAD_HOLD_BEFORE = 55;
export const HEAD_HOLD_EASE = 0.8;
/**
 * How far along the run (0 to 1) the player must be before the head starts to be fetched. It is the biggest file and only
 * wanted at the end, and the quality governor is watching the frame rate in the first seconds (the head's compiling and
 * uploads would only read as a slow device), so it waits until the run is well under way: far enough to leave the first
 * seconds alone, and far short of the head, which cannot be seen until the last few hundred metres. It is a place along
 * the run, not a time, so a run that jumps ahead (the dev tools' "Simulate the end", a start part-way along) fetches it
 * at once, and a fast runner is not left waiting for a timer.
 */
export const HEAD_FETCH_AT = 0.1;

/**
 * Help after a fall. A run that ends (a fall, or a knock against a ring) no further along than the best one so far, within
 * ASSIST_PROGRESS of the run, makes the next one a little easier: the wind and the tipping are ASSIST_STEP weaker, step by
 * step, down to ASSIST_MAX weaker. A run that gets further than ever does not: the player is learning. Reaching the head
 * takes it all away again, as does reloading the page (it is not kept).
 */
export const ASSIST_STEP = 0.05;
export const ASSIST_MAX = 0.5;
export const ASSIST_PROGRESS = 0.02;

/**
 * Carrying on from where the run ended. After CONTINUE_AFTER falls or crashes (counted over the visit, cleared by
 * reaching the head or reloading) the card after a fall offers "Continue from here" as well as a start from the tail,
 * and keeps offering it. The run then starts again CONTINUE_RUN_UP metres before where it ended, but no sooner than
 * CONTINUE_CLEAR metres past the last obstacle the player had cleared (so it never starts in a gap, and the way back to
 * the one that stopped them is not empty of a run-up). Metres from the tail.
 */
export const CONTINUE_AFTER = 5;
export const CONTINUE_RUN_UP = 40;
export const CONTINUE_CLEAR = 8;
/** An obstacle must have been left this far behind (metres) to count as cleared. */
export const CONTINUE_BEHIND = 15;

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
export const BALANCE_TIP = 0.62;
export const BALANCE_GUST = 0.95;
export const BALANCE_SLOPE = 1.44;
export const BALANCE_PUSH = 3.2;
export const BALANCE_DAMP = 2.4;
export const BALANCE_SPEED_POWER = 1.5;

/**
 * Falling off: how long the fall lasts before the screen is black and the card waits for the player (seconds), how far they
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
 * Hitting a ring (not low enough in a slide to pass under it): the runner is stopped dead, knocked back, and falls
 * backwards onto the road, the view tipping up toward the sky and going dark, as in a game over; then the run starts
 * over from the tail.
 * - RING_SLIDE_CLEAR: how far down into a slide (0 to 1, see SLIDE_DROP) the runner must be to pass under.
 * - CRASH_TIME: seconds from the hit until the screen is black and the card waits for the player.
 * - CRASH_RECOIL: how far the blow knocks them back (metres).
 * - CRASH_BACK: how far the fall carries the head back, over the heels (metres).
 * - CRASH_DROP: how far the eye drops as they go down (metres).
 * - CRASH_TIP: how far the view tips back (radians): about 1.6 is flat on the back, looking straight up at the sky.
 */
export const RING_SLIDE_CLEAR = 0.6;
export const CRASH_TIME = 1.8;
export const CRASH_RECOIL = 0.4;
export const CRASH_DROP = 1.45;
export const CRASH_TIP = 1.6;
export const CRASH_BACK = 1.6;
