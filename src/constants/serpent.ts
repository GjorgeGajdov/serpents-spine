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

/** How far the path sways left and right, in metres, and over how long a stretch (metres for a full sway). */
export const SERPENT_SWAY = 34;
export const SERPENT_SWAY_WAVE = 950;
/** A smaller, quicker wiggle on top of the sway. */
export const SERPENT_WIGGLE = 3;
export const SERPENT_WIGGLE_WAVE = 260;
/** How far it rises and dives, in metres, over what stretch, and how fast those waves run toward the tail (m/s). */
export const SERPENT_RISE = 9;
export const SERPENT_RISE_WAVE = 360;
export const SERPENT_RISE_SPEED = 6;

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
