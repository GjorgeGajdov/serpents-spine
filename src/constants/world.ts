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
/** How high a footfall lifts the camera, in metres, and how many strides a metre. */
export const STEP_BOB = 0.05;
export const STEP_RATE = 1.4;
/** How far the camera rolls at full imbalance, in radians. */
export const BALANCE_ROLL = 0.12;
