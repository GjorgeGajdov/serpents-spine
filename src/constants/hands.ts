/**
 * The player's arms: a MakeHuman man's forearms and hands in a compression top and fingerless running gloves, built in
 * Blender (tools/blender/arms.py) and
 * posed from code (game/Hands.ts). Distances are metres in the camera's space: x right, y up, z back (so ahead is
 * negative z).
 */

/** The arms, built by tools/blender/arms.py. */
export const HANDS_FILE = "models/hands.glb";

/**
 * Where the wrists are held while running, at the middle of the arm swing: how far out from the middle, how far
 * below the eyes, and how far ahead. The forearms come up into view from the bottom corners.
 */
export const HANDS_X = 0.225;
export const HANDS_Y = -0.26;
export const HANDS_Z = 0.33;
/**
 * The arm swing, a runner's: the wrist travels a curve through three places. At the front of the swing it has come
 * up and back toward the chest (and in toward the middle), the forearm tipped up, the elbow folded; at the back it
 * has dropped down and back out of view, the forearm pointing a little down. The middle is HANDS_X, HANDS_Y, HANDS_Z.
 * - HANDS_FRONT_Y, HANDS_FRONT_Z and HANDS_BACK_Y, HANDS_BACK_Z: the wrist's height and how far ahead it is at the
 *   front and at the back of the swing (metres, like HANDS_Y and HANDS_Z).
 * - HANDS_CROSS: how far in toward the middle the wrist comes at the front (metres).
 * - HANDS_TILT_FRONT, HANDS_TILT_BACK: how far the forearm points up from level there (radians).
 * - HANDS_SWING: how much of that curve an easy run uses (1 all of it; a little more flat out).
 * Its rhythm is the stride's (see STEP_RATE): one full swing every two footsteps, each arm at the end of its swing as
 * a foot lands, as a runner's arms and legs are.
 */
export const HANDS_FRONT_Y = -0.18;
export const HANDS_FRONT_Z = 0.3;
export const HANDS_BACK_Y = -0.42;
export const HANDS_BACK_Z = 0.22;
export const HANDS_CROSS = 0.05;
export const HANDS_TILT_FRONT = 0.95;
export const HANDS_TILT_BACK = -0.05;
export const HANDS_SWING = 1;
/**
 * Walking: below HANDS_RUN_PACE (speed over an easy run's) the arms leave the running pose, and by HANDS_WALK_PACE they
 * hang as a walker's do, elbows straightened, forearms down, the hands below the view: the wrist HANDS_WALK_Y below
 * the eyes and HANDS_WALK_Z ahead, the forearm pointing HANDS_WALK_TILT from level (radians; negative is down).
 */
export const HANDS_RUN_PACE = 0.6;
export const HANDS_WALK_PACE = 0.3;
export const HANDS_WALK_Y = -0.62;
export const HANDS_WALK_Z = 0.06;
export const HANDS_WALK_TILT = -1.25;
/** How far the hands are turned palms-in (radians; 0 is palms down; negative turns the thumbs up), as a runner holds them. */
export const HANDS_ROLL = -1.15;
/** How closed the hands are while running: a relaxed fist (radians a finger joint). */
export const HANDS_FIST = 0;
/**
 * The thumb in that fist: how far its base swings in across the palm, and how far its two joints fold, so it lies
 * across the front of the curled fingers (radians, at a full fist).
 */
export const HANDS_THUMB_ACROSS = -0.33;
export const HANDS_THUMB_FOLD = 0.95;
/**
 * Balancing: from this much of the way to the end of the dial, the arms go out to the sides and up, palms down,
 * fingers open; this far (metres) at the end.
 */
export const HANDS_BRACE_FROM = 0.5;
export const HANDS_BRACE = 0.14;

/**
 * Sliding: the eye drops, and the arms tuck down and back toward the body, as a runner's do when the legs go out in front.
 * They follow how low the runner is (0 to 1), so they go down in the time the eye does and come back as it rises. Where the
 * wrist is held at the bottom of a slide: out from the middle (HANDS_SLIDE_OUT, added to HANDS_X), how far below the eyes,
 * how far ahead, and how far the forearm points down from level (radians; negative is down). Lower and further back than
 * these and the hands are out of the view altogether.
 */
export const HANDS_SLIDE_OUT = 0.07;
export const HANDS_SLIDE_Y = -0.5;
export const HANDS_SLIDE_Z = 0.12;
export const HANDS_SLIDE_TILT = -1.2;

/**
 * Jumping: the arms drive up and out as the runner leaves the ground, float there, hands open, through the arc with a slow,
 * gentle drift, and come back down for the landing. How far out and up the wrists go (metres, added to HANDS_X and
 * HANDS_Y), how much they drift (metres) and how fast (radians a second).
 */
export const HANDS_JUMP_OUT = 0.16;
export const HANDS_JUMP_UP = 0.13;
/** How far back toward the body the wrists are drawn in a jump (metres): they are not pushed ahead of where they run. */
export const HANDS_JUMP_BACK = 0.03;
export const HANDS_JUMP_WAVE = 0.06;
export const HANDS_JUMP_RATE = 9;
