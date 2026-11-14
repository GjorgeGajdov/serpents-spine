/**
 * How the HUD's design is fitted to the real screen.
 *
 * One scale fits the whole design. The top of the mask is centred on the screen; each bottom corner hugs its own
 * corner. Positions are worked out in device pixels, so painted textures land on whole pixels.
 */
import { DESIGN_H, DESIGN_W } from "../constants";
import type { Anchor, View } from "./types";

export function viewFor(w: number, h: number, dpr: number): View {
  return { w, h, dpr, k: Math.min(w / DESIGN_W, h / DESIGN_H) * dpr };
}

/** Where the design's origin lands for an anchor, in device pixels. */
export const originX = (v: View, a: Anchor) =>
  a === "top"
    ? (v.w * v.dpr) / 2 - (DESIGN_W / 2) * v.k
    : a === "bl"
      ? 0
      : v.w * v.dpr - DESIGN_W * v.k;

export const originY = (v: View, a: Anchor) =>
  a === "top" ? 0 : v.h * v.dpr - DESIGN_H * v.k;
