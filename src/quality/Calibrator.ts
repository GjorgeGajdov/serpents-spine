import {
  CALIBRATION_FRAMES,
  CALIBRATION_GIVE_UP,
  CALIBRATION_LONGEST,
  CALIBRATION_QUICK,
  CALIBRATION_QUICK_FRAMES,
  CALIBRATION_SETTLE,
  CALIBRATION_UP_BEFORE,
} from "../constants";

/**
 * Measures the device behind the loading screen. The game draws its real scene at a level; the calibrator times
 * CALIBRATION_FRAMES frames (after CALIBRATION_SETTLE frames to settle) and, if the median is too slow, asks for the
 * next level down and times that, until one holds or level 0 is reached.
 *
 * Once a level holds it also tries UP, as far as the profile's `ceiling` allows: a 60 Hz screen cannot show spare power (a
 * frame cannot be shorter than 16.7 ms), so the only way to know a level above would hold is to draw it and look. A level
 * above is kept only if its frames hold; otherwise it goes back to the last level that did. It only starts such a try while
 * the measuring has taken less than CALIBRATION_UP_BEFORE milliseconds, so a slow device is not kept waiting for it.
 *
 * It must always finish, however slow the device is:
 * - a frame is never thrown away for being long (that would leave a very slow device measuring nothing for ever); a
 *   single long frame is counted as CALIBRATION_LONGEST milliseconds, so one hitch cannot swing a median of many;
 * - a level that is hopeless (the median of its first CALIBRATION_QUICK_FRAMES frames is over CALIBRATION_QUICK times the
 *   limit) is given up on at once, without timing all of them;
 * - after CALIBRATION_GIVE_UP milliseconds in all it settles: on level 0 while still stepping down, or on the last level
 *   that held while trying up.
 *
 * Call `frame` with each frame's length in milliseconds. `apply(level)` is called when it changes the level.
 */
export class Calibrator {
  private frames = new Float32Array(CALIBRATION_FRAMES);
  private scratch = new Float32Array(CALIBRATION_FRAMES);
  private seen = 0;
  private count = 0;
  /** How long the calibration has taken in all (milliseconds). */
  elapsed = 0;
  /** How many levels have been tried (for the loading bar), and how many there are to try at most. */
  private tried = 0;
  private readonly most: number;
  /** Trying levels above the one that held (the last that held is `good`). */
  private up = false;
  private good: number;
  /** A try at a level above did not hold: the game then waits longer before trying again while it is played. */
  upFailed = false;
  done = false;

  constructor(
    public level: number,
    private apply: (level: number) => void,
    /** The median frame length (milliseconds) above which the level goes down (the profile's `calibrateMs`). */
    private okMs: number,
    /** The highest level it may try (the profile's `ceiling`). */
    private ceiling = level,
  ) {
    this.good = level;
    this.most = level + 1 + Math.max(0, ceiling - level);
  }

  /** How far through the levels it may have to test, 0 to 1 (the bar moves a little with each frame measured). */
  get progress(): number {
    const within = Math.min(
      1,
      (this.seen + this.count) / (CALIBRATION_SETTLE + CALIBRATION_FRAMES),
    );
    return Math.min(1, (this.tried + within) / this.most);
  }

  frame(rawMs: number) {
    if (this.done) return;
    const ms = Math.min(rawMs, CALIBRATION_LONGEST);
    this.elapsed += rawMs;
    if (this.elapsed > CALIBRATION_GIVE_UP) {
      if (this.up) {
        this.settleUp(false);
        return;
      }
      if (this.level > 0) {
        this.level = 0;
        this.apply(0);
        this.done = true;
        return;
      }
    }
    if (this.seen < CALIBRATION_SETTLE) {
      this.seen++;
      return;
    }
    this.frames[this.count++] = ms;
    const full = this.count >= CALIBRATION_FRAMES;
    const early =
      this.count === CALIBRATION_QUICK_FRAMES &&
      this.medianOf(this.count) > this.okMs * CALIBRATION_QUICK;
    if (!full && !early) return;
    const median = this.medianOf(this.count);
    if (this.up) {
      // The level above holds if its median is under the limit and not even its slowest tenth is far over it.
      const slowest = this.scratch[Math.floor(this.count * 0.9)];
      this.settleUp(
        !early && median <= this.okMs && slowest <= this.okMs * 1.5,
      );
      return;
    }
    const held = !early && median <= this.okMs;
    if (this.level === 0 || held) {
      this.good = this.level;
      this.tryUp(held);
      return;
    }
    // This level did not hold: it is not tried again on the way up.
    this.ceiling = Math.min(this.ceiling, this.level - 1);
    this.level--;
    this.tried++;
    this.seen = 0;
    this.count = 0;
    this.apply(this.level);
  }

  /** The level that held is settled: try the one above it if it may and there is time, else finish. */
  private tryUp(held: boolean) {
    if (
      !held ||
      this.level >= this.ceiling ||
      this.elapsed > CALIBRATION_UP_BEFORE
    ) {
      this.done = true;
      return;
    }
    this.up = true;
    this.level++;
    this.tried++;
    this.seen = 0;
    this.count = 0;
    this.apply(this.level);
  }

  /** A level above has been judged: keep it (and try the next, if any), or go back to the last that held and finish. */
  private settleUp(holds: boolean) {
    if (holds) {
      this.good = this.level;
      this.tryUp(true);
      return;
    }
    this.upFailed = true;
    this.level = this.good;
    this.apply(this.good);
    this.done = true;
  }

  /** The median of the first `n` frames of the window (a scratch copy, sorted in place: nothing is allocated). */
  private medianOf(n: number): number {
    const part = this.scratch.subarray(0, n);
    part.set(this.frames.subarray(0, n));
    part.sort();
    return part[n >> 1];
  }
}
