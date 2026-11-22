/**
 * Sound. Effects are generated with Stable Audio 3 (see scripts/README.md), the wind comes from the Sonniss
 * GDC 2026 bundle; scripts/import-sfx.mjs brings them into public/sfx/, listed in its manifest.
 */

/** The list of sound effects and their takes. */
export const SFX_MANIFEST = "sfx/manifest.json";
/** The whole game's volume, 0 to 1. */
export const MASTER_VOLUME = 0.8;
/** The key that mutes and unmutes the sound (the button in the HUD's bottom-right corner does too). */
export const MUTE_KEY = "m";
/** Where the player's choice to mute is kept in the browser, so it holds across visits. */
export const MUTE_STORAGE = "serpents-spine.muted";

/**
 * Footsteps: how loud, and how much each step's pitch and loudness wander (so no two in a row sound the same).
 * Running flat out they are a little louder and higher; a landing from a jump is louder and lower.
 */
export const FOOTSTEP_VOLUME = 0.45;
export const FOOTSTEP_PITCH_SPREAD = 0.08;
export const FOOTSTEP_VOLUME_SPREAD = 0.2;

/**
 * The wind: always there, high in the sky. Its loudness at an easy run, how much louder (and a little higher) it gets
 * running flat out, and how loud it rises in a fall or a tumble. It eases between levels over WIND_EASE seconds.
 */
export const WIND_VOLUME = 0.32;
export const WIND_FAST = 0.27;
export const WIND_FALL = 0.8;
export const WIND_EASE = 0.4;

/**
 * The runner's breath, panting under the run: its loudness at an easy run, and how much louder (and a little quicker)
 * it gets flat out. It falls silent in a fall or a tumble, where the wind takes over.
 */
export const BREATH_VOLUME = 0.1;
export const BREATH_FAST = 0.15;
/** In a jump the breath is held: it dips to this share of its level while in the air. */
export const BREATH_HELD = 0.2;
/**
 * A jump's effort as the runner pushes off: a sharp exhale, cut from the same panting as the breath (so one voice),
 * how loud, and how much its pitch wanders.
 */
export const JUMP_EFFORT_VOLUME = 0.5;
export const JUMP_EFFORT_SPREAD = 0.06;
/**
 * A slide: boots scraping over gritty stone. How loud at an easy run (louder flat out), and how much its pitch wanders.
 */
export const SLIDE_VOLUME = 0.4;
export const SLIDE_FAST = 0.2;
export const SLIDE_SPREAD = 0.08;
/**
 * Running into a gap's far face: a heavy body blow (from the Sonniss bundle), played a little low for the weight of
 * stone, how loud at full speed (quieter when slower), and how much its pitch wanders.
 */
export const WALL_HIT_VOLUME = 0.9;
export const WALL_HIT_PITCH = 0.82;
export const WALL_HIT_SPREAD = 0.06;
/**
 * Slamming into a ring is heavier, and cleaner: the blow with its hiss cut off above WALL_HIT_LOWPASS (Hz), and under
 * it a thump made in the browser (no recording, so no noise): how loud, and a quieter one for the back and head
 * landing on the road a moment later. Kept low enough together that they never add up past full scale and clip.
 */
export const WALL_HIT_RING_VOLUME = 0.75;
export const WALL_HIT_LOWPASS = 2500;
export const WALL_HIT_THUMP_VOLUME = 0.42;
export const WALL_HIT_LAND_VOLUME = 0.3;

/**
 * The music at the end of the run: one earthy, driving Chinese-style piece (generated with Stable Audio 3) about a hard climb ending in success, which builds to a full
 * finale as the runner comes to rest at the head. It is started softly when the runner begins to
 * slow for the head (it fades in over MUSIC_FADE_IN seconds to MUSIC_ENDING_VOLUME), and faded out over MUSIC_FADE_OUT
 * seconds if the run ends or starts over. Its file starts to download once the run is MUSIC_PREFETCH_FROM of the way along
 * (0 to 1), so it is ready by the time it is wanted.
 */
export const MUSIC_ENDING_FILE = "sfx/music/ending.mp3";
export const MUSIC_ENDING_VOLUME = 0.55;
export const MUSIC_FADE_IN = 6;
/** The music starts this many metres before the end of the run: a little before the runner begins to slow (ARRIVE_FROM). */
export const MUSIC_ENDING_FROM = 42;
export const MUSIC_FADE_OUT = 2.5;
export const MUSIC_PREFETCH_FROM = 0.8;

/** The sunglasses' sounds, made in the browser: the arm's swish, the frame's click on the face, and a small settle. */
export const GLASSES_SWISH_VOLUME = 0.16;
export const GLASSES_CLICK_VOLUME = 0.3;
