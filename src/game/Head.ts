import type { PerspectiveCamera } from "three";
import {
  LOOK_DEADZONE,
  LOOK_DOWN,
  LOOK_RESPONSE,
  LOOK_UP,
  LOOK_YAW,
} from "../constants";
import type { Pointer } from "./types";

const DEG = Math.PI / 180;

/** How far past the still middle `v` (-1 to 1) is, rescaled so the edge is still 1. */
function pastMiddle(v: number, still: number): number {
  const past = Math.max(0, (Math.abs(v) - still) / (1 - still));
  return Math.sign(v) * Math.min(1, past);
}

/**
 * The player's head, turned by the cursor: where the cursor is on the window is where the head looks, as far as a
 * head turns (not all the way round). It eases toward the cursor rather than snapping, keeps still near the
 * middle, and holds its look when the cursor leaves the game (so coming back in does not swing it again).
 *
 * The HUD is drawn over the picture, so it does not move: the world turns behind it.
 */
export class Head {
  /** The head's tunable numbers, named for their constants (the dev tools change them while it runs). */
  readonly settings = {
    LOOK_YAW,
    LOOK_UP,
    LOOK_DOWN,
    LOOK_DEADZONE,
    LOOK_RESPONSE,
  };
  /** Radians: turned left (positive) or right, and up (positive) or down. */
  private yaw = 0;
  private pitch = 0;

  /** Follow the cursor for `dt` seconds. */
  update(dt: number, pointer: Pointer) {
    const s = this.settings;
    // The cursor's last place, inside the game or where it left it.
    const x = pastMiddle(pointer.x, s.LOOK_DEADZONE);
    const y = pastMiddle(pointer.y, s.LOOK_DEADZONE);
    // The cursor to the right turns the head right; the cursor up (y below 0) tips it up.
    const yaw = -x * s.LOOK_YAW * DEG;
    const pitch = (y < 0 ? -y * s.LOOK_UP : -y * s.LOOK_DOWN) * DEG;
    const ease = 1 - Math.exp(-dt * s.LOOK_RESPONSE);
    this.yaw += (yaw - this.yaw) * ease;
    this.pitch += (pitch - this.pitch) * ease;
  }

  /** Turn the camera, which the runner has already placed, pointed and leaned, by the head's turn. */
  applyTo(camera: PerspectiveCamera) {
    camera.rotation.y += this.yaw;
    camera.rotation.x += this.pitch;
  }
}
