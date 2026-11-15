import type { Pointer } from "./types";

/**
 * The keyboard and the cursor: which keys are held right now, and where the cursor is over the game. Keys are
 * named as the browser names them, in lower case ("w", " ", "shift").
 */
export class Input {
  /** Where the cursor is over `surface`; not `inside` when it is off it (off the window, or over a panel). */
  readonly pointer: Pointer = { x: 0, y: 0, inside: false };
  private held = new Set<string>();

  /** `onChange` is told each time a key goes down or comes up. `surface` is what the game is drawn on. */
  constructor(
    private onChange: (key: string, down: boolean) => void,
    private surface: HTMLElement,
  ) {
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    surface.addEventListener("pointermove", this.onMove);
    surface.addEventListener("pointerleave", this.onLeave);
    window.addEventListener("blur", this.onLeave);
  }

  private onMove = (e: PointerEvent) => {
    const box = this.surface.getBoundingClientRect();
    this.pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
    this.pointer.y = ((e.clientY - box.top) / box.height) * 2 - 1;
    this.pointer.inside = true;
  };

  private onLeave = () => {
    this.pointer.inside = false;
  };

  private onKey = (e: KeyboardEvent) => {
    // Typing into a field (the dev tools' numbers) is not playing.
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select")) return;
    const key = e.key.toLowerCase();
    const down = e.type === "keydown";
    if (down) this.held.add(key);
    else this.held.delete(key);
    this.onChange(key, down);
  };

  has(key: string): boolean {
    return this.held.has(key);
  }

  dispose() {
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    this.surface.removeEventListener("pointermove", this.onMove);
    this.surface.removeEventListener("pointerleave", this.onLeave);
    window.removeEventListener("blur", this.onLeave);
  }
}
