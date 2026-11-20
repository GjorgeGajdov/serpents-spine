import GUI from "three/examples/jsm/libs/lil-gui.module.min.js";
import { FOLDERS } from "./controls";
import { SEA_LOOKS, type SeaLook } from "./seaLooks";
import type { DevTarget, Group, Settings } from "./types";

/** Where the tuned values are kept between reloads, in this browser only. */
const STORE = "serpents-spine.dev-tools";

interface Stored {
  /** Only the settings that differ from the code's constants. */
  values: Partial<Record<Group, Settings>>;
  open: boolean;
  /** The sea look last clicked (see seaLooks.ts). */
  look?: string;
}

const GROUPS: Group[] = ["game", "run", "head", "hands", "serpent", "sky"];
const TITLE = "Dev tools  ( ` to hide )";

/** A deep copy of a group of settings (colours are arrays). */
function copy(settings: Settings): Settings {
  const out: Settings = {};
  for (const [key, value] of Object.entries(settings))
    out[key] = Array.isArray(value) ? [...value] : value;
  return out;
}

function same(a: number | number[], b: number | number[]): boolean {
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => v === b[i]);
  return a === b;
}

/** A number as it would be written in the constants: no float noise. */
function literal(value: number | number[]): string {
  const n = (v: number) => `${Number(v.toFixed(4))}`;
  return Array.isArray(value)
    ? `[${value.map(n).join(", ")}] as const`
    : n(value);
}

/**
 * The dev tools: a panel for tuning the game while it runs. Dev builds only: the game loads this file behind
 * `__DEBUG__`, so a production build does not contain it.
 *
 * - Every slider changes a setting live. The settings are named for their constants in src/constants.
 * - What you change is kept in this browser across reloads. "Reset all" goes back to the code's values.
 * - "Copy changed values" puts the changed constants on the clipboard, ready to paste into src/constants.
 * - The ` key (above Tab) shows and hides the panel; its title bar folds it. "Close" removes it altogether, for
 *   playing with nothing in the way; a reload brings it back (and always shows it).
 * - "Sea looks" shows the sea of clouds as one of a few ready-made looks, the chosen one highlighted.
 * - "Time and performance" holds the run still and shows the frame rate, draw calls and triangles.
 */
export class DevTools {
  private gui = new GUI({ title: TITLE, width: 330 });
  private defaults: Record<Group, Settings>;
  private shown = true;
  private actions = {
    copy: () => this.copyChanged(),
    reset: () => this.resetAll(),
    close: () => this.close(),
  };
  private perf = {
    fps: 0,
    frameMs: 0,
    drawCalls: 0,
    triangles: 0,
    quality: "",
  };
  private seaLook = { name: SEA_LOOKS[0].name };
  private lookButtons = new Map<string, { $button: HTMLButtonElement }>();
  private frames = 0;
  private since = 0;

  /** `onClose` is told when the panel is closed for good (see close). */
  constructor(
    private target: DevTarget,
    private onClose: () => void,
  ) {
    this.defaults = {
      game: copy(target.settings.game),
      run: copy(target.settings.run),
      head: copy(target.settings.head),
      hands: copy(target.settings.hands),
      serpent: copy(target.settings.serpent),
      sky: copy(target.settings.sky),
    };
    const stored = this.load();
    if (stored?.look && SEA_LOOKS.some((l) => l.name === stored.look))
      this.seaLook.name = stored.look;
    for (const group of GROUPS) target.apply(group);
    if (stored) setTimeout(() => this.save());

    // Below the HUD's top wing, scrolling if it is taller than the window.
    const panel = this.gui.domElement;
    panel.style.top = "120px";
    panel.style.right = "8px";
    panel.style.maxHeight = "calc(100vh - 140px)";
    panel.style.zIndex = "20";

    this.gui
      .add(target, "simulateEnd")
      .name("Simulate the end (walk to the head)");
    this.gui.add(this.actions, "copy").name("Copy changed values");
    this.gui.add(this.actions, "reset").name("Reset all");
    this.gui.add(this.actions, "close").name("Close (reload to bring back)");
    this.buildLooks();
    this.buildTime();
    this.buildFolders();

    this.gui.open(stored?.open ?? false);
    // Remember whether the panel was left open: its title bar folds it.
    this.gui.domElement
      .querySelector(".title")
      ?.addEventListener("click", () => setTimeout(() => this.save()));
    window.addEventListener("keydown", this.onKey);
    // The panel counts every draw in a frame, so the renderer must not reset its count between passes.
    target.renderer.info.autoReset = false;
  }

  /** Call once a frame, after everything is drawn: counts the frame and its draws. */
  frame(now: number) {
    const info = this.target.renderer.info;
    this.frames++;
    if (now - this.since >= 500) {
      const elapsed = now - this.since;
      this.perf.fps = Math.round((this.frames * 1000) / elapsed);
      this.perf.frameMs = Number((elapsed / this.frames).toFixed(1));
      this.perf.drawCalls = info.render.calls;
      this.perf.triangles = info.render.triangles;
      this.perf.quality = this.target.qualityText;
      this.frames = 0;
      this.since = now;
    }
    info.reset();
  }

  /** The sea of clouds' looks: one button each (see seaLooks.ts). */
  private buildLooks() {
    const folder = this.gui.addFolder("Sea looks (click one)");
    for (const look of SEA_LOOKS) {
      const button = folder
        .add({ pick: () => this.pickLook(look) }, "pick")
        .name(look.name);
      this.lookButtons.set(look.name, button);
    }
    this.markLook();
  }

  /** Highlight the button of the look that is showing. */
  private markLook() {
    for (const [name, button] of this.lookButtons) {
      const on = name === this.seaLook.name;
      button.$button.style.background = on ? "#2f8f6b" : "";
      button.$button.style.color = on ? "#fff" : "";
      button.$button.style.fontWeight = on ? "700" : "";
    }
  }

  /** Put the sea back to the game's values, then apply a look over it. */
  private pickLook(look: SeaLook) {
    const sky = this.target.settings.sky;
    const keys = FOLDERS.filter((f) => f.title === "Sea of clouds").flatMap(
      (f) => f.controls.map((c) => c.key),
    );
    const own: Settings = {};
    for (const key of keys) own[key] = this.defaults.sky[key];
    this.assign(sky, own);
    this.assign(sky, look.settings);
    this.target.apply("sky");
    for (const c of this.gui.controllersRecursive()) c.updateDisplay();
    this.seaLook.name = look.name;
    this.markLook();
    console.info(`Sea look: ${look.name}. ${look.note}`);
    this.save();
  }

  private buildTime() {
    const target = this.target;
    const folder = this.gui.addFolder("Time and performance");
    folder.add(target, "held").name("Hold the run still");
    folder
      .add(target, "distance", 0, 1, 0.001)
      .name("Distance along the run")
      .listen();
    folder.add(target, "pixelRatio", 0.5, 2, 0.25).name("Pixel ratio");
    folder.add(target, "rebakeSky").name("Bake the sky again");
    folder.add(this.perf, "quality").name("Quality").listen().disable();
    folder.add(this.perf, "fps").name("Frames a second").listen().disable();
    folder.add(this.perf, "frameMs").name("Frame (ms)").listen().disable();
    folder.add(this.perf, "drawCalls").name("Draw calls").listen().disable();
    folder.add(this.perf, "triangles").name("Triangles").listen().disable();
  }

  private buildFolders() {
    const folders = new Map<string, GUI>();
    for (const spec of FOLDERS) {
      let folder = folders.get(spec.title);
      if (!folder) {
        folder = this.gui.addFolder(spec.title);
        folder.close();
        folders.set(spec.title, folder);
      }
      const settings = this.target.settings[spec.group];
      const changed = () => {
        this.save();
        this.target.apply(spec.group);
      };
      for (const c of spec.controls) {
        const value = settings[c.key];
        if (c.color && Array.isArray(value)) {
          folder
            .addColor(settings as Record<string, number[]>, c.key)
            .name(c.label)
            .onChange(changed);
        } else if (c.rgb && Array.isArray(value)) {
          for (let i = 0; i < 3; i++) {
            folder
              .add(
                value as unknown as Record<string, number>,
                String(i),
                c.min,
                c.max,
                c.step,
              )
              .name(`${c.label} ${"rgb"[i]}`)
              .onChange(changed);
          }
        } else {
          const control = folder
            .add(
              settings as Record<string, number>,
              c.key,
              c.min,
              c.max,
              c.step,
            )
            .name(c.label);
          if (c.heavy) control.onFinishChange(changed);
          else control.onChange(changed);
        }
      }
    }
  }

  /** Put every setting back to the code's value, and forget what was kept. */
  private resetAll() {
    for (const group of GROUPS)
      this.assign(this.target.settings[group], this.defaults[group]);
    for (const group of GROUPS) this.target.apply(group);
    for (const c of this.gui.controllersRecursive()) c.updateDisplay();
    this.seaLook.name = SEA_LOOKS[0].name;
    this.markLook();
    this.save();
  }

  /** The settings that differ from the code, as lines of TypeScript for src/constants, grouped by file. */
  private changedLines(): string[] {
    const byFile = new Map<string, string[]>();
    for (const spec of FOLDERS) {
      const settings = this.target.settings[spec.group];
      for (const c of spec.controls) {
        const value = settings[c.key];
        if (same(value, this.defaults[spec.group][c.key])) continue;
        const lines = byFile.get(spec.file) ?? [];
        lines.push(`export const ${c.key} = ${literal(value)};`);
        byFile.set(spec.file, lines);
      }
    }
    const out: string[] = [];
    for (const [file, lines] of byFile) out.push(`// ${file}`, ...lines, "");
    return out;
  }

  private copyChanged() {
    const lines = this.changedLines();
    const button = this.gui.controllers[0];
    if (lines.length === 0) {
      button.name("Nothing changed yet");
    } else {
      const text = lines.join("\n");
      console.info(`Changed values:\n${text}`);
      navigator.clipboard?.writeText(text).catch(() => {});
      button.name("Copied (also in the console)");
    }
    setTimeout(() => button.name("Copy changed values"), 1800);
  }

  /**
   * Take the panel away altogether: its page elements, its key and its counting. What was tuned stays as it is
   * (and is kept for the next reload).
   */
  private close() {
    window.removeEventListener("keydown", this.onKey);
    this.target.renderer.info.autoReset = true;
    this.gui.destroy();
    this.onClose();
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.code !== "Backquote") return;
    if ((e.target as HTMLElement | null)?.closest("input, textarea, select"))
      return;
    this.shown = !this.shown;
    this.gui.show(this.shown);
    this.save();
  };

  /** Copy `from` into `into`, colour by colour, so the arrays the game holds stay the same arrays. */
  private assign(into: Settings, from: Settings) {
    for (const [key, value] of Object.entries(from)) {
      if (!(key in into)) continue;
      const current = into[key];
      if (Array.isArray(current) && Array.isArray(value))
        value.forEach((v, i) => {
          current[i] = v;
        });
      else if (typeof current === "number" && typeof value === "number")
        into[key] = value;
    }
  }

  private load(): Stored | null {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return null;
      const stored = JSON.parse(raw) as Stored;
      for (const group of GROUPS) {
        const values = stored.values?.[group];
        if (values) this.assign(this.target.settings[group], values);
      }
      return stored;
    } catch {
      return null;
    }
  }

  private save() {
    const values: Partial<Record<Group, Settings>> = {};
    for (const group of GROUPS) {
      const changed: Settings = {};
      for (const [key, value] of Object.entries(this.target.settings[group])) {
        if (!same(value, this.defaults[group][key]))
          changed[key] = Array.isArray(value) ? [...value] : value;
      }
      if (Object.keys(changed).length > 0) values[group] = changed;
    }
    // Say in the title how much differs from the code, so a kept tweak is never mistaken for the game's own look.
    let count = 0;
    for (const group of Object.values(values))
      count += Object.keys(group).length;
    this.gui.title(count > 0 ? `${TITLE}  ·  ${count} changed` : TITLE);
    const stored: Stored = {
      values,
      open: !this.gui._closed,
      look: this.seaLook.name,
    };
    try {
      localStorage.setItem(STORE, JSON.stringify(stored));
    } catch {
      // Storage can be blocked (a private window); the tools still work, they just forget on reload.
    }
  }
}
