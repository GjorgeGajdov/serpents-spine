/**
 * How the HUD's design is fitted to the real screen: one scale fits the whole design. The top (the dial and the
 * read-outs) is centred on the screen; the bottom-left corner (the key hints) hugs its own corner, and the pause
 * card sits in the middle both ways.
 */
import { DESIGN_H, DESIGN_W } from "../constants";
import type { Anchor, View } from "./types";

/** The view for a screen of `w` x `h` CSS pixels at `dpr` device pixels each. */
export function viewFor(w: number, h: number, dpr: number): View {
  const k = Math.min(w / DESIGN_W, h / DESIGN_H) * dpr;
  return { w, h, dpr, k, wd: (w * dpr) / k, hd: (h * dpr) / k };
}

/** How far right of the screen's left edge an anchor's own x = 0 sits, in the design's pixels. */
export const anchorX = (v: View, a: Anchor) =>
  a === "top" || a === "centre"
    ? (v.wd - DESIGN_W) / 2
    : a === "bl"
      ? 0
      : v.wd - DESIGN_W;

/** How far down from the screen's top edge an anchor's own y = 0 sits, in the design's pixels. */
const anchorY = (v: View, a: Anchor) =>
  a === "top" ? 0 : a === "centre" ? (v.hd - DESIGN_H) / 2 : v.hd - DESIGN_H;

/**
 * Where a point of the design lands on the screen, in CSS pixels, written into `out` as x, y.
 * `x` and `y` are in the anchor's own design pixels.
 */
export function toScreen(
  v: View,
  a: Anchor,
  x: number,
  y: number,
  out: { x: number; y: number },
): void {
  const css = v.k / v.dpr;
  out.x = (x + anchorX(v, a)) * css;
  out.y = (y + anchorY(v, a)) * css;
}
