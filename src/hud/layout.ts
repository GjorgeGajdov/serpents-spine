/**
 * How the HUD's design is fitted to the real screen: one scale fits the whole design. The top (the dial and the
 * read-outs) is centred on the screen; the bottom-left corner (the key hints) hugs its own corner, and the pause
 * card sits in the middle both ways.
 */
import {
  DESIGN_H,
  DESIGN_W,
  TOUCH_BUTTON_MAX,
  TOUCH_TARGET_PX,
} from "../constants";
import type { Anchor, Box, View } from "./types";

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

/**
 * How much larger the bottom-right buttons are drawn: 1 with a mouse; on a touch screen enough to make the area that
 * counts as a tap on one (`hitSize`, in design pixels) at least TOUCH_TARGET_PX CSS pixels across, up to TOUCH_BUTTON_MAX.
 */
export function cornerScale(v: View, touch: boolean, hitSize: number): number {
  if (!touch) return 1;
  const css = v.k / v.dpr;
  return Math.min(
    TOUCH_BUTTON_MAX,
    Math.max(1, TOUCH_TARGET_PX / (hitSize * css)),
  );
}

/** A box of the bottom-right corner's artwork, grown by `s` about the screen's bottom-right corner. */
export function growCorner(box: Box, s: number): Box {
  const x = (v: number) => DESIGN_W - (DESIGN_W - v) * s;
  const y = (v: number) => DESIGN_H - (DESIGN_H - v) * s;
  return [x(box[0]), y(box[1]), x(box[2]), y(box[3])];
}
