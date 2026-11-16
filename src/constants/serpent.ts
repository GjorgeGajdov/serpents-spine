/**
 * The serpent: an ancient stone statue of a serpent-dragon, its body a long road through the sky that the player
 * runs along. One segment of it is built in Blender (tools/blender/serpent.py; its length and radius come with it)
 * and repeated along the serpent's path, bent to it on the GPU.
 *
 * The path winds left and right and rises and dips. It is stone: it never moves, so the same body is there on every
 * run.
 */

/** The segment, built by tools/blender/serpent.py. */
export const SERPENT_FILE = "models/serpent-segment.glb";
/** The head, built by tools/blender/serpent_head.py. It stands at the end of the run. */
export const SERPENT_HEAD_FILE = "models/serpent-head.glb";
/** How far past the end of the run the head's neck is, in metres: the run stops this far short, before its mane. */
export const SERPENT_HEAD_GAP = 14;

/**
 * The body's shape: waves of different lengths laid over each other, so its winding never repeats in an obvious
 * rhythm. Its back stays level across (a road, not a banked track).
 *
 * Sway: left and right, in metres, over what stretch (metres for a full sway).
 */
export const SERPENT_SWAY = 34;
export const SERPENT_SWAY_WAVE = 950;
/** A smaller wiggle on top of the sway. */
export const SERPENT_WIGGLE = 4;
export const SERPENT_WIGGLE_WAVE = 260;
/** Rises and dips: a long one, and a shorter one on top. */
export const SERPENT_RISE = 14;
export const SERPENT_RISE_WAVE = 360;
export const SERPENT_RISE2 = 7;
export const SERPENT_RISE2_WAVE = 150;

/**
 * How sharply the body's textures are filtered when seen at a low angle (anisotropic filtering, clamped to what the
 * GPU allows): the road ahead is always seen almost edge-on, and blurs into a smear without it.
 */
export const SERPENT_ANISOTROPY = 8;

/** How much of the body is drawn ahead of and behind the player, in metres. The far end fades into the haze. */
export const SERPENT_AHEAD = 800;
export const SERPENT_BEHIND = 8;
/**
 * How far ahead of the player the body is drawn in full, in metres: every sett and kerb a block of its own. Past
 * this the far version is drawn instead (the road a flat strip with the paving baked onto it, the rock with fewer
 * rings), which is a tenth of the triangles. A segment changes from far to near as the player comes within this.
 */
export const SERPENT_NEAR = 48;
/**
 * Over how many metres before SERPENT_NEAR the far version hands over to the near one: both are drawn there, one
 * dissolving in as the other dissolves out, so the stones come in gradually rather than at a line.
 */
export const SERPENT_NEAR_FADE = 16;
/** How far the air lets you see the serpent clearly, in metres: it fades toward the sky's colour beyond. */
export const SERPENT_HAZE = 2600;

/**
 * The light on the serpent: how much of the sky's sunlight the sun gives it (1 is the sky's own), and how strongly
 * the sky round it lights it and shows in its shine.
 */
export const SUN_LIGHT = 1.3;
export const SKY_LIGHT = 1.6;
