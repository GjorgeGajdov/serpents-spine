/**
 * The sky: a low sun over a sea of clouds, ahead and to the left of the run, as in the design. As the player nears
 * the serpent's head, the sun sinks below the horizon and the light fades to dusk.
 *
 * The far sky (the air, the cloud towers and the high streaks) is baked into cube maps. The sea of clouds below
 * the run is marched live in the dome's shader, reading a cloud map made once at start-up (src/sky/seaPuff.ts), so it
 * slides past underneath as the player moves.
 */

/**
 * The sun: degrees left of straight ahead (the run goes toward -z), and degrees above the horizon at the start of
 * the run and at its end. It sinks with the distance run and ends just below the horizon: the sunset's afterglow,
 * not the dark after it.
 */
export const SUN_AZIMUTH = 30;
export const SUN_ELEVATION = 2.2;
export const SUN_ELEVATION_END = -1.2;
/**
 * How the sun sinks over the run: 1 is steadily, so the sunset is spread evenly over the whole run (with the
 * heights above it touches the horizon about two thirds of the way); above 1 it lingers early and sinks faster
 * toward the end.
 */
export const SUN_SINK_EASE = 1;

/**
 * The baked sky's cube maps: pixels along each face's edge for the clouds, and how many strips a cloud face is
 * baked in, one a frame: few behind the loading screen (quick), many while playing (each frame barely notices).
 * The air is smooth and needs far fewer pixels; it is baked again, a face a frame, as the sun sinks.
 */
export const SKY_BAKE_SIZE = 1024;
export const SKY_BAKE_STRIPS = 8;
export const SKY_BAKE_STRIPS_PLAYING = 128;
export const SKY_AIR_SIZE = 256;

/**
 * How far the far clouds turn round the player over the whole run, in degrees (positive: from the sun's side toward
 * the right). It follows the distance run, like the sunset, so a point of the run always looks the same however
 * fast it was reached. The air and the sun stay put.
 */
export const CLOUD_DRIFT = 15;

/** How high above the ground the player is, in kilometres, for the air's colours. */
export const SKY_ALTITUDE_KM = 2.2;

/** The sea of clouds: how far below the player its tops are, and how deep the billows go, in metres. */
export const SEA_DEPTH = 240;
export const SEA_THICKNESS = 240;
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
 * How soft the sea is: nothing in it is sharper than SEA_SOFTNESS metres (its billows blurred to that, and the light
 * on them smoothed over it); how much of the small, fine billowing is kept (0 to 1); how dark the low sun's shadows
 * are (0 none, 1 full); a veil of haze over it even close by (0 to 1); and a cool tint over its light, colour by
 * colour, so it reads soft and a little blue rather than crisp.
 */
export const SEA_SOFTNESS = 4;
export const SEA_DETAIL = 1;
export const SEA_SHADOW = 0.6;
export const SEA_MIST = 0.08;
export const SEA_TINT = [0.97, 0.97, 1.05] as const;
/** The same tint at dusk: a little warm, so the sea takes some of the afterglow instead of staying cool beside it. */
export const SEA_TINT_END = [1.1, 0.94, 0.9] as const;
/** The low sun's height, in degrees, the baked sea's longer shadows are made for (the start's sun is higher). */
export const SEA_LOW_SUN = 0.5;
/**
 * How the sea is drawn: 3, from a cloud map made and lit once when the game starts (src/sky/seaPuff.ts) with small
 * cauliflower puffs added on top as it is drawn; or 0, the older sea of smooth billows, lit as it is drawn (kept for
 * comparison in the dev tools).
 */
export const SEA_STYLE = 3;
/**
 * The baked sea (SEA_STYLE 3): how much of it is gap between clumps (0 to 1), how much cauliflower detail rides on the
 * puffs (0 to 1), how small the big puffs are (1 big, 3 small) and how far the big rolling shapes are pressed flat
 * (0 to 1; high keeps it from looking like hills); how smooth its light is (higher is softer), how bright the creases
 * are (0 black, 1 as bright as the tops), and how far the deck between puffs is tinted toward the shade (0 to 1).
 */
export const SEA_GAP = 0.3;
export const SEA_CAULI = 1;
export const SEA_SCALE = 3;
export const SEA_FLATTEN = 0.9;
export const SEA_NORMAL_SOFT = 1.1;
export const SEA_AO = 0.15;
export const SEA_FLOOR = 0.6;
/**
 * How much the small puffs shade themselves (0 to 1): 0 leaves the sea as it is; more darkens their creases and brightens
 * their tops, so the side turned from the sun, lit by the sky alone, is bumpy instead of smooth. Off by default.
 */
export const SEA_CREASE = 0;
/**
 * How much the sea's lighting is smoothed with distance, in pixels' worth of sea (3 by default): lower keeps the
 * small puffs shaded farther out, higher blurs them away sooner.
 */
export const SEA_NORMAL_REACH = 3;
/**
 * How strongly the sky's light follows each small bump (0 to 1): 0 is gentle: the bumps on the
 * side turned from the sun all take almost the same light and read as flat white; more lets them show.
 */
export const SEA_SKY_CONTRAST = 0;
/**
 * The mist along the horizon, where the far clouds stand on the sea: how tall the band is (as the height of a view
 * direction, about radians: 0.03 is under 2 degrees) and how thick it is at the horizon (0 to 1). The towers' feet
 * sink into the same haze the far sea fades into, so the two meet without a line.
 */
export const HORIZON_MIST = 0.045;
export const HORIZON_MIST_AMOUNT = 0.85;
/**
 * Aerial perspective over the far clouds: above the mist, a broader, gentler haze rising from the horizon (how high
 * it reaches, as the height of a view direction, and how much at its foot), so the farther, lower clouds are paler
 * and softer, as distance does.
 */
export const HORIZON_HAZE = 0.2;
export const HORIZON_HAZE_AMOUNT = 0.4;
/**
 * How much colour the dusk light leaves in the far clouds (1 as baked, 0 grey): the afterglow reads rose and mauve
 * rather than a flat, saturated red.
 */
export const DUSK_CLOUD_SATURATION = 0.6;

/**
 * The light on the live sea of clouds and the wisps, in the same units as the baked sky: the low sun (softer than
 * the bare sunlight, as light that has wandered through cloud), the sky above, the shade below.
 */
export const SEA_SUN_LIGHT = [2.4, 1.15, 0.55] as const;
export const SEA_SKY_LIGHT = [0.28, 0.32, 0.62] as const;
export const SEA_SHADE_LIGHT = [0.11, 0.11, 0.24] as const;
/** The same three at dusk, when the sun has set: the last red glow on the clouds, and a deep blue sky. */
export const SEA_SUN_LIGHT_END = [0.45, 0.1, 0.05] as const;
export const SEA_SKY_LIGHT_END = [0.07, 0.07, 0.17] as const;
export const SEA_SHADE_LIGHT_END = [0.03, 0.025, 0.07] as const;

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
/** The space kept clear round the player's path, in metres either side, so wisps pass beside them, not through. */
export const WISP_CLEAR = 10;

/**
 * The sun's shafts: how bright the beams are added over the finished frame, and their colour (warm white, as
 * light through dawn haze).
 */
export const SHAFT_STRENGTH = 0.5;
export const SHAFT_TINT = [1.0, 0.86, 0.66] as const;

/** The camera's exposure: how bright the baked radiance is drawn before it is tone mapped. */
export const EXPOSURE = 0.6;
/** The exposure at dusk: higher, as an eye adapts, so the end is darker but not black. */
export const EXPOSURE_END = 1.6;
