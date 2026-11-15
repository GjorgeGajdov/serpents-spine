/**
 * The player's hands: armoured gauntlets built in Blender (tools/blender/hands.py), held in front of the eyes and
 * posed from code (game/Hands.ts).
 */

/** The hands, built by tools/blender/hands.py. */
export const HANDS_FILE = "models/hands.glb";

/**
 * Where the hands are held, in metres from the eyes: how far below, how far ahead, and how far apart each wrist is
 * from the middle; and how far the forearms are tilted up from level (radians), so the elbows fall away below the
 * view and only the hands and the ends of the forearms show.
 */
export const HANDS_DOWN = 0.175;
export const HANDS_AHEAD = 0.36;
export const HANDS_APART = 0.15;
export const HANDS_TILT = 0.3;
/** How far the wrists bend back down (radians), so the hands are held about level. */
export const HANDS_WRIST = 0.12;
/** How far the fingers curl at rest, a joint (radians): a loose, ready hand. */
export const HANDS_CURL = 0.3;
/** How far the arms pump as the player runs (radians at an easy run). */
export const HANDS_SWING = 0.14;
/** How far the arms go out against a lean (radians at the end of the dial). */
export const HANDS_BRACE = 0.5;
