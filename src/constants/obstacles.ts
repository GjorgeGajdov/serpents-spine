/**
 * The obstacles on the serpent's back: parts of the statue itself, built in Blender (tools/blender/obstacles.py).
 * A rib ring round the body (slide under it); gaps in the body to jump are still to come. They stand at the same
 * places on every run, so the run can be learned: sparse near the tail, closer together toward the head.
 */

/** The obstacles' models. */
export const OBSTACLES_FILE = "models/obstacles.glb";

/** Where the first obstacle stands, in metres from the tail. */
export const OBSTACLE_FIRST = 150;
/** The gap between obstacles, in metres: at the tail, and at the head (it closes steadily between). */
export const OBSTACLE_GAP_START = 110;
export const OBSTACLE_GAP_END = 40;
/** How far before the end of the run the last obstacle may stand, in metres. */
export const OBSTACLE_END_CLEAR = 60;
