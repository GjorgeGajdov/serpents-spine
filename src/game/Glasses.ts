import {
  GLASSES_PUT_ON_TIME,
  GLASSES_TAKE_OFF_TIME,
  GLASSES_TINT_IN,
  GLASSES_TINT_OUT,
} from "../constants";

/** A moment of the animation that makes a sound. */
export type GlassesCue = "reach" | "seat" | "settle" | "lift" | "away";

/** The progress at which each cue sounds, putting on and taking off. */
const PUT_ON_CUES: [number, GlassesCue][] = [
  [0.04, "reach"],
  [0.62, "seat"],
  [0.72, "settle"],
];
const TAKE_OFF_CUES: [number, GlassesCue][] = [
  [0.26, "lift"],
  [0.5, "reach"],
  [0.86, "away"],
];
/** The progress at which the shade comes in (the glasses reach the eyes) and goes (they leave them). */
const SHADE_IN_AT = 0.6;
const SHADE_OUT_AT = 0.3;
/** The stretch of progress over which the view blinks dark, putting on and taking off. */
const BLINK_PUT_ON = [0.5, 0.8];
const BLINK_TAKE_OFF = [0.22, 0.5];

/** An eased 0 to 1 over the stretch from `a` to `b`. */
function ease(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * How dark the shade is at a point of the animation: it comes in as the glasses cross the eyes (under the blink's peak)
 * and goes out in the blink of taking them off, so it is never seen fading on its own after the arm is done.
 */
function tintAt(progress: number, putting: boolean): number {
  return putting ? ease(0.5, 0.68, progress) : 1 - ease(0.28, 0.46, progress);
}

/**
 * The sunglasses' state: whether they are on, the arm's animation putting them on or taking them off, and how dark the
 * shade over the world is (eased, so it comes and goes smoothly). It knows nothing of how it is drawn: `Hands` draws the
 * arm from `progress`, the HUD draws the shade from `tint`, and the game plays the cues' sounds.
 */
export class Glasses {
  /** The glasses are on the face (or being put on: the shade is on its way). */
  worn = false;
  /** How far through the animation, 0 to 1, or -1 when none is running. */
  progress = -1;
  /** The animation running is putting them on (else taking them off). */
  putting = false;
  /** How dark the shade is, 0 to 1: it follows the animation while one runs, and eases otherwise. */
  tint = 0;
  private cued = 0;

  /**
   * How dark the view is for a moment as the glasses cross the eyes, 0 to 1: a blink, peaking as they are seated (or as they
   * are drawn off), like the flash of a blow.
   */
  get blink(): number {
    if (this.progress < 0) return 0;
    const [from, to] = this.putting ? BLINK_PUT_ON : BLINK_TAKE_OFF;
    const t = (this.progress - from) / (to - from);
    return t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t);
  }

  constructor(private onCue: (cue: GlassesCue) => void) {}

  /** Whether an animation is running. */
  get busy(): boolean {
    return this.progress >= 0;
  }

  /** Start the animation to put the glasses on or take them off. */
  start(put: boolean) {
    this.putting = put;
    this.progress = 0;
    this.cued = 0;
  }

  /** Put them on or take them off at once, with no arm: the shade follows by its own easing. */
  set(worn: boolean) {
    this.worn = worn;
    this.progress = -1;
  }

  /** Jump to a state with no easing at all (a new run, a frozen picture for dev work). */
  snap(worn: boolean) {
    this.set(worn);
    this.tint = worn ? 1 : 0;
  }

  /** Dev only: hold the animation at `progress`, with the glasses and the shade as they are there. */
  freeze(progress: number, putting: boolean) {
    this.putting = putting;
    this.progress = progress;
    this.cued = 99;
    this.worn = putting ? progress >= SHADE_IN_AT : progress < SHADE_OUT_AT;
    this.tint = tintAt(progress, putting);
  }

  /**
   * Each frame, `dt` seconds on. `free`: the arm is free to do this (not in a jump, a slide, a crash or a fall); if it
   * stops being, the animation ends at once with the glasses on or off as it was heading.
   */
  update(dt: number, free: boolean) {
    if (this.progress >= 0) {
      if (!free) {
        this.worn = this.putting;
        this.progress = -1;
      } else {
        const time = this.putting ? GLASSES_PUT_ON_TIME : GLASSES_TAKE_OFF_TIME;
        this.progress += dt / time;
        const cues = this.putting ? PUT_ON_CUES : TAKE_OFF_CUES;
        while (this.cued < cues.length && this.progress >= cues[this.cued][0])
          this.onCue(cues[this.cued++][1]);
        if (this.putting && this.progress >= SHADE_IN_AT) this.worn = true;
        if (!this.putting && this.progress >= SHADE_OUT_AT) this.worn = false;
        if (this.progress >= 1) {
          this.progress = -1;
          this.worn = this.putting;
        }
      }
    }
    if (this.progress >= 0) {
      // The shade comes and goes under the blink, so it is done by the time the view clears.
      this.tint = tintAt(this.progress, this.putting);
      return;
    }
    const target = this.worn ? 1 : 0;
    const rate = this.worn ? GLASSES_TINT_IN : GLASSES_TINT_OUT;
    this.tint += (target - this.tint) * (1 - Math.exp(-dt * rate));
    if (Math.abs(this.tint - target) < 0.002) this.tint = target;
  }
}
