/**
 * The keyboard: which keys are held right now. Keys are named as the browser names them, in lower case
 * ("w", " ", "shift").
 */
export class Input {
  private held = new Set<string>();

  /** `onChange` is told each time a key goes down or comes up. */
  constructor(private onChange: (key: string, down: boolean) => void) {
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
  }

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
  }
}
