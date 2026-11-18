import {
  CALIBRATION_FRAMES,
  CALIBRATION_GIVE_UP,
  CALIBRATION_LONGEST,
  CALIBRATION_QUICK,
  CALIBRATION_QUICK_FRAMES,
  CALIBRATION_SETTLE,
} from "../constants";

/**
 * Measures the device behind the loading screen. The game draws its real scene at a level; the calibrator times
 * CALIBRATION_FRAMES frames (after CALIBRATION_SETTLE frames to settle) and, if the median is too slow, asks for the
 * next level down and times that, until one holds or level 0 is reached. It can only step down: on a 60 Hz screen a
 * frame cannot be shorter than 16.7 ms, so it cannot tell a device with room to spare from one that just keeps up.
 *
 * It must always finish, however slow the device is:
 * - a frame is never thrown away for being long (that would leave a very slow device measuring nothing for ever); a
 *   single long frame is counted as CALIBRATION_LONGEST milliseconds, so one hitch cannot swing a median of many;
 * - a level that is hopeless (the median of its first CALIBRATION_QUICK_FRAMES frames is over CALIBRATION_QUICK times the
 *   limit) is given up on at once, without timing all of them;
 * - after CALIBRATION_GIVE_UP milliseconds in all it settles on level 0.
 *
 * Call `frame` with each frame's length in milliseconds. `apply(level)` is called when it changes the level.
 */
export class Calibrator {
  private frames = new Float32Array(CALIBRATION_FRAMES);
  private scratch = new Float32Array(CALIBRATION_FRAMES);
  private seen = 0;
  private count = 0;
  /** How long the calibration has taken in all (milliseconds). */
  private elapsed = 0;
  /** How many levels have been tried (for the loading bar), and how many there are to try at most. */
  private tried = 0;
  private readonly most: number;
  done = false;

  constructor(
    public level: number,
    private apply: (level: number) => void,
    /** The median frame length (milliseconds) above which the level goes down (the profile's `calibrateMs`). */
    private okMs: number,
  ) {
    this.most = level + 1;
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
    if (this.elapsed > CALIBRATION_GIVE_UP && this.level > 0) {
      this.level = 0;
      this.apply(0);
      this.done = true;
      return;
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
    if (
      this.level === 0 ||
      (!early && this.medianOf(this.count) <= this.okMs)
    ) {
      this.done = true;
      return;
    }
    this.level--;
    this.tried++;
    this.seen = 0;
    this.count = 0;
    this.apply(this.level);
  }

  /** The median of the first `n` frames of the window (a scratch copy, sorted in place: nothing is allocated). */
  private medianOf(n: number): number {
    const part = this.scratch.subarray(0, n);
    part.set(this.frames.subarray(0, n));
    part.sort();
    return part[n >> 1];
  }
}
