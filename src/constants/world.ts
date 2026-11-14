/**
 * The world and the camera. For now the world is a test room: a grid floor with pylons, under a sunrise sky.
 */

/** The height of the player's eyes above the floor, in metres. */
export const EYE_HEIGHT = 1.7;
/** The camera's field of view at rest, in degrees, and how much each metre a second of speed widens it. */
export const FOV_BASE = 68;
export const FOV_PER_SPEED = 0.6;
/** How high a footfall lifts the camera, in metres, and how many strides a metre. */
export const STEP_BOB = 0.05;
export const STEP_RATE = 1.4;
/** How far the camera rolls at full imbalance, in radians. */
export const BALANCE_ROLL = 0.12;

/** The test room's grid: its size and how many cells across, so each cell is `GRID_CELL` metres. */
export const GRID_SIZE = 260;
export const GRID_DIVISIONS = 130;
export const GRID_CELL = GRID_SIZE / GRID_DIVISIONS;
/** The pylons either side of the run: how far apart along it, how many pairs, how far out, how tall. */
export const PYLON_GAP = 10;
export const PYLON_PAIRS = 24;
export const PYLON_OFFSET = 9;
export const PYLON_HEIGHT = 4;
export const PYLON_WIDTH = 0.25;
/** Where the fog starts and where it hides everything, in metres. */
export const FOG_NEAR = 25;
export const FOG_FAR = 150;
