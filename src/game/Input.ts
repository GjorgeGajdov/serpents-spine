import type { Pointer } from "./types";

/** The arrow keys play the same as W, A, S and D: each is another key for the same move. */
const SAME_AS: Record<string, string> = {
  arrowup: "w",
  arrowleft: "a",
  arrowdown: "s",
  arrowright: "d",
};

/** Keys whose browser default (scrolling the page, pressing a focused button) would get in the way of playing. */
const OWN = new Set([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"]);

/**
 * The keyboard and the cursor: which moves are held right now, and where the cursor is over the game. Moves are
 * named for their WASD key, in lower case ("w", "a", "s", "d", " "); the arrow keys count as W, A, S and D.
 */
export class Input {
  /** Where the cursor is over `surface`; not `inside` when it is off it (off the window, or over a panel). */
  readonly pointer: Pointer = { x: 0, y: 0, inside: false };
  /** The keys held, as the browser names them (so W and the up arrow are held apart). */
  private keys = new Set<string>();
  /** How many keys hold each move (W and the up arrow both hold "w"). */
  private holding = new Map<string, number>();
  /** The moves held by touch (game/Touch.ts), each as one more key holding it. */
  private touched = new Set<string>();
  /** A lean from tilting the device, -1 (left) to 1 (right), on top of A and D. */
  lean = 0;

  /**
   * `onChange` is told each time a move starts or stops (when the first of its keys goes down or the last comes
   * up). `surface` is what the game is drawn on.
   */
  constructor(
    private onChange: (move: string, down: boolean) => void,
    private surface: HTMLElement,
  ) {
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    surface.addEventListener("pointermove", this.onMove);
    surface.addEventListener("pointerleave", this.onLeave);
    window.addEventListener("blur", this.onBlur);
  }

  private onMove = (e: PointerEvent) => {
    // A finger on a touch screen swipes; only a mouse turns the head.
    if (e.pointerType === "touch") return;
    this.track(e);
    this.pointer.inside = true;
  };

  /**
   * The cursor left the game: it keeps where it left, pinned to the edge it crossed (a quick exit can skip the last
   * moves), so the head holds its look rather than swinging back to the middle.
   */
  private onLeave = (e: PointerEvent) => {
    if (e.pointerType !== "touch") this.track(e);
    this.pointer.inside = false;
  };

  /** Where the cursor is over the surface, -1 to 1 each way (clamped: it may be just off it). */
  private track(e: PointerEvent) {
    const box = this.surface.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 2 - 1;
    const y = ((e.clientY - box.top) / box.height) * 2 - 1;
    this.pointer.x = Math.max(-1, Math.min(1, x));
    this.pointer.y = Math.max(-1, Math.min(1, y));
  }

  /** The window lost focus: its key-ups will not come, so let go of everything. */
  private onBlur = () => {
    this.pointer.inside = false;
    for (const key of [...this.keys]) this.release(key);
    for (const move of [...this.touched]) this.press(move, false);
    this.lean = 0;
  };

  private onKey = (e: KeyboardEvent) => {
    // Typing into a field (the dev tools' numbers) is not playing.
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select")) return;
    const key = e.key.toLowerCase();
    if (OWN.has(key)) e.preventDefault();
    if (e.type === "keydown") {
      if (this.keys.has(key)) return;
      const move = SAME_AS[key] ?? key;
      const count = this.holding.get(move) ?? 0;
      this.keys.add(key);
      this.holding.set(move, count + 1);
      if (count === 0) this.onChange(move, true);
    } else {
      this.release(key);
    }
  };

  private release(key: string) {
    if (!this.keys.delete(key)) return;
    const move = SAME_AS[key] ?? key;
    const count = Math.max(0, (this.holding.get(move) ?? 0) - 1);
    this.holding.set(move, count);
    if (count === 0) this.onChange(move, false);
  }

  /** Hold a move down, or let it go, from the touch screen: as if a key for it went down or up. */
  press(move: string, down: boolean) {
    if (down === this.touched.has(move)) return;
    const count = this.holding.get(move) ?? 0;
    if (down) {
      this.touched.add(move);
      this.holding.set(move, count + 1);
      if (count === 0) this.onChange(move, true);
    } else {
      this.touched.delete(move);
      this.holding.set(move, Math.max(0, count - 1));
      if (count === 1) this.onChange(move, false);
    }
  }

  /** Whether a move is held: its WASD key or its arrow. */
  has(move: string): boolean {
    return (this.holding.get(move) ?? 0) > 0;
  }

  dispose() {
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    this.surface.removeEventListener("pointermove", this.onMove);
    this.surface.removeEventListener("pointerleave", this.onLeave);
    window.removeEventListener("blur", this.onBlur);
  }
}
