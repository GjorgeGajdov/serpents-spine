/**
 * The sky: a dawn over a sea of clouds. The sun sits low ahead and to the left of the run, as in the design.
 *
 * The far sky (the air, the sun, the cloud towers and the high streaks) is baked once into a cube map behind the
 * loading screen. The sea of clouds below the run is drawn live, so it slides past underneath as the player moves.
 */

/** The sun: degrees left of straight ahead (the run goes toward -z), and degrees above the horizon. */
export const SUN_AZIMUTH = 30;
export const SUN_ELEVATION = 2.2;

/**
 * The baked sky's cube maps: pixels along each face's edge for the clouds, and how many strips a cloud face is
 * baked in (one a frame); and the edge for the air, which is smooth and needs far fewer.
 */
export const SKY_BAKE_SIZE = 1024;
export const SKY_BAKE_STRIPS = 8;
export const SKY_AIR_SIZE = 256;

/**
 * How fast the far clouds drift round the player, in degrees a second (positive: from the sun's side toward the
 * right). Slow, as clouds tens of kilometres away are; the air and the sun stay put.
 */
export const CLOUD_DRIFT = 0.05;

/** How high above the ground the player is, in kilometres, for the air's colours. */
export const SKY_ALTITUDE_KM = 2.2;

/** The sea of clouds: how far below the player its tops are, and how deep the billows go, in metres. */
export const SEA_DEPTH = 240;
export const SEA_THICKNESS = 200;
/** The size of its largest banks and of its billows, in metres. */
export const SEA_BANK_SIZE = 7000;
export const SEA_BILLOW_SIZE = 1800;
/** How many steps the live sea takes along each view ray, and its farthest reach along a ray, in metres. */
export const SEA_STEPS = 36;
export const SEA_REACH = 9000;
/** The wind on the sea, in metres a second along x and z. */
export const SEA_WIND_X = 2.5;
export const SEA_WIND_Z = 4;
/** How far the haze lets you see into the sea, in metres: past about three times this, only haze is left. */
export const SEA_HAZE = 5200;

/**
 * The light on the live sea of clouds and the wisps, in the same units as the baked sky: the low sun (softer than
 * the bare sunlight, as light that has wandered through cloud), the sky above, the shade below.
 */
export const SEA_SUN_LIGHT = [2.4, 1.15, 0.55] as const;
export const SEA_SKY_LIGHT = [0.3, 0.29, 0.56] as const;
export const SEA_SHADE_LIGHT = [0.12, 0.09, 0.2] as const;

/**
 * The wisps of cloud that stream past close by: how many, the box round the player they fill (metres across, how
 * far ahead, and from how far below to how far above the eye), how big they are, and how near they may come before
 * they fade so as not to fill the view.
 */
export const WISP_COUNT = 36;
export const WISP_SPREAD = 360;
export const WISP_AHEAD = 380;
export const WISP_BELOW = 150;
export const WISP_ABOVE = 25;
export const WISP_SIZE_MIN = 12;
export const WISP_SIZE_MAX = 42;
export const WISP_NEAR = 18;
/** How opaque the wisps are at their thickest (1 is as the shader paints them). */
export const WISP_OPACITY = 0.85;
/** The space kept clear round the walkway, in metres either side, so wisps pass beside the player, not through. */
export const WISP_CLEAR = 10;

/**
 * The sun's shafts: how bright the beams are added over the finished frame, and their colour (warm white, as
 * light through dawn haze).
 */
export const SHAFT_STRENGTH = 0.5;
export const SHAFT_TINT = [1.0, 0.86, 0.66] as const;

/** The camera's exposure: how bright the baked radiance is drawn before it is tone mapped. */
export const EXPOSURE = 0.6;
