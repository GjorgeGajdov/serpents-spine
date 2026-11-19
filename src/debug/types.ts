import type { WebGLRenderer } from "three";

/** A group of tunable numbers, named for their constants in src/constants. A colour is r, g, b. */
export type Settings = Record<string, number | number[]>;

/** The parts of the game whose settings the dev tools change. */
export type Group = "game" | "run" | "head" | "hands" | "serpent" | "sky";

/** What the dev tools can reach in the running game. */
export interface DevTarget {
  renderer: WebGLRenderer;
  /** Each part's settings (Game, Runner, Head, Serpent, Sky). */
  settings: Record<Group, Settings>;
  /** Put a group's changed settings to work (some parts read theirs every frame and need nothing). */
  apply(group: Group): void;
  /** Put the runner just before the arrival at the head, so the ending can be watched again. */
  simulateEnd(): void;
  /** Bake the far sky again from scratch. */
  rebakeSky(): void;
  /** Whether the run and time are held still. */
  held: boolean;
  /** How far along the run the player is, 0 (tail) to 1 (head); the sun sets with it. */
  distance: number;
  /** The drawing buffer's pixels per CSS pixel. */
  pixelRatio: number;
  /** The device profile and level the game is drawing at, and how it was chosen (read only). */
  readonly qualityText: string;
}
