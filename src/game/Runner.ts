import { type PerspectiveCamera, Vector3 } from "three";
import {
  BALANCE_DAMP,
  BALANCE_DRIFT,
  BALANCE_DRIFT_BACK,
  BALANCE_DRIFT_MAX,
  BALANCE_GUST,
  BALANCE_LEAN_CURVE,
  BALANCE_PUSH,
  BALANCE_ROLL,
  BALANCE_SHIFT,
  BALANCE_SINK,
  BALANCE_SLOPE,
  BALANCE_SPEED_POWER,
  BALANCE_TIP,
  BALANCE_TREMBLE,
  BALANCE_TREMBLE_SIZE,
  CAMERA_PITCH,
  EYE_HEIGHT,
  FALL_DROP,
  FALL_RESTART_SPEED,
  FALL_TIME,
  FOV_BASE,
  FOV_PER_SPEED,
  JUMP_HEIGHT,
  JUMP_TIME,
  RUN_LENGTH,
  SLIDE_DROP,
  SLIDE_TIME,
  SPEED_FAST,
  SPEED_RESPONSE,
  SPEED_RUN,
  STEP_BOB,
  STEP_RATE,
} from "../constants";
import { Balance } from "./Balance";
import type { Input } from "./Input";
import { run } from "./run";
import type { SerpentFrame } from "./types";

const DEG = Math.PI / 180;

/** What the runner runs along: the serpent's back. */
interface Track {
  /** The body's radius, in metres: the back is this far out from the centre line. */
  radius: number;
  place(s: number, out: SerpentFrame): void;
}

/** Scratch: where the back is under the runner, refilled each frame. */
const under: SerpentFrame = {
  centre: new Vector3(),
  forward: new Vector3(),
  up: new Vector3(),
  right: new Vector3(),
};

/** 0 below a, 1 above b, smooth between. */
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * The player's run along the serpent's back, and the camera that shows it.
 *
 * The player runs forward on their own; W speeds them up, and nothing slows them down. Space jumps and S slides
 * (low, under things), each only from the ground. They must keep their balance with A and D (Balance): the faster
 * they run, the harder it is. If the balance reaches either end, they slide off that side and fall toward the
 * clouds; the view darkens and the run starts again from the tail. (How falls and the end of the run work in the
 * finished game is still open.)
 */
export class Runner {
  /**
   * The run's tunable numbers, named for their constants in src/constants. The game reads them from here, so the
   * dev tools can change them while it runs; in a built game they are just the constants.
   */
  readonly settings = {
    SPEED_RUN,
    SPEED_FAST,
    SPEED_RESPONSE,
    JUMP_HEIGHT,
    JUMP_TIME,
    SLIDE_TIME,
    SLIDE_DROP,
    BALANCE_TIP,
    BALANCE_GUST,
    BALANCE_SLOPE,
    BALANCE_PUSH,
    BALANCE_DAMP,
    BALANCE_SPEED_POWER,
    FALL_TIME,
    FALL_DROP,
    FALL_RESTART_SPEED,
    RUN_LENGTH,
    CAMERA_PITCH,
    EYE_HEIGHT,
    FOV_BASE,
    FOV_PER_SPEED,
    STEP_BOB,
    STEP_RATE,
    BALANCE_ROLL,
    BALANCE_LEAN_CURVE,
    BALANCE_SHIFT,
    BALANCE_SINK,
    BALANCE_TREMBLE,
    BALANCE_TREMBLE_SIZE,
    BALANCE_DRIFT,
    BALANCE_DRIFT_BACK,
    BALANCE_DRIFT_MAX,
  };
  /** Metres a second, and metres travelled along the serpent since its tail. */
  speed = SPEED_RUN;
  travelled = 0;
  /**
   * How dark the view is, 0 to 1, as a fall ends and the player is put back: the game lowers the camera's
   * exposure by it.
   */
  darkness = 0;
  /** How high the player is off the back in a jump, in metres (0 on the ground). */
  height = 0;
  /** How far down into a slide the player is, 0 (standing) to 1 (all the way down). */
  low = 0;
  /**
   * Footfalls so far, counted up each time a foot meets the ground (each low point of the stride's bob, and a
   * landing from a jump), so the game can play a step for each. `landed` says whether the last one was a landing.
   */
  footfalls = 0;
  landed = false;
  /** Which footfall of the stride the runner is on (it changes as a foot comes down). */
  private foot = 0;
  /** Seconds into a jump and into a slide, or -1 when not in one. */
  private jumping = -1;
  private sliding = -1;
  /** Whether Space and S were held last frame: a jump or slide starts when its key goes down, not while held. */
  private jumpHeld = false;
  private slideHeld = false;
  private balance = new Balance(this.settings);
  private stride = 0;
  private fov = 0;
  /** Seconds into a fall, or -1 when on the serpent's back. */
  private falling = -1;
  /** What the hands show (see Hands): refilled each frame, never replaced. */
  readonly handsState = { pace: 1, balance: 0, falling: -1, stride: 0 };
  /** Which way the fall goes: -1 off the left side, 1 off the right. */
  private fallSide = 1;
  /** A clock for the tremble near the end of the dial. */
  private shake = 0;
  /** How far across the back from the spine the player is, in metres (positive: right), and how fast it changes. */
  private across = 0;
  private acrossRate = 0;
  /**
   * A fall carries on the motion the player had: how far they have gone on forward since it began and how fast
   * (metres, metres a second), how far they have dropped and how fast, and how far the view has tumbled and how
   * fast (radians, radians a second).
   */
  private fallForward = 0;
  private fallSpeed = 0;
  private fallDrop = 0;
  private fallDropRate = 0;
  private fallRoll = 0;
  private fallRollRate = 0;
  /** The body's radius, from the track, for the back's curve. */
  private radius = 5.5;

  /**
   * Advance by `dt` seconds. The run's state (speed, distance, balance) only moves while `live`: not on the
   * loading screen, and not when a dev option is holding it still.
   */
  update(dt: number, input: Input, live: boolean) {
    const s = this.settings;
    if (!live) {
      // Held still (dev) or loading: show the run as it stands.
      this.travelled = run.distance * s.RUN_LENGTH;
      this.balance.value = run.balance;
      return;
    }

    this.shake += dt * 36;
    if (this.falling >= 0) {
      this.fall(dt);
    } else {
      const target = input.has("w") ? s.SPEED_FAST : s.SPEED_RUN;
      this.speed += (target - this.speed) * Math.min(1, dt * s.SPEED_RESPONSE);
      // The run ends behind the serpent's head (what happens there is still to come).
      this.travelled = Math.min(s.RUN_LENGTH, this.travelled + this.speed * dt);
      this.moves(dt, input);
      // Feet only fall on the ground. A foot comes down at each low point of the bob (sin(stride) = 0).
      if (this.jumping < 0 && this.sliding < 0) {
        this.stride +=
          dt * s.STEP_RATE * Math.sqrt(Math.max(0, this.speed) * s.SPEED_RUN);
        const foot = Math.floor(this.stride / Math.PI);
        if (foot !== this.foot) {
          this.foot = foot;
          this.footfalls++;
          this.landed = false;
        }
      }

      // Drift across the back with the lean, and back toward the spine once upright.
      const b = this.balance.value;
      const lean = Math.sign(b) * Math.abs(b) ** s.BALANCE_LEAN_CURVE;
      const most = s.BALANCE_DRIFT_MAX * this.radius;
      const before = this.across;
      this.across +=
        (s.BALANCE_DRIFT * lean - s.BALANCE_DRIFT_BACK * this.across) * dt;
      this.across = Math.max(-most, Math.min(most, this.across));
      this.acrossRate = dt > 0 ? (this.across - before) / dt : 0;
      // Off the spine, the back's curve tilts the footing that way.
      const tilt = this.across / this.radius;

      const push = (input.has("d") ? 1 : 0) - (input.has("a") ? 1 : 0);
      if (this.balance.update(dt, this.speed, tilt, push)) {
        this.startFall();
      }
    }

    // The distance is where the player is: the faster the run, the sooner the head (and the sunset).
    run.distance = this.travelled / s.RUN_LENGTH;
    run.speed = this.falling >= 0 ? this.fallSpeed : this.speed;
    run.balance = this.balance.value;
    const h = this.handsState;
    h.pace = this.speed / s.SPEED_RUN;
    h.balance = this.balance.value;
    h.falling = this.falling;
    h.stride = this.stride;
  }

  /** Jumping and sliding: each starts when its key goes down, from the ground, and runs its course. */
  private moves(dt: number, input: Input) {
    const s = this.settings;
    const jump = input.has(" ");
    const slide = input.has("s");
    const grounded = this.jumping < 0 && this.sliding < 0;
    if (jump && !this.jumpHeld && grounded) this.jumping = 0;
    else if (slide && !this.slideHeld && grounded) this.sliding = 0;
    this.jumpHeld = jump;
    this.slideHeld = slide;

    if (this.jumping >= 0) {
      this.jumping += dt;
      // A thrown body's arc: up and down again over JUMP_TIME, peaking at JUMP_HEIGHT.
      const t = Math.min(1, this.jumping / s.JUMP_TIME);
      this.height = 4 * s.JUMP_HEIGHT * t * (1 - t);
      if (t >= 1) {
        this.jumping = -1;
        this.height = 0;
        this.footfalls++;
        this.landed = true;
      }
    }
    if (this.sliding >= 0) {
      this.sliding += dt;
      // Down quickly, held low, and up again at the end.
      const t = this.sliding;
      this.low =
        smooth(0, 0.15, t) * (1 - smooth(s.SLIDE_TIME - 0.25, s.SLIDE_TIME, t));
      if (t >= s.SLIDE_TIME) {
        this.sliding = -1;
        this.low = 0;
      }
    }
  }

  /** Stop any jump or slide (a fall, or the run starting over). */
  private settle() {
    this.jumping = -1;
    this.sliding = -1;
    this.height = 0;
    this.low = 0;
  }

  /** Go over the side, carrying on the motion the player had: their speed, their drift and their lean. */
  private startFall() {
    const s = this.settings;
    this.settle();
    this.falling = 0;
    this.fallSide = Math.sign(this.balance.value) || 1;
    this.fallForward = 0;
    this.fallSpeed = this.speed;
    this.fallDrop = 0;
    // A little hop up off the back, bigger the faster the run.
    this.fallDropRate = -(1.2 + 0.25 * this.speed);
    this.fallRoll = 0;
    // The view was rolling with the balance as it tipped: keep rolling at that rate.
    this.fallRollRate =
      this.balance.rate * s.BALANCE_ROLL * s.BALANCE_LEAN_CURVE;
    // Sliding off at least as fast as the drift was going, the way it was going.
    this.acrossRate = this.fallSide * Math.max(Math.abs(this.acrossRate), 1);
  }

  /** A fall in progress: the view darkens toward its end, then the player is put back on the serpent's back. */
  private fall(dt: number) {
    const s = this.settings;
    this.falling += dt;
    // On forward with the run's momentum: the air hardly slows it, so a fast fall goes far ahead.
    this.fallForward += this.fallSpeed * dt;
    this.fallSpeed *= Math.exp(-dt / 5);
    // Gravity pulls them on over the side: with the forward speed, the path runs diagonally.
    this.acrossRate += this.fallSide * 4.5 * dt;
    this.across += this.acrossRate * dt;
    // Up off the back with the hop, then down; faster once clear of the flank.
    const pull = (2 * s.FALL_DROP) / (s.FALL_TIME * s.FALL_TIME);
    const clear = Math.abs(this.across) > this.radius * 0.95 ? 1.6 : 0.8;
    this.fallDropRate += pull * clear * dt;
    this.fallDrop += this.fallDropRate * dt;
    // The tumble carries on the lean's roll, and speeds up.
    this.fallRollRate += this.fallSide * 1.6 * dt;
    this.fallRoll += this.fallRollRate * dt;
    this.darkness = smooth(s.FALL_TIME * 0.55, s.FALL_TIME, this.falling);
    if (this.falling < s.FALL_TIME) return;
    this.falling = -1;
    this.darkness = 0;
    this.balance.reset();
    this.across = 0;
    this.acrossRate = 0;
    this.speed = s.FALL_RESTART_SPEED;
    // A fall sends the player back to the serpent's tail: the run starts over (the sky with it).
    this.travelled = 0;
  }

  /** Put the camera where the runner's eyes are: on the serpent's back, `travelled` metres along it. */
  applyTo(camera: PerspectiveCamera, track: Track) {
    const s = this.settings;
    track.place(this.travelled, under);
    this.radius = track.radius;
    // Footfalls: the faster the run, the deeper the bob (none in the air or in a slide).
    const bob =
      this.falling >= 0 || this.jumping >= 0 || this.sliding >= 0
        ? 0
        : Math.abs(Math.sin(this.stride)) *
          s.STEP_BOB *
          Math.min(1, this.speed / s.SPEED_RUN);
    // The lean: it grows with the balance, faster toward the end of the dial, so the view shows the danger the
    // needle shows. The body shifts out over that side and sinks a little, as a body leaning out does.
    const b = run.balance;
    const lean = Math.sign(b) * Math.abs(b) ** s.BALANCE_LEAN_CURVE;
    // Standing on the round back, `across` metres from the spine: a little lower where it curves away.
    // Past the flank (in a fall), they leave the curve and go straight on out.
    const most = 1.25;
    const angle = Math.max(-most, Math.min(most, this.across / track.radius));
    const beyond = this.across - angle * track.radius;
    camera.position
      .copy(under.centre)
      .addScaledVector(under.up, track.radius * Math.cos(angle))
      .addScaledVector(under.right, track.radius * Math.sin(angle) + beyond)
      .addScaledVector(
        under.up,
        s.EYE_HEIGHT +
          bob +
          this.height -
          s.SLIDE_DROP * this.low -
          s.BALANCE_SINK * b * b,
      )
      .addScaledVector(under.right, s.BALANCE_SHIFT * lean);
    // Face the way the back runs, climbing and diving with it; look a little down the way ahead, lean into the
    // balance, and widen the view with speed.
    camera.rotation.y = Math.atan2(-under.forward.x, -under.forward.z);
    // In a slide the body leans back, so the view tips up a little.
    camera.rotation.x =
      Math.asin(under.forward.y) - s.CAMERA_PITCH * DEG + 0.07 * this.low;
    // Lean with the balance.
    camera.rotation.z = -lean * s.BALANCE_ROLL;
    // Near the end of the dial, a tremble: the warning before a fall.
    const danger = Math.max(
      0,
      (Math.abs(b) - s.BALANCE_TREMBLE) / (1 - s.BALANCE_TREMBLE),
    );
    if (danger > 0 && this.falling < 0) {
      const size = s.BALANCE_TREMBLE_SIZE * danger * danger;
      camera.rotation.z += size * Math.sin(this.shake * 1.7);
      camera.rotation.x += size * 0.6 * Math.sin(this.shake * 2.3 + 1);
    }

    if (this.falling >= 0) {
      // The fall carries on the run: on forward the way the serpent was heading, over the side (placed above, by
      // `across`), down toward the clouds, the view tumbling on from the lean and tipping toward the drop.
      camera.position.addScaledVector(under.forward, this.fallForward);
      camera.position.y -= this.fallDrop;
      camera.rotation.z -= this.fallRoll;
      camera.rotation.x -= 0.9 * smooth(0.4, 1.8, this.falling);
      // Look the way the body is going: forward and over to the side, a diagonal.
      const heading = Math.atan2(
        Math.abs(this.acrossRate),
        Math.max(0.5, this.fallSpeed),
      );
      camera.rotation.y -= this.fallSide * heading * 0.6;
    }

    const fov =
      s.FOV_BASE + Math.min(this.speed, s.SPEED_FAST) * s.FOV_PER_SPEED;
    if (Math.abs(fov - this.fov) > 0.02) {
      this.fov = fov;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }
}
