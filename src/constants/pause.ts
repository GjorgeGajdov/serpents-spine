/**
 * The pause: Esc stops the run where it stands, and Esc or Enter carries on. The run also pauses when the window
 * loses focus (another tab or window), so it never runs on unseen.
 */

/** The key that pauses the run, and resumes it (as the browser names it, in lower case). */
export const PAUSE_KEY = "escape";
/** Keys that resume a paused run. */
export const RESUME_KEYS: readonly string[] = ["escape", "enter"];
/** While paused the world is darkened to this share of its light, so the pause card reads over it. */
export const PAUSE_DIM = 0.45;
