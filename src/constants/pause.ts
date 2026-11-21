/**
 * The pause: Esc stops the run where it stands, and Esc or Enter carries on. The run also pauses when the window
 * loses focus (another tab or window), so it never runs on unseen.
 */

/** The key that pauses the run, and resumes it (as the browser names it, in lower case). */
export const PAUSE_KEY = "escape";
/** Keys that resume a paused run. */
export const RESUME_KEYS: readonly string[] = ["escape", "enter"];
/**
 * While paused the world is darkened to this share of its light (by the exposure, free), and a soft dark frame closes in
 * round the edges, so the pause card reads over it and the pause looks like nothing else (the sunglasses only dim).
 */
export const PAUSE_DIM = 0.6;
/**
 * The frame round the edge while paused (hud/Shade.ts): its colour (red, green, blue), how dark it is at the very edge (0 to
 * 1), and how far in it starts (the share of the way from the middle to the edge: lower reaches further in).
 */
export const PAUSE_VIGNETTE_COLOUR = [0.01, 0.015, 0.03] as const;
export const PAUSE_VIGNETTE = 0.85;
export const PAUSE_VIGNETTE_INNER = 0.72;

/**
 * When a run ends (a fall, or a crash into a ring) the screen goes black and a card waits for the player: Enter or Space
 * (or a tap) tries again. The keys are ignored for DEATH_HOLD seconds after the card appears, so a key still held from
 * the fall does not skip it. The run then comes back from black over RESTART_FADE seconds.
 */
export const RETRY_KEYS: readonly string[] = ["enter", " "];
/** The key for a start from the tail, once the card also offers to carry on from where the run ended. */
export const FROM_START_KEY = "r";
export const DEATH_HOLD = 0.6;
export const RESTART_FADE = 0.5;

/** Where the card's "Open source" link goes: the project's repository. */
export const REPO_URL = "https://github.com/GjorgeGajdov/serpents-spine";
