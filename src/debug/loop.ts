/**
 * Numbers for the looping picture of a run (dev builds only; see `__loop` in Game and debug/options.ts).
 *
 * One loop slides one segment's length of road past (the segment repeats, so the end meets the start) while the runner takes
 * LOOP_STRIDES whole strides (a stride is two footfalls: the arms and the eyes follow it). The pace that makes both true at
 * once is where the game's stride rate (STEP_RATE x the square root of speed x SPEED_RUN) turns one segment into two
 * strides: about 13.5 metres a second, so hold the run at that speed (`?v=13.5`) to match the field of view.
 */

/** Whole strides in one loop. */
export const LOOP_STRIDES = 2;
/** The runner's pace in the loop: the speed it stands for over an easy run's (13.5 / 8). */
export const LOOP_PACE = 1.6875;
/** The far clouds sway this many degrees either side of where they are, round the loop. */
export const LOOP_CLOUD_SWAY = 1.5;
/** The sun's beams swell and fade by this share of their strength, round the loop. */
export const LOOP_GLOW = 0.25;
/** The light swells and fades by this share of the exposure, round the loop. */
export const LOOP_LIGHT = 0.03;
