import type { Vector3 } from "three";

/** "loading" until the game is ready to show, then straight into the run (there is no title or menu). */
export type Screen = "loading" | "playing";

/** Where the run stands. The game loop writes it and the HUD reads it, every frame. */
export interface RunState {
  screen: Screen;
  /** Progress along the serpent, 0 (tail) to 1 (head). */
  distance: number;
  /** Metres a second. */
  speed: number;
  /** Balance, -1 (falling left) to 1 (falling right); 0 is centred. */
  balance: number;
}

/** Where the cursor is over the game: -1 (left, top) to 1 (right, bottom), and whether it is over it at all. */
export interface Pointer {
  x: number;
  y: number;
  inside: boolean;
}

/**
 * Where the serpent's back is at a point along it: its centre line, its forward, up and right (unit), and how far
 * it leans into the turn there (radians; negative leans left).
 */
export interface SerpentFrame {
  centre: Vector3;
  forward: Vector3;
  up: Vector3;
  right: Vector3;
  roll: number;
}
