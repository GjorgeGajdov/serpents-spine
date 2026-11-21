import {
  GOVERNOR_FRAMES,
  GOVERNOR_GAP,
  GOVERNOR_LONGEST,
  GOVERNOR_LONG_RUN,
  GOVERNOR_PROBE_AFTER,
  GOVERNOR_PROBE_ASK,
  GOVERNOR_PROBE_MAX,
  GOVERNOR_QUIET,
  GOVERNOR_SETTLE,
  GOVERNOR_STEPS,
} from "../constants";

/**
 * Watches how long frames take and moves the quality level, so a machine that was busy for a while (another program, a
 * hot phone) is not held back after it calms down, and one that cannot keep up is eased. It only reads the display's
 * own frame intervals; it changes how much is drawn, never how the game plays.
 *
 * - DOWN: when the median frame of a window is over `slowMs` twice in a row (at most GOVERNOR_STEPS times).
 * - UP: after GOVERNOR_PROBE_AFTER seconds of steady play at a level below its ceiling, it TRIES the next level up for
 *   a window. If the frames hold (the median well under `slowMs`, and no long frames) the level stays up and it tries
 *   again later; if not, it goes back at once and waits twice as long before the next try (up to GOVERNOR_PROBE_MAX), so a
 *   machine that really cannot do it costs one brief slow moment now and then, not a stutter. A 60 Hz screen cannot show
 *   spare power (a frame cannot be shorter than 16.7 ms), which is why it tries and looks instead of guessing.
 *
 * Call `frame` every animation frame with the frame's length in milliseconds and whether the frame counts (the game is
 * being played, in view and not paused). `step(level)` is called whenever it changes the level; `settled(level)` when a
 * level has proved itself (to be kept for the next visit).
 */
export class Governor {
  private frames = new Float32Array(GOVERNOR_FRAMES);
  private scratch = new Float32Array(GOVERNOR_FRAMES);
  private count = 0;
  /** Seconds of counted play so far, and when (in that time) the last change was. */
  private played = 0;
  private lastChange = Number.NEGATIVE_INFINITY;
  private steps = 0;
  /** Whether the last full window was already too slow (two in a row make a step down). */
  private slowBefore = false;
  /** Seconds the level has stood unchanged and steady; how long it must stand before the next try upward; trying now. */
  private steady = 0;
  private probeAfter = GOVERNOR_PROBE_AFTER;
  private probing = false;
  /** How many frames in a row have been longer than GOVERNOR_LONGEST. */
  private longRun = 0;

  constructor(
    private level: number,
    private step: (level: number) => void,
    /** The median frame length (milliseconds) above which a window is slow (the profile's `governMs`). */
    private slowMs: number,
    /** The highest level this device may use (its profile's). */
    private ceiling: number,
    private settled: (level: number) => void,
  ) {}

  /** Where the level stands after something else changed it (the calibration): count from here. */
  reset(level: number, probeAfter = GOVERNOR_PROBE_AFTER) {
    this.level = level;
    this.steady = 0;
    this.probing = false;
    this.probeAfter = probeAfter;
    this.count = 0;
  }

  frame(rawMs: number, counts: boolean) {
    if (!counts) {
      this.count = 0;
      this.slowBefore = false;
      this.longRun = 0;
      return;
    }
    // One long frame is a hitch or a switch of tab: it is skipped. A run of them is a device that really is that slow:
    // they count, as the longest frame that is believed.
    let ms = rawMs;
    if (ms > GOVERNOR_LONGEST) {
      this.longRun++;
      if (this.longRun < GOVERNOR_LONG_RUN) {
        this.count = 0;
        this.slowBefore = false;
        return;
      }
      ms = GOVERNOR_LONGEST;
    } else {
      this.longRun = 0;
    }
    this.played += ms / 1000;
    // The first seconds hold the first-use compiles and uploads; after a change, the new look settles.
    if (
      this.played < GOVERNOR_SETTLE ||
      this.played - this.lastChange < GOVERNOR_QUIET
    )
      return;
    this.steady += ms / 1000;
    this.frames[this.count++] = ms;
    if (this.count < GOVERNOR_FRAMES) return;
    this.count = 0;
    const median = this.median();
    const slow = median > this.slowMs;

    if (this.probing) {
      this.probing = false;
      // The level above held if its median is well under the limit and not even its slowest tenth is far over it.
      const held =
        median <= this.slowMs * 0.8 && this.slowest() <= this.slowMs * 1.5;
      if (held) {
        this.settled(this.level);
        this.probeAfter = GOVERNOR_PROBE_AFTER;
      } else {
        this.change(this.level - 1);
        this.probeAfter = Math.min(GOVERNOR_PROBE_MAX, this.probeAfter * 2);
      }
      this.steady = 0;
      return;
    }

    if (
      slow &&
      this.slowBefore &&
      this.level > 0 &&
      this.steps < GOVERNOR_STEPS &&
      this.played - this.lastChange >= GOVERNOR_GAP
    ) {
      this.steps++;
      this.change(this.level - 1);
      this.settled(this.level);
      this.steady = 0;
      return;
    }
    this.slowBefore = slow;
    if (slow) this.steady = 0;

    // Steady and below the ceiling: ask whether the level above would hold now.
    if (
      !slow &&
      this.level < this.ceiling &&
      this.steady >= this.probeAfter &&
      this.played - this.lastChange >= GOVERNOR_PROBE_ASK
    ) {
      this.probing = true;
      this.change(this.level + 1);
    }
  }

  private change(level: number) {
    this.level = level;
    this.lastChange = this.played;
    this.slowBefore = false;
    this.step(level);
  }

  /** The median of the window (no allocation: a scratch copy, sorted in place). */
  private median(): number {
    this.scratch.set(this.frames);
    this.scratch.sort();
    return this.scratch[GOVERNOR_FRAMES >> 1];
  }

  /** The frame at the ninetieth percentile of the window: how bad the slow ones were (the scratch copy is already sorted). */
  private slowest(): number {
    return this.scratch[Math.floor(GOVERNOR_FRAMES * 0.9)];
  }
}
