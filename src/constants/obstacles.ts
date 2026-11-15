/**
 * The obstacles on the serpent's back: parts of the statue itself, built in Blender (tools/blender/obstacles.py).
 * A rib ring round the body (slide under it), and gaps where the body has broken away (jump them). They stand at the same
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

/**
 * A gap's length, in metres: must match GAP_LENGTH in tools/blender/obstacles.py (its broken faces are built for it).
 * At an easy run a jump carries the player about 5.6 m, so it clears with room to spare.
 */
export const OBSTACLE_GAP_LENGTH = 4;
/**
 * The length of one segment of the body, in metres (tools/blender/serpent.py's LENGTH): gaps start where two
 * segments meet, since that is where the broken faces are made to fit.
 */
export const SERPENT_SEGMENT = 16;
/** The most gaps the body's shader cuts at once: enough for every gap in the drawn stretch. */
export const GAP_SLOTS = 16;
