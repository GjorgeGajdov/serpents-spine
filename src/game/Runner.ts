import { type PerspectiveCamera, Vector3 } from "three";
import {
  ARRIVE_FROM,
  ARRIVE_STOP,
  ARRIVE_WALK_AT,
  ARRIVE_WALK_SPEED,
  BALANCE_DAMP,
  BALANCE_DRIFT,
  BALANCE_DRIFT_BACK,
  BALANCE_DRIFT_MAX,
  BALANCE_FALL_ACROSS,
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
  CRASH_BACK,
  CRASH_DROP,
  CRASH_RECOIL,
  CRASH_TIME,
  CRASH_TIP,
  EYE_HEIGHT,
  FALL_DROP,
  FALL_RESTART_SPEED,
  FALL_TIME,
  FOV_BASE,
  FOV_PER_SPEED,
  IRON_AVOID_REACH,
  IRON_AVOID_WIDTH,
  IRON_Z,
  JUMP_HEIGHT,
  JUMP_TIME,
  RESTART_FADE,
  RING_HALF_WIDTH,
  RING_SLIDE_CLEAR,
  RING_STOP_SHORT,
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

/** Scratch: the broken faces of the gap being fallen into. */
const gapNear: SerpentFrame = {
  centre: new Vector3(),
  forward: new Vector3(),
  up: new Vector3(),
  right: new Vector3(),
};
const gapFar: SerpentFrame = {
  centre: new Vector3(),
  forward: new Vector3(),
  up: new Vector3(),
  right: new Vector3(),
};
const offset = new Vector3();
/**
 * How close the eye can come to a gap's broken face, in metres: past the rock bulging from it (up to 0.4 m), with
 * room for the near edge of the view.
 */
const GAP_FACE_CLEAR = 0.75;

/** 0 below a, 1 above b, smooth between. */
/** How long into a crash the back and head hit the road, in seconds. */
const CRASH_LANDS = 1.2;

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
    ARRIVE_FROM,
    ARRIVE_WALK_AT,
    ARRIVE_WALK_SPEED,
    ARRIVE_STOP,
    JUMP_HEIGHT,
    JUMP_TIME,
    SLIDE_TIME,
    SLIDE_DROP,
    RING_SLIDE_CLEAR,
    CRASH_TIME,
    CRASH_RECOIL,
    CRASH_BACK,
    CRASH_DROP,
    CRASH_TIP,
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
    BALANCE_FALL_ACROSS,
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
  /** Jumps so far, counted up as each one leaves the ground, so the game can play the effort of it. */
  jumps = 0;
  /** The speed the runner had as the arrival began (it slows from there to a walk), or -1 before it. */
  private arriveSpeed = -1;
  /** Slides so far, counted up as each one starts, so the game can play the scrape of it. */
  slides = 0;
  /** Times the runner has hit a gap's far face, and how hard the last one was (0 to 1), for the sound of it. */
  wallHits = 0;
  wallHitStrength = 0;
  /** Whether the last blow was into a ring (a body slammed into a wall of stone), not a gap's far face. */
  wallHitHeavy = false;
  /** How many times a crash has landed them on the road (the thud, heard by Game). */
  crashLands = 0;
  /** Which footfall of the stride the runner is on (it changes as a foot comes down). */
  private foot = 0;
  /** Where the rings stand along the run (metres from the tail), in order: the game sets them from the obstacles. */
  rings: readonly number[] = [];
  /** Where the gaps in the body start (metres from the tail), in order, and how long each is: set by the game. */
  gaps: readonly number[] = [];
  gapLength = 4;
  /**
   * Whether the fall in progress is into a gap (straight down between its broken faces, not over the side), and how
   * far on it can carry them before the far face stops them (metres).
   */
  private gapFall = false;
  private fallRoom = 0;
  /** Where the gap being fallen into starts, in metres along. */
  private fallGap = 0;
  /** Which way a falling eye slides off the iron bar across the gap: +1 or -1 (right or left). */
  private ironSide = 1;
  /** The knock of hitting the gap's far face: 1 at the hit, dying away. */
  private jolt = 0;
  /**
   * Seconds into a crash into a ring, or -1; where along the run it happened; and how far the view has tipped back
   * (radians, taken off the pitch).
   */
  private crashing = -1;
  private crashFrom = 0;
  /** Where along the run the last ring was met (metres), a little before its face. */
  private ringContact = 0;
  private crashLanded = false;
  private spin = 0;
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
  readonly handsState = {
    pace: 1,
    balance: 0,
    falling: -1,
    crash: -1,
    hidden: false,
    stride: 0,
    slide: 0,
    jump: -1,
  };
  /** Which way the fall goes: -1 off the left side, 1 off the right. */
  private fallSide = 1;
  /** A clock for the tremble near the end of the dial. */
  private shake = 0;
  /** How far across the back from the spine the player is, in metres (positive: right), and how fast it changes. */
  private across = 0;
  private acrossRate = 0;
  /** The needle is at its end, waiting for the runner to be out far enough to fall; and how fast it was going outward then. */
  private pegged = false;
  private pegOut = 0;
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
  /**
   * The run has ended (a fall, or a crash into a ring) and the screen is black: it waits for `restart`. `reached` is how
   * far the player got, 0 to 1. After a restart the world comes back from black over RESTART_FADE seconds.
   */
  over = false;
  reached = 0;
  /** The run ended against a ring (a crash), not in a fall: the card after it says so. */
  knockedOut = false;
  private restarting = false;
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
    // After a restart the world comes back from black.
    if (this.restarting) {
      this.darkness = Math.max(0, this.darkness - dt / RESTART_FADE);
      if (this.darkness <= 0) this.restarting = false;
    }

    this.shake += dt * 36;
    if (this.falling >= 0) {
      this.fall(dt);
    } else if (this.crashing >= 0) {
      this.crash(dt);
    } else {
      // Arriving: from ARRIVE_FROM metres out the runner slows to a walk and walks on to a stop at the end.
      const arrive = this.arriving();
      const target =
        input.has("w") && arrive === 0 ? s.SPEED_FAST : s.SPEED_RUN;
      this.speed += (target - this.speed) * Math.min(1, dt * s.SPEED_RESPONSE);
      if (arrive > 0) this.speed = Math.min(this.speed, this.arrivalSpeed());
      // The run ends behind the serpent's head, standing.
      const before = this.travelled;
      this.travelled = Math.min(s.RUN_LENGTH, this.travelled + this.speed * dt);
      if (this.travelled >= s.RUN_LENGTH - 0.005) this.speed = 0;
      this.moves(dt, input, arrive > 0);
      if (this.low < s.RING_SLIDE_CLEAR && this.reachedRing(before)) {
        this.startCrash();
      } else if (this.jumping < 0 && this.overGap()) {
        // Feet on nothing: down into the gap.
        this.startGapFall();
      }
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
      const wasAcross = this.across;
      this.across +=
        (s.BALANCE_DRIFT * lean - s.BALANCE_DRIFT_BACK * this.across) * dt;
      this.across = Math.max(-most, Math.min(most, this.across));
      this.acrossRate = dt > 0 ? (this.across - wasAcross) / dt : 0;
      // Off the spine, the back's curve tilts the footing that way. Arriving, they drift back to the spine.
      this.across *= 1 - Math.min(1, dt * 2 * arrive);
      const tilt = (this.across / this.radius) * (1 - arrive);

      // A and D, and the device's tilt on a touch screen.
      const push = Math.max(
        -1,
        Math.min(
          1,
          (input.has("d") ? 1 : 0) - (input.has("a") ? 1 : 0) + input.lean,
        ),
      );
      // Arriving, the wind and the tip fade (they grow with speed, so pass less of it) and the needle eases back
      // to the middle: nothing can tip the runner off as they come to a stop.
      if (
        this.balance.update(
          dt,
          this.speed * (1 - arrive),
          tilt,
          push * (1 - arrive),
        )
      ) {
        // At the end of the dial the fall waits until the runner is out near the edge of the back; the needle's outward
        // speed is not allowed to grow meanwhile, so a push back can still save them.
        const side = Math.sign(this.balance.value);
        const out = this.balance.rate * side;
        if (!this.pegged) {
          this.pegged = true;
          this.pegOut = out;
        } else if (out > this.pegOut) {
          this.balance.rate = this.pegOut * side;
        }
        if (Math.abs(this.across) >= s.BALANCE_FALL_ACROSS * most)
          this.startFall();
      } else {
        this.pegged = false;
      }
      if (arrive > 0) this.balance.calm(dt * 3 * arrive);
    }

    // The distance is where the player is: the faster the run, the sooner the head (and the sunset).
    run.distance = this.travelled / s.RUN_LENGTH;
    run.speed = this.falling >= 0 ? this.fallSpeed : this.speed;
    run.balance = this.balance.value;
    const h = this.handsState;
    h.pace = this.speed / s.SPEED_RUN;
    h.balance = this.balance.value;
    // A crash throws the arms wide; a fall flails them.
    h.falling = this.falling;
    h.crash = this.crashing;
    // In the blackout of a crash the hands go: they are not there when the world comes back dim.
    h.hidden = this.crashing >= 0.06;
    h.stride = this.stride;
    h.slide = this.low;
    h.jump = this.jumping >= 0 ? Math.min(1, this.jumping / s.JUMP_TIME) : -1;
  }

  /**
   * How far into the arrival the runner is: 0 before ARRIVE_FROM metres from the end, 1 by ARRIVE_WALK_AT. As it
   * begins, the speed then is kept, to slow from.
   */
  /** How far into the arrival at the head the runner is: 0 before it begins to slow, 1 once it is a walk (see arriving). */
  get arrival(): number {
    return this.arriving();
  }

  private arriving(): number {
    const s = this.settings;
    const toEnd = s.RUN_LENGTH - this.travelled;
    if (toEnd > s.ARRIVE_FROM) {
      this.arriveSpeed = -1;
      return 0;
    }
    if (this.arriveSpeed < 0)
      this.arriveSpeed = Math.max(this.speed, s.ARRIVE_WALK_SPEED);
    return smooth(s.ARRIVE_FROM, s.ARRIVE_WALK_AT, toEnd);
  }

  /**
   * The most the speed may be in the arrival, by the distance left: eased from the speed at its start down to a walk
   * by ARRIVE_WALK_AT, a steady walk, then over the last ARRIVE_STOP metres slowing evenly to nothing exactly at the
   * end (as speed = sqrt(distance) does).
   */
  private arrivalSpeed(): number {
    const s = this.settings;
    const toEnd = Math.max(0, s.RUN_LENGTH - this.travelled);
    const walkAt = Math.max(0.5, s.ARRIVE_WALK_AT);
    if (toEnd <= walkAt) {
      const stop = Math.max(0.1, s.ARRIVE_STOP);
      return Math.max(
        0.15,
        s.ARRIVE_WALK_SPEED * Math.sqrt(Math.min(1, toEnd / stop)),
      );
    }
    const ease = smooth(walkAt, Math.max(walkAt + 0.5, s.ARRIVE_FROM), toEnd);
    return (
      s.ARRIVE_WALK_SPEED + (this.arriveSpeed - s.ARRIVE_WALK_SPEED) * ease
    );
  }

  /**
   * Jumping and sliding: each starts when its key goes down, from the ground, and runs its course. `arriving`, no
   * new one starts.
   */
  private moves(dt: number, input: Input, arriving = false) {
    const s = this.settings;
    const jump = input.has(" ") && !arriving;
    const slide = input.has("s") && !arriving;
    const grounded = this.jumping < 0 && this.sliding < 0;
    if (jump && !this.jumpHeld && grounded) {
      this.jumping = 0;
      this.jumps++;
    } else if (slide && !this.slideHeld && grounded) {
      this.sliding = 0;
      this.slides++;
    }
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

  /** Whether the runner has just reached a ring, between `before` and now: it meets them a little before its middle. */
  private reachedRing(before: number): boolean {
    for (const at of this.rings) {
      const contact = at - RING_HALF_WIDTH - RING_STOP_SHORT;
      if (before < contact && this.travelled >= contact) {
        this.ringContact = contact;
        return true;
      }
    }
    return false;
  }

  /**
   * A ring caught them: they are stopped dead, knocked back a little, and fall backwards onto the road, the view
   * tipping up toward the sky and going dark, as in a game over. The run then starts over (see `crash`).
   */
  private startCrash() {
    this.settle();
    this.crashing = 0;
    // From the exact place of contact, not however far a fast frame carried them past it.
    this.crashFrom = this.ringContact;
    this.reached = this.ringContact / this.settings.RUN_LENGTH;
    this.knockedOut = true;
    this.crashLanded = false;
    this.spin = 0;
    // The thud of the hit, as hard as the run was fast.
    this.wallHits++;
    this.wallHitStrength = 1;
    this.wallHitHeavy = true;
    this.speed = 0;
  }

  /**
   * A crash in progress. The blow doubles them over for a moment (the view dips, the body presses on a hand's
   * breadth), then it throws them back: eased off the ring, down onto the back, the view tipping up to the sky and
   * darkening. Then the run restarts.
   */
  private crash(dt: number) {
    if (this.over) return;
    const s = this.settings;
    this.crashing += dt;
    const c = this.crashing;
    const t = Math.min(1, c / s.CRASH_TIME);
    // The doubling-over: up to its peak in 0.12 s and back by 0.35.
    const bend = Math.sin(Math.PI * Math.min(1, c / 0.35)) ** 2;
    // Falling back like a felled tree, the body turning over its feet: slow at first, then faster, until the back and
    // head hit the road (at CRASH_LANDS seconds), where it bounces a little. `lean` is how far over they are (radians,
    // 0 upright, about 1.6 flat on the back).
    const fall = Math.min(1, Math.max(0, (c - 0.2) / (CRASH_LANDS - 0.2))) ** 2;
    const lean = s.CRASH_TIP * fall;
    const land = Math.max(0, c - CRASH_LANDS);
    const bounce = 0.06 * Math.exp(-land * 7) * Math.sin(land * 24);
    // The eye swings back and down on that arc: back over the heels, and down toward the road.
    const flat = 1 - Math.cos(s.CRASH_TIP);
    this.height = -s.CRASH_DROP * ((1 - Math.cos(lean)) / flat);
    // On a hand's breadth at the blow (never nearer the stone than the camera can see), knocked back off it, then carried back by the fall.
    this.travelled =
      this.crashFrom +
      0.05 * bend -
      s.CRASH_RECOIL * smooth(0.1, 0.9, c) -
      s.CRASH_BACK * Math.sin(lean);
    // The view turns with the body (spin is taken off the pitch, so negative looks up).
    this.spin = 0.2 * bend - lean + bounce;
    if (!this.crashLanded && c >= CRASH_LANDS) {
      this.crashLanded = true;
      this.crashLands++;
    }
    // At the blow the world blinks out for an instant (the first 0.1 s dark, clearing by 0.45 s), then comes back dim
    // and slowly goes to black as they lie there.
    const blink =
      c < 0.45 ? Math.min(1, c / 0.04) * (1 - smooth(0.1, 0.45, c)) : 0;
    this.darkness = Math.max(0.85 * blink, smooth(0.5, 1, t));
    if (t < 1) return;
    // The screen is black: the run waits for the player (see `restart`).
    this.over = true;
    this.darkness = 1;
  }

  /** After a fall or a crash, once the player says so: the run starts over from the serpent's tail, coming back from black. */
  restart() {
    if (!this.over) return;
    const s = this.settings;
    this.over = false;
    this.falling = -1;
    this.gapFall = false;
    this.crashing = -1;
    this.spin = 0;
    this.height = 0;
    this.balance.reset();
    this.pegged = false;
    this.across = 0;
    this.acrossRate = 0;
    this.speed = s.FALL_RESTART_SPEED;
    this.travelled = 0;
    this.darkness = 1;
    this.restarting = true;
  }

  /** Whether the runner is over a gap (a little in from its broken lips, which still hold a foot). */
  private overGap(): boolean {
    for (const at of this.gaps) {
      if (
        this.travelled > at + 0.15 &&
        this.travelled < at + this.gapLength - 0.15
      )
        return true;
    }
    return false;
  }

  /**
   * Down into a gap: straight down between its broken faces, no hop and no slide over the side; the run's momentum
   * carries them on until the far face stops them, and the view tips down into the drop.
   */
  private startGapFall() {
    this.startFall();
    this.gapFall = true;
    // Which side of the iron bar the eye slides off to: the side it was leaning.
    this.ironSide = Math.sign(this.balance.value) || 1;
    this.fallSide = 0;
    this.acrossRate = 0;
    this.fallDropRate = 0.5;
    let end = this.travelled;
    for (const at of this.gaps) {
      if (this.travelled >= at && this.travelled < at + this.gapLength) {
        end = at + this.gapLength;
        this.fallGap = at;
      }
    }
    this.fallRoom = Math.max(0, end - GAP_FACE_CLEAR - this.travelled);
    this.jolt = 0;
  }

  /**
   * In a gap, the eye stays between its two broken faces. They stand across the body, so where the body climbs or
   * dives they lean, and a fall straight down would carry the eye through one of them: push it back out. Hitting the
   * far face knocks the head back.
   */
  private keepInGap(camera: PerspectiveCamera, track: Track) {
    track.place(this.fallGap, gapNear);
    track.place(this.fallGap + this.gapLength, gapFar);
    // In front of the far face (its forward points on, away from the gap)...
    const past =
      offset.subVectors(camera.position, gapFar.centre).dot(gapFar.forward) +
      GAP_FACE_CLEAR;
    if (past > 0) camera.position.addScaledVector(gapFar.forward, -past);
    // ...and past the near one.
    const short =
      GAP_FACE_CLEAR -
      offset.subVectors(camera.position, gapNear.centre).dot(gapNear.forward);
    if (short > 0) camera.position.addScaledVector(gapNear.forward, short);
    // The iron bar across the gap: a falling eye slides off it to one side and comes back, never through it.
    offset.subVectors(camera.position, gapNear.centre);
    const away = Math.abs(offset.dot(gapNear.up) - IRON_Z) / IRON_AVOID_REACH;
    const near = 1 - Math.min(1, Math.max(0, (away - 0.5) * 2));
    const slide = IRON_AVOID_WIDTH - this.ironSide * offset.dot(gapNear.right);
    if (slide > 0)
      camera.position.addScaledVector(
        gapNear.right,
        this.ironSide * slide * near * near * (3 - 2 * near),
      );
    camera.position.addScaledVector(gapFar.forward, -0.25 * this.jolt);
    camera.rotation.x += 0.12 * this.jolt;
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
    this.reached = this.travelled / s.RUN_LENGTH;
    this.knockedOut = false;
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
    if (this.over) return;
    const s = this.settings;
    this.falling += dt;
    // On forward with the run's momentum: the air hardly slows it, so a fast fall goes far ahead. In a gap, the far
    // broken face stops it.
    this.fallForward += this.fallSpeed * dt;
    this.fallSpeed *= Math.exp(-dt / 5);
    if (this.gapFall && this.fallForward >= this.fallRoom) {
      this.fallForward = this.fallRoom;
      // Into the far face: a knock (and the thud of it), if they hit it at any speed.
      if (this.fallSpeed > 1) {
        this.jolt = Math.min(1, this.fallSpeed / 8);
        this.wallHits++;
        this.wallHitHeavy = false;
        this.wallHitStrength = Math.min(
          1,
          this.fallSpeed / this.settings.SPEED_FAST,
        );
      }
      this.fallSpeed = 0;
    }
    this.jolt *= Math.exp(-dt * 6);
    // Gravity pulls them on over the side: with the forward speed, the path runs diagonally.
    this.acrossRate += this.fallSide * 4.5 * dt;
    this.across += this.acrossRate * dt;
    // Up off the back with the hop, then down; faster once clear of the flank.
    const pull = (2 * s.FALL_DROP) / (s.FALL_TIME * s.FALL_TIME);
    const clear =
      this.gapFall || Math.abs(this.across) > this.radius * 0.95 ? 1.6 : 0.8;
    this.fallDropRate += pull * clear * dt;
    this.fallDrop += this.fallDropRate * dt;
    // The tumble carries on the lean's roll, and speeds up.
    this.fallRollRate += this.fallSide * 1.6 * dt;
    this.fallRoll += this.fallRollRate * dt;
    this.darkness = smooth(s.FALL_TIME * 0.55, s.FALL_TIME, this.falling);
    if (this.falling < s.FALL_TIME) return;
    // The screen is black: the run waits for the player (see `restart`).
    this.over = true;
    this.darkness = 1;

    this.spin = 0;
  }

  /** Put the camera where the runner's eyes are: on the serpent's back, `travelled` metres along it. */
  applyTo(camera: PerspectiveCamera, track: Track) {
    const s = this.settings;
    track.place(this.travelled, under);
    this.radius = track.radius;
    // Footfalls: the faster the run, the deeper the bob (none in the air or in a slide).
    const bob =
      this.falling >= 0 ||
      this.jumping >= 0 ||
      this.sliding >= 0 ||
      this.crashing >= 0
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
    // In a slide the body leans back, so the view tips up a little. In a crash into a ring it tips right back, up to the
    // sky (negative spin).
    camera.rotation.x =
      Math.asin(under.forward.y) -
      s.CAMERA_PITCH * DEG +
      0.07 * this.low -
      this.spin;
    // Flat on the back they look straight up, no further (past it the view would flip over).
    if (this.crashing >= 0)
      camera.rotation.x = Math.min(camera.rotation.x, 1.55);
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
      if (this.gapFall) this.keepInGap(camera, track);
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
