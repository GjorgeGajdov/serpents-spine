/**
 * The serpent: an ancient stone statue of a serpent-dragon, its body a long road through the sky that the player
 * runs along. One segment of it is built in Blender (tools/blender/serpent.py; its length and radius come with it)
 * and repeated along the serpent's path, bent to it on the GPU.
 *
 * The path winds left and right and rises and dips; toward the head the winding dies away and the body sweeps round in
 * one wide, climbing curve. It is stone: it never moves, so the same body is there on every run.
 */

/** The segment, built by tools/blender/serpent.py. */
export const SERPENT_FILE = "models/serpent-segment.glb";
/**
 * The head, built by tools/blender/serpent_head.py: the neck rears from the end of the body and turns round, so the
 * head looks back down the road at the runner. It stands at the end of the run.
 */
export const SERPENT_HEAD_FILE = "models/serpent-head.glb";
/** The head for phones and tablets: pictures at half the size on a side and a lighter near mesh (made with the same script). */
export const SERPENT_HEAD_LITE_FILE = "models/serpent-head-lite.glb";
/**
 * How far past the end of the run the neck rises, in metres: the run stops this far short, under the head's gaze.
 * Must match GAZE_GAP in tools/blender/serpent_head.py (the eyes are carved looking there).
 */
export const SERPENT_HEAD_GAP = 65;
/** Past this distance from the camera, in metres, the head is drawn in its lighter version. */
export const SERPENT_HEAD_FAR = 320;
/**
 * How brightly the head's amber eyes glow: from afar, and when the runner reaches the end (rising over the last
 * SERPENT_EYES_NEAR metres of the run).
 */
export const SERPENT_EYES_GLOW = 0.6;
export const SERPENT_EYES_GLOW_END = 2.2;
export const SERPENT_EYES_NEAR = 300;
/** Over the last this many metres of the run the view turns up toward the head's eyes, until it looks into them. */
export const SERPENT_LOOK_FROM = 90;

/**
 * The way to the head: the winding dies away over SERPENT_CALM metres, then the body sweeps round in a wide curve to
 * the left (SERPENT_CURVE_RADIUS metres, turning SERPENT_CURVE_TURN degrees), climbing SERPENT_CURVE_CLIMB metres
 * as it goes, and runs on straight for SERPENT_FINAL_STRAIGHT metres to where the neck rears. Coming round the curve,
 * the runner sees the whole serpent and its head rearing; on the straight, the head looks straight at them.
 */
export const SERPENT_CALM = 240;
export const SERPENT_CURVE_RADIUS = 110;
export const SERPENT_CURVE_TURN = 150;
export const SERPENT_CURVE_CLIMB = 30;
export const SERPENT_FINAL_STRAIGHT = 90;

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

/** How much of the body is drawn ahead of and behind the player, in metres. The far end fades into the haze. */
export const SERPENT_AHEAD = 800;
export const SERPENT_BEHIND = 8;
/**
 * Obstacles (rings, gap faces, iron) are cut away once they are this far behind the player, in metres. The body behind
 * is not drawn, so without it they would hang in the air (seen when looking back round the last curve).
 */
export const OBSTACLE_BEHIND = 12;
/** How far along the path one obstacle reaches past the place it is stood at, in metres (a gap and its iron are 4 m). */
export const OBSTACLE_REACH = 6;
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
/** Where the reader for the models' GPU-compressed pictures (KTX2) is served from: public/basis, copied from three's examples. */
export const KTX2_TRANSCODER_PATH = "basis/";
