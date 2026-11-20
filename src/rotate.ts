import { t } from "./i18n";

/**
 * The game is played sideways. On a touch screen held upright, a picture of a phone turning on its side (plain HTML
 * in index.html, over everything, even the loading screen) asks the player to turn it. `onChange` is told whether
 * the screen is upright, now and whenever it turns. A second line, which fades in after a few seconds, is for a phone
 * whose rotation lock is on: the browser then never turns, however the phone is held.
 */
export function watchRotation(
  onChange: (upright: boolean) => void,
): () => void {
  const overlay = document.getElementById("rotate");
  const text = document.getElementById("rotate-text");
  if (text) text.textContent = t("rotate.hint");
  const lock = document.getElementById("rotate-lock");
  if (lock) lock.textContent = t("rotate.lock");
  const upright = window.matchMedia("(orientation: portrait)");
  const apply = () => {
    overlay?.classList.toggle("on", upright.matches);
    onChange(upright.matches);
  };
  upright.addEventListener("change", apply);
  apply();
  return () => upright.removeEventListener("change", apply);
}
