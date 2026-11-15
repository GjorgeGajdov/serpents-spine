/**
 * The serpent: the body the player runs along. One segment of it is built in Blender (tools/blender/serpent.py;
 * its length and radius come with it) and repeated along the serpent's path, bent to it on the GPU.
 *
 * The path winds left and right and rises and dives. Its rises and dives travel along the body toward the tail,
 * so the back the player runs on climbs and falls under them, like a serpent swimming through the air.
 */

/** The segment, built by tools/blender/serpent.py. */
export const SERPENT_FILE = "models/serpent-segment.glb";
/** The head, built by tools/blender/serpent_head.py. It stands at the end of the run. */
export const SERPENT_HEAD_FILE = "models/serpent-head.glb";
/** How far past the end of the run the head's neck is, in metres: the run stops this far short, before its mane. */
export const SERPENT_HEAD_GAP = 14;

/**
 * The serpent's motion. Every wave runs along the body toward the tail, as a swimming serpent's do, so the back
 * under the player shifts, tilts, climbs and drops. The waves have different lengths and speeds, so the motion
 * never repeats in an obvious rhythm, but it is the same on every run: players can learn it.
 *
 * Sway: left and right, in metres, over what stretch (metres for a full sway), and how fast it runs (m/s).
 */
export const SERPENT_SWAY = 34;
export const SERPENT_SWAY_WAVE = 950;
export const SERPENT_SWAY_SPEED = 5;
/** A smaller, quicker wiggle on top of the sway. */
export const SERPENT_WIGGLE = 4;
export const SERPENT_WIGGLE_WAVE = 260;
export const SERPENT_WIGGLE_SPEED = 9;
/** Rises and dives: a long one, and a shorter one on top. */
export const SERPENT_RISE = 14;
export const SERPENT_RISE_WAVE = 360;
export const SERPENT_RISE_SPEED = 6;
export const SERPENT_RISE2 = 7;
export const SERPENT_RISE2_WAVE = 150;
export const SERPENT_RISE2_SPEED = 10;
/**
 * How strongly it all moves, from calm at the tail to wild at the head: the waves above are scaled from
 * SERPENT_CALM to SERPENT_WILD with the distance run, most of the growth in the second half.
 */
export const SERPENT_CALM = 0.7;
export const SERPENT_WILD = 1.7;
/** How fast the serpent flies through the sky, in metres a second: the sea of clouds streams past below. */
export const SERPENT_FLY = 22;

/**
 * How far the body leans into its turns, like a flying creature banking: radians of lean for each unit of the
 * path's bend (1/metres), up to a most of SERPENT_BANK_MAX radians. The player leans with it.
 */
export const SERPENT_BANK = 70;
export const SERPENT_BANK_MAX = 0.45;

/** How much of the body is drawn ahead of and behind the player, in metres. The far end fades into the haze. */
export const SERPENT_AHEAD = 640;
export const SERPENT_BEHIND = 24;
/** How far the air lets you see the serpent clearly, in metres: it fades toward the sky's colour beyond. */
export const SERPENT_HAZE = 2600;

/**
 * The light on the serpent: how much of the sky's sunlight the sun gives it (1 is the sky's own), and how strongly
 * the sky round it lights it and shows in its shine.
 */
export const SUN_LIGHT = 1.3;
export const SKY_LIGHT = 1.6;
