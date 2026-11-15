import { type PerspectiveCamera, Vector3 } from "three";
import {
  BALANCE_PUSH,
  BALANCE_RESPONSE,
  BALANCE_ROLL,
  BALANCE_SWAY,
  CAMERA_PITCH,
  EYE_HEIGHT,
  FOV_BASE,
  FOV_PER_SPEED,
  RUN_LENGTH,
  SPEED_FAST,
  SPEED_RESPONSE,
  SPEED_RUN,
  SPEED_SLOW,
  STEP_BOB,
  STEP_RATE,
} from "../constants";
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
  roll: 0,
};

/**
 * The player's run along the serpent's back, and the camera that shows it.
 *
 * A placeholder: the player runs forward on their own, W speeds them up, S slows them, and the balance drifts and
 * is pushed by A and D. It exists so the HUD and the camera have something real to show; the proper movement
 * (jump, slide, grab, falling off) replaces it.
 */
export class Runner {
  /**
   * The run's tunable numbers, named for their constants in src/constants. The game reads them from here, so the
   * dev tools can change them while it runs; in a built game they are just the constants.
   */
  readonly settings = {
    SPEED_RUN,
    SPEED_FAST,
    SPEED_SLOW,
    SPEED_RESPONSE,
    BALANCE_SWAY,
    BALANCE_PUSH,
    BALANCE_RESPONSE,
    RUN_LENGTH,
    CAMERA_PITCH,
    EYE_HEIGHT,
    FOV_BASE,
    FOV_PER_SPEED,
    STEP_BOB,
    STEP_RATE,
    BALANCE_ROLL,
  };
  /** Metres a second, and metres travelled since the start. */
  speed = SPEED_RUN;
  travelled = 0;
  private stride = 0;
  private fov = 0;

  /**
   * Advance by `dt` seconds. `time` is the clock in milliseconds. The run's state (speed, distance, balance) is
   * only written while `live`: not on the loading screen, and not when a dev option is holding it still.
   */
  update(dt: number, time: number, input: Input, live: boolean) {
    const s = this.settings;
    let target = s.SPEED_RUN;
    if (input.has("w")) target = s.SPEED_FAST;
    else if (input.has("s")) target = s.SPEED_SLOW;
    this.speed += (target - this.speed) * Math.min(1, dt * s.SPEED_RESPONSE);
    // The run ends at the serpent's head (what happens there is still to come).
    this.travelled = Math.min(s.RUN_LENGTH, this.travelled + this.speed * dt);
    this.stride += dt * this.speed * s.STEP_RATE;
    if (!live) return;

    run.speed = this.speed;
    // The faster the run, the sooner the head.
    run.distance = Math.min(1, run.distance + (this.speed * dt) / s.RUN_LENGTH);
    const push = (input.has("d") ? 1 : 0) - (input.has("a") ? 1 : 0);
    const sway = Math.sin(time * 0.0009) * s.BALANCE_SWAY;
    const aim = Math.max(-1, Math.min(1, sway + push * s.BALANCE_PUSH));
    run.balance += (aim - run.balance) * Math.min(1, dt * s.BALANCE_RESPONSE);
  }

  /** Put the camera where the runner's eyes are: on the serpent's back, `travelled` metres along it. */
  applyTo(camera: PerspectiveCamera, track: Track) {
    const s = this.settings;
    track.place(this.travelled, under);
    // Footfalls: the faster the run, the deeper the bob.
    const bob =
      Math.abs(Math.sin(this.stride)) *
      s.STEP_BOB *
      Math.min(1, this.speed / s.SPEED_RUN);
    camera.position
      .copy(under.centre)
      .addScaledVector(under.up, track.radius + s.EYE_HEIGHT + bob);
    // Face the way the back runs, climbing and diving with it; look a little down the way ahead, lean into the
    // balance, and widen the view with speed.
    camera.rotation.y = Math.atan2(-under.forward.x, -under.forward.z);
    camera.rotation.x = Math.asin(under.forward.y) - s.CAMERA_PITCH * DEG;
    // Lean with the serpent as it banks into its turns, and with the balance.
    camera.rotation.z = -under.roll - run.balance * s.BALANCE_ROLL;
    const fov =
      s.FOV_BASE + Math.min(this.speed, s.SPEED_FAST) * s.FOV_PER_SPEED;
    if (Math.abs(fov - this.fov) > 0.02) {
      this.fov = fov;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }
}
