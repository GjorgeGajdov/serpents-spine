import type { WebGLRenderer } from "three";

/** A group of tunable numbers, named for their constants in src/constants. A colour is r, g, b. */
export type Settings = Record<string, number | number[]>;

/** What the dev tools can reach in the running game. */
export interface DevTarget {
  renderer: WebGLRenderer;
  /** The game's own settings (the camera's exposure). Read every frame. */
  game: Settings;
  /** The run and the camera (Runner). Read every frame. */
  run: Settings;
  /** The sky (Sky). Call `applySky` after a change. */
  sky: Settings;
  applySky(): void;
  /** The HUD (Hud). Call `applyHud` after a change. */
  hud: Settings;
  applyHud(): void;
  /** Bake the far sky again from scratch. */
  rebakeSky(): void;
  /** Whether the run and time are held still. */
  held: boolean;
  /** The drawing buffer's pixels per CSS pixel. */
  pixelRatio: number;
}
