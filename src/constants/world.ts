/**
 * The camera and the player's head, on the serpent's back (the serpent is in serpent.ts, the sky in sky.ts).
 */

/** The height of the player's eyes above the serpent's back, in metres. */
export const EYE_HEIGHT = 1.7;
/** How far the camera looks down from level, in degrees: enough to see the way ahead and the clouds below. */
export const CAMERA_PITCH = 7;
/**
 * Looking round with the cursor, as far as a head turns: degrees left or right, up, and down at the window's
 * edges. Near the middle (this fraction of the way to an edge) the head stays still, and it follows the cursor
 * this quickly (larger is snappier).
 */
export const LOOK_YAW = 35;
export const LOOK_UP = 20;
export const LOOK_DOWN = 25;
export const LOOK_DEADZONE = 0.06;
export const LOOK_RESPONSE = 5;
/** The camera's field of view at rest, in degrees, and how much each metre a second of speed widens it. */
export const FOV_BASE = 68;
export const FOV_PER_SPEED = 0.6;
/**
 * How high a footfall lifts the camera, in metres, and how many strides a metre at an easy run (SPEED_RUN): a footfall
 * every pi of stride, so about 2.6 steps a second at an easy run. A faster run takes longer strides as well as
 * quicker ones: the step rate grows with the square root of the speed, so flat out is about 3.7 steps a second. The
 * footsteps' sound, the camera's bob and the arms' swing (one swing every two steps) all keep this rhythm.
 */
export const STEP_BOB = 0.05;
export const STEP_RATE = 1.02;
/**
 * How the player leans as the balance goes: the view rolls up to BALANCE_ROLL radians at either end of the dial
 * (growing faster toward the end, by the power BALANCE_LEAN_CURVE), the body shifts BALANCE_SHIFT metres out over
 * that side and sinks BALANCE_SINK metres, and past BALANCE_TREMBLE of the way to the end the view trembles, up to
 * BALANCE_TREMBLE_SIZE radians, as a warning.
 */
export const BALANCE_ROLL = 0.52;
export const BALANCE_LEAN_CURVE = 1.4;
export const BALANCE_SHIFT = 1.3;
export const BALANCE_SINK = 0.45;
export const BALANCE_TREMBLE = 0.6;
export const BALANCE_TREMBLE_SIZE = 0.018;
/**
 * Drifting across the serpent's back as you lean: how fast at full lean (metres a second), how quickly you work back
 * toward the spine once upright (a second), and how far out you can go (as a part of the body's radius). Off the
 * spine, the back's curve tilts you further that way.
 */
export const BALANCE_DRIFT = 2.4;
export const BALANCE_DRIFT_BACK = 0.5;
export const BALANCE_DRIFT_MAX = 0.55;
/**
 * The fall waits for the runner to be out near the edge of the back: with the needle at its end, they fall only once they
 * are this far out (a part of the furthest they can drift, BALANCE_DRIFT_MAX), so they are over the side and the view does
 * not cut into the body. Until then the needle stays at its end and can still be pushed back.
 */
export const BALANCE_FALL_ACROSS = 0.8;
