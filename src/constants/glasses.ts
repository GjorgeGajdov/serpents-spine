/**
 * The sunglasses: a G key (and a button above the sound button) puts them on or takes them off with the right hand, and
 * they come off by themselves as the arrival at the head begins. They can go on in a jump, a slide or a fall, but not in a
 * crash or on a card. A touch screen has the button (a tap).
 * The model is built by tools/blender/glasses.py.
 */

export const GLASSES_FILE = "models/glasses.glb";
/** The key that puts the sunglasses on and takes them off. */
export const GLASSES_KEY = "g";
/** Where the player's choice is kept in the browser, so they are on again next visit. */
export const GLASSES_STORAGE = "serpents-spine.glasses";

/** How long the arm takes to put the glasses on, and to take them off, in seconds. */
/** At the head, how long after the arrival begins (the runner slowing) the glasses come off by themselves, in seconds: about when the runner is walking. */
export const GLASSES_OFF_DELAY = 1.5;
export const GLASSES_PUT_ON_TIME = 1.3;
export const GLASSES_TAKE_OFF_TIME = 1.15;
/**
 * How quickly the shade settles when it is not following the animation (the arm was cut short, or a card changed the
 * glasses): per second, higher is quicker. During the animation the shade follows it exactly (see Glasses.tintAt).
 */
export const GLASSES_TINT_IN = 9;
export const GLASSES_TINT_OUT = 6;
/**
 * How much of the light the glasses take out of the whole view, by the exposure (free, so every device has it): a plain dim,
 * with no frame (the pause has the frame).
 */
export const GLASSES_DIM = 0.55;
/** How dark the view goes at the peak of the blink as the glasses cross the eyes (the share of light taken out). */
export const GLASSES_BLINK = 0.85;

/**
 * The right arm's path, as keys along the animation's progress (0 to 1). Each key is
 * [progress, arm, x, y, z, pitch, yaw, roll, dx, dy, dz, wristRoll, shown, grip]:
 * - arm: how far the arm is led by this path (0 the run's own swing, 1 wholly the path);
 * - x, y, z: where the glasses' bridge is, in metres in the camera's space (x right, y up, ahead negative z);
 * - pitch, yaw, roll: how the glasses are turned, in radians (0 is as worn: lenses to the world, arms to the face);
 * - dx, dy, dz: which way the forearm points, and wristRoll the turn of the hand about it (radians);
 * - shown: the glasses' size, 0 (away, in a pocket) to 3 (1 is life size; they grow as they come to the face, until the
 *   lenses fill the view);
 * - grip: how closed the hand is on them, 0 loose to 1.
 * The hand holds the right arm (temple) of the glasses near its hinge, so the wrist follows the glasses.
 */
export type GlassesKey = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** Putting them on: out of a pocket low at the right, up in front of the face, onto the nose, the hand drops away. */
export const GLASSES_PUT_ON: readonly GlassesKey[] = [
  [
    0.0, 0, 0.26, -0.42, -0.34, 0.7, -0.5, 0.15, -0.09, 0.85, -0.45, -1.1, 0,
    0.2,
  ],
  [
    0.16, 1, 0.2, -0.22, -0.32, 0.55, -0.4, 0.1, -0.09, 0.85, -0.45, -1.1, 1,
    0.8,
  ],
  [
    0.42, 1, 0.04, -0.06, -0.26, 0.25, -0.1, 0, -0.09, 0.85, -0.45, -1.1, 1.3,
    1,
  ],
  [0.62, 1, 0, 0, -0.13, 0, 0, 0, -0.09, 0.85, -0.45, -1.1, 2.4, 1],
  [0.7, 1, 0, 0, -0.07, 0, 0, 0, -0.09, 0.85, -0.45, -1.1, 2.8, 1],
  [0.74, 1, 0, 0, -0.04, 0, 0, 0, -0.09, 0.85, -0.45, -1.1, 0, 1],
  [
    0.86, 1, 0.16, -0.16, -0.22, 0.3, -0.3, 0.1, -0.09, 0.85, -0.45, -1.1, 0,
    0.3,
  ],
  [1.0, 0, 0.26, -0.36, -0.32, 0.5, -0.4, 0.1, -0.09, 0.85, -0.45, -1.1, 0, 0],
];

/** Taking them off: the hand comes up to the temple, draws them forward and down, and puts them away. */
export const GLASSES_TAKE_OFF: readonly GlassesKey[] = [
  [0.0, 0, 0.26, -0.36, -0.32, 0.5, -0.4, 0.1, -0.09, 0.85, -0.45, -1.1, 0, 0],
  [0.2, 1, 0, 0, -0.05, 0, 0, 0, -0.09, 0.85, -0.45, -1.1, 0, 0.8],
  [0.24, 1, 0, 0, -0.06, 0, 0, 0, -0.09, 0.85, -0.45, -1.1, 2.8, 1],
  [0.34, 1, 0, 0, -0.13, 0, 0, 0, -0.09, 0.85, -0.45, -1.1, 2.4, 1],
  [
    0.52, 1, 0.04, -0.06, -0.26, 0.25, -0.1, 0, -0.09, 0.85, -0.45, -1.1, 1.3,
    1,
  ],
  [
    0.78, 1, 0.2, -0.22, -0.32, 0.55, -0.4, 0.1, -0.09, 0.85, -0.45, -1.1, 1,
    0.9,
  ],
  [
    0.9, 1, 0.26, -0.42, -0.34, 0.7, -0.5, 0.15, -0.09, 0.85, -0.45, -1.1, 0,
    0.5,
  ],
  [1.0, 0, 0.26, -0.36, -0.32, 0.5, -0.4, 0.1, -0.09, 0.85, -0.45, -1.1, 0, 0],
];

/**
 * The pose editor (dev tools only): with GLASSES_HOLD at 1 the glasses and the right hand are held mid-screen at the pose
 * below, instead of animating, so the pose can be set by eye with sliders and the numbers copied back here. They are one
 * key of the path above: where the glasses' bridge is (x, y, z), how they are turned (pitch, yaw, roll), their size, which
 * way the forearm points (dx, dy, dz) and the hand's roll about it. The grip below applies to it too.
 */
export const GLASSES_HOLD = 0;
/**
 * The scrub (dev tools only): with GLASSES_SCRUB_ON at 1 the animation is held at GLASSES_SCRUB (0 start to 1 end) for
 * putting the glasses on, or taking them off with GLASSES_SCRUB_TAKE at 1, so it can be stepped through by hand.
 */
export const GLASSES_SCRUB_ON = 0;
export const GLASSES_SCRUB = 0.4;
export const GLASSES_SCRUB_TAKE = 0;
export const GLASSES_HOLD_X = 0.04;
export const GLASSES_HOLD_Y = -0.06;
export const GLASSES_HOLD_Z = -0.26;
export const GLASSES_HOLD_SIZE = 1.3;
export const GLASSES_HOLD_PITCH = 0.25;
export const GLASSES_HOLD_YAW = -0.1;
export const GLASSES_HOLD_ROLL = 0;
export const GLASSES_HOLD_DX = -0.09;
export const GLASSES_HOLD_DY = 0.85;
export const GLASSES_HOLD_DZ = -0.45;
export const GLASSES_HOLD_WRIST = -1.1;

/** From the wrist to where the hand holds the temple, along the forearm (metres). */
export const GLASSES_GRIP_REACH = 0.085;
/** How far the fingers curl round the temple when the hand holds the glasses (the same scale as HANDS_FIST). */
/** How far the wrist bends toward the palm while the hand holds the glasses (radians; negative bends it back). */
export const GLASSES_WRIST = 0;
export const GLASSES_GRIP_FIST = 1.18;
/** How far the index finger curls while the thumb and it pinch the temple (the other fingers close by GLASSES_GRIP_FIST). */
export const GLASSES_GRIP_INDEX = 0.84;
/** How far the thumb folds while holding (0 held out, opposite the index, to make a C with it; 1 folded across the palm). */
export const GLASSES_GRIP_THUMB = 1.08;
/**
 * Where on the glasses the hand holds, in the model's space (metres; the right temple, a little back from the hinge): to
 * the right, up, and back toward the face along the temple.
 */
export const GLASSES_GRIP_X = 0.065;
export const GLASSES_GRIP_Y = -0.005;
export const GLASSES_GRIP_Z = 0.04;
/**
 * A nudge of the whole hand from where that puts it, in the camera's space (metres: right, up, ahead is negative): to move
 * the hand along the glasses or away from them without moving the glasses.
 */
export const GLASSES_HAND_X = 0.05;
export const GLASSES_HAND_Y = 0.055;
export const GLASSES_HAND_Z = 0.015;
