import { CHOOSE_FADE_MS } from "./constants";
import type { BalanceMode } from "./game/Touch";
import { t } from "./i18n";

/**
 * On a touch screen, once the game has loaded: asks how the player wants to balance, by tilting the phone or by holding a
 * finger at the left or right edge (plain HTML in index.html, over the game). The answer is for this visit only: it is
 * not kept, so a reload asks again. `onChoose` is called from the player's own tap, which is what an iPhone needs before
 * it will let the game read the phone's tilt.
 */
export function askControls(onChoose: (mode: BalanceMode) => void): void {
  const overlay = document.getElementById("choose");
  if (!overlay) {
    onChoose("tilt");
    return;
  }
  const words: Record<string, string> = {
    "choose-title": "choose.title",
    "choose-tilt-name": "choose.tilt",
    "choose-tilt-note": "choose.tiltNote",
    "choose-edges-name": "choose.edges",
    "choose-edges-note": "choose.edgesNote",
    "choose-allow": "choose.allow",
  };
  for (const [id, key] of Object.entries(words)) {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key as Parameters<typeof t>[0]);
  }
  const pick = (mode: BalanceMode) => () => {
    // It fades out over the game (which starts under it, see onChoose), then it is taken away.
    overlay.classList.remove("on");
    overlay.classList.add("leaving");
    setTimeout(() => overlay.classList.remove("leaving"), CHOOSE_FADE_MS);
    onChoose(mode);
  };
  document
    .getElementById("choose-tilt")
    ?.addEventListener("click", pick("tilt"));
  document
    .getElementById("choose-edges")
    ?.addEventListener("click", pick("edges"));
  overlay.classList.add("on");
}
