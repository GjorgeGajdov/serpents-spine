import { t } from "./i18n";

/**
 * The game is played sideways. On a touch screen held upright, a picture of a phone turning on its side (plain HTML
 * in index.html, over everything, even the loading screen) asks the player to turn it. `onChange` is told whether
 * the screen is upright, now and whenever it turns.
 */
export function watchRotation(
  onChange: (upright: boolean) => void,
): () => void {
  const overlay = document.getElementById("rotate");
  const text = document.getElementById("rotate-text");
  if (text) text.textContent = t("rotate.hint");
  const upright = window.matchMedia("(orientation: portrait)");
  const apply = () => {
    overlay?.classList.toggle("on", upright.matches);
    onChange(upright.matches);
  };
  upright.addEventListener("change", apply);
  apply();
  return () => upright.removeEventListener("change", apply);
}
