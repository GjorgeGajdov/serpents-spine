/**
 * How the HUD's design is fitted to the real screen, and bent to look wrapped round the player's face.
 *
 * Fit: one scale fits the whole design. The top of the mask is centred on the screen; each bottom corner hugs its
 * own corner.
 *
 * Bend: the mask is drawn as if on a cylinder standing round the player, like a curved monitor seen from its
 * centre. The middle of the screen is furthest away and the sides come toward the eye, so everything grows
 * toward the left and right edges. Vertical lines stay vertical; horizontal ones bow.
 * - The middle keeps the design's own size, so the balance dial is as large as it was drawn.
 * - The top of the mask hangs from the top of the screen and the corners stand on its bottom, so the growth
 *   never opens a gap at an edge.
 * - Because the sides are larger, a little of the top's outer ends runs off the left and right of the screen
 *   (dark glass only; the read-outs stay well inside).
 */
import { DESIGN_H, DESIGN_W } from "../constants";
import type { Anchor, View } from "./types";

// The size of things at `u` across the screen (-1 at the left edge, 0 in the middle, 1 at the right edge) is
// (1 + curve * u * u) / norm, in the view's own scale, where norm = 1 + curve / 3. The view's scale is norm
// times the plain fit, so that comes to exactly the plain fit in the middle and (1 + curve) times it at the edges.

/** The view for a screen of `w` x `h` CSS pixels, with the mask bent by `curve` (HUD_CURVE). */
export function viewFor(
  w: number,
  h: number,
  dpr: number,
  curve: number,
): View {
  const norm = 1 + curve / 3;
  const k = Math.min(w / DESIGN_W, h / DESIGN_H) * dpr * norm;
  return { w, h, dpr, k, wd: (w * dpr) / k, hd: (h * dpr) / k, curve, norm };
}

/** How far right of the screen's left edge an anchor's own x = 0 sits, in the design's pixels. */
export const anchorX = (v: View, a: Anchor) =>
  a === "top" ? (v.wd - DESIGN_W) / 2 : a === "bl" ? 0 : v.wd - DESIGN_W;

/** The largest any part of the HUD is drawn, relative to the view's scale: at the screen's left and right edges. */
export const bendMax = (v: View) => (1 + v.curve) / v.norm;

/** Where a point of the screen, `x` design pixels from its left edge, sits across it: -1 to 1. */
const across = (v: View, x: number) => (x - v.wd / 2) / (v.wd / 2);

/** How large the HUD is drawn at an anchor's `x`, relative to the view's scale. */
export function bendScale(v: View, a: Anchor, x: number): number {
  const u = across(v, x + anchorX(v, a));
  return (1 + v.curve * u * u) / v.norm;
}

/**
 * Where a point of the design lands on the screen, in CSS pixels, written into `out` as x, y.
 * `x` and `y` are in the anchor's own design pixels.
 */
export function bend(
  v: View,
  a: Anchor,
  x: number,
  y: number,
  out: { x: number; y: number },
): void {
  const u = across(v, x + anchorX(v, a));
  // Sizes grow as 1 + c u^2, so positions run as its integral, u + c u^3 / 3. Dividing by norm makes the
  // screen's edges (u = -1 and 1) land exactly on themselves.
  const bentX = (v.wd / 2) * (1 + (u + (v.curve * u * u * u) / 3) / v.norm);
  const size = (1 + v.curve * u * u) / v.norm;
  const bentY = a === "top" ? y * size : v.hd - (DESIGN_H - y) * size;
  const css = v.k / v.dpr;
  out.x = bentX * css;
  out.y = bentY * css;
}
