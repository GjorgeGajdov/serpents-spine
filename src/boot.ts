import {
  BOOT_CELL_MS,
  BOOT_FADE_MS,
  BOOT_MIN_SHOWN_MS,
  BOOT_START_MS,
  BOOT_WEIGHTS,
} from "./constants";
import { cursors } from "./cursor";

/**
 * The loading screen is plain HTML in index.html, so it is on screen before any script runs. The game moves its
 * bar forward as real steps finish and hides it when the first frame of the run is ready.
 */
const started = performance.now();

// Which build this is (also in the loading screen's corner): a deploy can be checked from the console.
console.info(`Serpent's Spine v${__APP_VERSION__}`);

// The game's own cursor over the loading screen too (until the script runs, the browser's arrow shows).
const screen = document.getElementById("boot");
if (screen) screen.style.cursor = cursors.default;

type Stage = keyof typeof BOOT_WEIGHTS;

/** How far each step is (0 to 1). */
const stages: Record<Stage, number> = { code: 0, models: 0, sky: 0, tune: 0 };
/** The furthest the bar has been: it never goes back, even when a step learns it has more to do. */
let shown = 0;

/** The bar's cells, in order along the serpent (see index.html), and how many are lit. */
const cells = Array.from(
  document.querySelectorAll<HTMLElement>("#boot-cells i"),
);
let lit = 0;

/** Light the first `count` cells, the last of them near white (as on the HUD's bars). Only a change does any work. */
function light(count: number): void {
  if (count === lit) return;
  lit = count;
  cells.forEach((cell, i) => {
    cell.classList.toggle("on", i < count);
    cell.classList.toggle("lead", i === count - 1);
  });
}

let pacer: ReturnType<typeof setInterval> | undefined;
/** Runs once the bar is full (see bootDone). */
let whenFull: (() => void) | undefined;

/**
 * Lights the cells toward the real progress, one at a time, and not before the bar has appeared (after the loading screen's
 * opening): the loading is often over behind the opening, and a bar that showed up half done would say nothing.
 */
function pace(): void {
  if (pacer) return;
  pacer = setInterval(() => {
    // (The page's own clock, as the opening's CSS starts when the page does.)
    if (performance.now() < BOOT_START_MS) return;
    const want = Math.floor(shown * cells.length + 1e-6);
    if (lit < want) light(lit + 1);
    if (lit >= cells.length) {
      clearInterval(pacer);
      pacer = undefined;
      const run = whenFull;
      whenFull = undefined;
      run?.();
    }
  }, BOOT_CELL_MS);
}

/** Move the bar to `fraction` (0 to 1): the share of its cells that will be lit (a cell's light is an opacity, so a busy main thread cannot stutter it). */
export function bootProgress(fraction: number): void {
  shown = Math.max(shown, Math.min(1, Math.max(0, fraction)));
  pace();
  document
    .getElementById("boot-cells")
    ?.setAttribute("aria-valuenow", String(Math.round(shown * 100)));
}

/** Say how far one step of the loading has got (0 to 1); the bar is the weighted sum of all of them. */
export function bootStage(stage: Stage, fraction: number): void {
  stages[stage] = Math.min(1, Math.max(0, fraction));
  let sum = 0;
  for (const key of Object.keys(BOOT_WEIGHTS) as Stage[])
    sum += BOOT_WEIGHTS[key] * stages[key];
  bootProgress(sum);
}

/** The models being downloaded: bytes so far and bytes in all, by address. */
const downloads = new Map<string, { loaded: number; total: number }>();

/**
 * A model has `loaded` of `total` bytes (a browser that does not know the size says 0): the models step is bytes in
 * over bytes expected, across every model that has started.
 */
export function bootDownload(url: string, loaded: number, total: number): void {
  downloads.set(url, { loaded: Math.min(loaded, total), total });
  let have = 0;
  let want = 0;
  for (const d of downloads.values()) {
    have += d.loaded;
    want += d.total;
  }
  if (want > 0) bootStage("models", have / want);
}

/** A model has arrived whole (also for one whose size was never known). */
export function bootDownloaded(url: string): void {
  const d = downloads.get(url);
  const size = Math.max(1, d?.total ?? 0);
  bootDownload(url, size, size);
}

/** Fill the bar and fade the loading screen out; `then` runs as the fade starts. */
export function bootDone(then: () => void): void {
  bootProgress(1);
  // The screen goes once the bar has filled (it is paced, see pace) and it has been up for the shortest time.
  whenFull = () => {
    const wait = Math.max(0, BOOT_MIN_SHOWN_MS - (performance.now() - started));
    setTimeout(() => {
      then();
      const boot = document.getElementById("boot");
      if (!boot) return;
      boot.classList.add("done");
      setTimeout(() => boot.remove(), BOOT_FADE_MS);
    }, wait);
  };
}

/** Change the loading screen's one line (it fades out and in), and show whether the game is being tuned to the device. */
export function bootLine(text: string, tuning: boolean): void {
  const boot = document.getElementById("boot");
  const line = document.getElementById("boot-line");
  boot?.classList.toggle("tuning", tuning);
  if (!line || line.textContent === text) return;
  line.classList.add("swap");
  setTimeout(() => {
    line.textContent = text;
    line.classList.remove("swap");
  }, 250);
}
