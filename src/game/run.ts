import type { RunState } from "./types";

/**
 * The run's state: one mutable object that the game loop writes and the HUD reads each frame. No allocation,
 * no listeners: the HUD repaints a value only when the number it shows changes (see hud/Hud.ts).
 *
 * The goal is to reach the serpent's head. There is no clock: how long it takes is up to the player.
 */
export const run: RunState = {
  screen: "loading",
  distance: 0,
  speed: 0,
  balance: 0,
};
