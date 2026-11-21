import { t } from "./i18n";

/**
 * The game is played sideways. On a touch screen held upright, a picture of a phone turning on its side (plain HTML
 * in index.html, over everything, even the loading screen) asks the player to turn it, and `onChange` is told whether
 * it is showing (the screen is upright and the page is not turned), now and whenever that changes.
 *
 * Some phones never turn the browser however they are held (rotation lock, or an app's own viewer such as LinkedIn's).
 * For those the page can turn itself a quarter turn (see `html.turned` in index.css), in two ways:
 * - the phone's tilt sensor says it is lying on its side while the browser is still upright, for a moment (its sign also
 *   says which way, so the page comes out the right way up); or
 * - after a few seconds a button offers it, and a "flip" button, shown for a while, turns it the other way. A flip is the
 *   player's own word, so the sensor stops overriding it.
 * Once the browser itself is sideways the page goes back to normal, so it is never turned twice.
 */

/** Which way the page is turned: 1 a quarter clockwise (the phone is turned anticlockwise), -1 anticlockwise, 0 not. */
type Turn = 0 | 1 | -1;
const CLASSES: Record<Exclude<Turn, 0>, string> = {
  1: "turned",
  [-1]: "turned-back",
};
/** How far the phone's side-to-side tilt (degrees) must be to count as lying on its side, and how long it must stay so. */
const SIDEWAYS = 55;
const SIDEWAYS_WAIT = 1500;

let turn: Turn = 0;

export function watchRotation(onChange: (asking: boolean) => void): () => void {
  const root = document.documentElement;
  const overlay = document.getElementById("rotate");
  const text = document.getElementById("rotate-text");
  if (text) text.textContent = t("rotate.hint");
  const lock = document.getElementById("rotate-lock");
  if (lock) lock.textContent = t("rotate.lock");
  const go = document.getElementById("rotate-go");
  if (go) go.textContent = t("rotate.go");
  const flip = document.getElementById("flip");
  if (flip) flip.textContent = t("rotate.flip");
  const upright = window.matchMedia("(orientation: portrait)");
  /** Which way the sensor says the phone is on its side, once it has said so; the player's flip overrides it. */
  let sensed: Turn = 0;
  let chosen = false;
  let wait = 0;

  const apply = () => {
    if (!upright.matches) turn = 0;
    // The turned page is as wide as the screen is tall, and the other way round (the page's own units can be stale
    // just after a turn, so the size comes from the window).
    root.style.setProperty("--screen-w", `${window.innerWidth}px`);
    root.style.setProperty("--screen-h", `${window.innerHeight}px`);
    root.classList.toggle(CLASSES[1], turn === 1);
    root.classList.toggle(CLASSES[-1], turn === -1);
    overlay?.classList.toggle("on", upright.matches && turn === 0);
    flip?.classList.toggle("on", turn !== 0);
    onChange(upright.matches && turn === 0);
  };
  const turnTo = (to: Turn) => {
    if (!upright.matches) return;
    turn = to;
    apply();
  };

  const onTilt = (e: DeviceOrientationEvent) => {
    if (e.gamma === null) return;
    // In an upright browser, the phone lying on its side (left edge down: turned anticlockwise) reads a large gamma.
    const now: Turn = e.gamma < -SIDEWAYS ? 1 : e.gamma > SIDEWAYS ? -1 : 0;
    if (now === sensed) return;
    sensed = now;
    clearTimeout(wait);
    // Held for a moment and still upright: the browser is not going to turn (it would have by now).
    if (now !== 0 && !chosen)
      wait = window.setTimeout(() => {
        if (upright.matches && sensed === now) turnTo(now);
      }, SIDEWAYS_WAIT);
  };

  const onGo = () => {
    // A tap is what lets an iPhone be asked for its tilt, which then says which way up the page should be.
    (
      DeviceOrientationEvent as typeof DeviceOrientationEvent & {
        requestPermission?: () => Promise<string>;
      }
    )
      .requestPermission?.()
      ?.catch(() => {});
    turnTo(sensed === 0 ? 1 : sensed);
  };
  const onFlip = () => {
    chosen = true;
    turnTo(turn === 1 ? -1 : 1);
  };

  upright.addEventListener("change", apply);
  window.addEventListener("resize", apply);
  window.visualViewport?.addEventListener("resize", apply);
  window.addEventListener("deviceorientation", onTilt);
  go?.addEventListener("click", onGo);
  flip?.addEventListener("click", onFlip);
  apply();
  return () => {
    upright.removeEventListener("change", apply);
    window.removeEventListener("resize", apply);
    window.visualViewport?.removeEventListener("resize", apply);
    window.removeEventListener("deviceorientation", onTilt);
    go?.removeEventListener("click", onGo);
    flip?.removeEventListener("click", onFlip);
    clearTimeout(wait);
    root.classList.remove(CLASSES[1], CLASSES[-1]);
  };
}

/** Which way the page is turned (see `Turn`). */
export function turnedWay(): Turn {
  return turn;
}

/** A point on the screen (a finger), as a place on the page: the page's own axes are turned when it is. */
export function onPage(point: { clientX: number; clientY: number }): {
  x: number;
  y: number;
} {
  if (turn === 1)
    return { x: point.clientY, y: window.innerWidth - point.clientX };
  if (turn === -1)
    return { x: window.innerHeight - point.clientY, y: point.clientX };
  return { x: point.clientX, y: point.clientY };
}
