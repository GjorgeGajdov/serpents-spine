/**
 * Sound. Effects are generated with Stable Audio 3 (the owner's local Audio Studio) and imported by
 * scripts/import-sfx.mjs into public/sfx/, listed in its manifest.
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
