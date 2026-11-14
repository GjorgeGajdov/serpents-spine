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
