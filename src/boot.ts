import { BOOT_FADE_MS, BOOT_MIN_SHOWN_MS } from "./constants";

/**
 * The loading screen is plain HTML in index.html, so it is on screen before any script runs. The game moves its
 * bar forward as real steps finish and hides it when the first frame of the run is ready.
 */
const started = performance.now();

/** Move the bar to `fraction` (0 to 1). */
export function bootProgress(fraction: number): void {
  const fill = document.getElementById("boot-fill");
  if (fill)
    fill.style.transform = `scaleX(${Math.min(1, Math.max(0.03, fraction))})`;
}

/** Fill the bar and fade the loading screen out; `then` runs as the fade starts. */
export function bootDone(then: () => void): void {
  bootProgress(1);
  const wait = Math.max(0, BOOT_MIN_SHOWN_MS - (performance.now() - started));
  setTimeout(() => {
    then();
    const boot = document.getElementById("boot");
    if (!boot) return;
    boot.classList.add("done");
    setTimeout(() => boot.remove(), BOOT_FADE_MS);
  }, wait);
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
