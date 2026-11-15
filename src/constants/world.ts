/**
 * The world and the camera. For now the world is a test room: a narrow walkway with posts, hung over the sea of
 * clouds (the sky is in sky.ts).
 */

/** The height of the player's eyes above the floor, in metres. */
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

/** The test room's walkway: how wide, how long (it hops along with the camera), and its grid's cell, in metres. */
export const WALK_WIDTH = 4;
export const WALK_LENGTH = 260;
export const GRID_CELL = 2;
/** The posts along both edges: how far apart along the run, how many pairs, how far out, how tall, how thick. */
export const PYLON_GAP = 10;
export const PYLON_PAIRS = 24;
export const PYLON_OFFSET = 2.2;
export const PYLON_HEIGHT = 1.2;
export const PYLON_WIDTH = 0.12;
/** The haze over the walkway: its colour (the sky's horizon, as drawn), where it starts and where it hides all. */
export const FOG_COLOR = 0xd8b6c4;
export const FOG_NEAR = 30;
export const FOG_FAR = 140;
