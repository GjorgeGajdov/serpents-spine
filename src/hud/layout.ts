/**
 * How the HUD's design is fitted to the real screen: one scale fits the whole design. The top (the dial and the
 * read-outs) is centred on the screen; the bottom-left corner (the key hints) hugs its own corner, and the pause
 * card sits in the middle both ways.
 */
import {
  DESIGN_H,
  DESIGN_W,
  TOUCH_BUTTON_MAX,
  TOUCH_CARD_FIT,
  TOUCH_CARD_MAX,
  TOUCH_CARD_TEXT_PX,
  TOUCH_CORNER_MARGIN_PX,
  TOUCH_DIAL_LABEL_PX,
  TOUCH_DIAL_SHARE,
  TOUCH_HINTS_FIT,
  TOUCH_HINTS_MAX,
  TOUCH_HINTS_TEXT_PX,
  TOUCH_READOUT_DIGIT_PX,
  TOUCH_READOUT_MAX,
  TOUCH_READOUT_SHARE,
  TOUCH_TARGET_PX,
  TOUCH_TOP_GAP_PX,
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
    : a === "bl" || a === "tl"
      ? 0
      : v.wd - DESIGN_W;

/** How far down from the screen's top edge an anchor's own y = 0 sits, in the design's pixels. */
const anchorY = (v: View, a: Anchor) =>
  a === "top" || a === "tl" || a === "tr"
    ? 0
    : a === "centre"
      ? (v.hd - DESIGN_H) / 2
      : v.hd - DESIGN_H;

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

/** A box of the design, grown by `s` about the point (`cx`, `cy`), then moved by (`dx`, `dy`). */
export function growAbout(
  box: Box,
  s: number,
  cx: number,
  cy: number,
  dx = 0,
  dy = 0,
): Box {
  const x = (v: number) => cx + (v - cx) * s + dx;
  const y = (v: number) => cy + (v - cy) * s + dy;
  return [x(box[0]), y(box[1]), x(box[2]), y(box[3])];
}

/** A box of the bottom-right corner's artwork, grown by `s` about the screen's bottom-right corner, then moved by (`dx`, `dy`). */
export function growCorner(box: Box, s: number, dx = 0, dy = 0): Box {
  return growAbout(box, s, DESIGN_W, DESIGN_H, dx, dy);
}

/**
 * How far a bottom corner's drawing (grown `s` times about its corner) must move toward the middle of the screen, in
 * design pixels sideways and up, for its visible edge to sit TOUCH_CORNER_MARGIN_PX from the screen's side and bottom.
 * `edgeX` and `edgeY` are how far that edge is from the corner in the design, unscaled. Negative moves it toward the corner.
 */
export function cornerShift(
  v: View,
  touch: boolean,
  s: number,
  edgeX: number,
  edgeY: number,
): { x: number; y: number } {
  if (!touch) return { x: 0, y: 0 };
  const want = TOUCH_CORNER_MARGIN_PX / (v.k / v.dpr);
  return { x: want - edgeX * s, y: want - edgeY * s };
}

/**
 * How much larger the card (of the pause and after a fall, `box` its area, `smallest` the height of its smallest
 * lettering in design pixels) is drawn: 1 with a mouse; on a touch screen enough to make that lettering TOUCH_CARD_TEXT_PX
 * CSS pixels tall, as far as the card still fits the screen (its words take about 60% of its width) and TOUCH_CARD_MAX.
 */
export function cardScale(
  v: View,
  touch: boolean,
  box: Box,
  smallest: number,
): number {
  if (!touch) return 1;
  const css = v.k / v.dpr;
  const wanted = TOUCH_CARD_TEXT_PX / (smallest * css);
  const fitH = (TOUCH_CARD_FIT * v.h) / ((box[3] - box[1]) * css);
  const fitW = (TOUCH_CARD_FIT * v.w) / ((box[2] - box[0]) * 0.6 * css);
  return Math.max(1, Math.min(wanted, fitH, fitW, TOUCH_CARD_MAX));
}

/** How the top is drawn: the read-outs' scale and the dial's, and how far the read-outs sit from the screen's side and top. */
export interface TopScales {
  readout: number;
  dial: number;
  /** The dial's label's size, in the dial's own design pixels. */
  label: number;
  /** In the design's pixels. */
  margin: number;
  inset: number;
}

/**
 * How the top is drawn (see TOUCH_READOUT_DIGIT_PX and the rest): as designed with a mouse. `group` is the width of one
 * read-out in the design, `digit` the height of its digits, `dialWidth` the dial's width, `side` and `top` how far inside
 * a read-out's area its drawing starts (so its drawing, not its area, sits TOUCH_CORNER_MARGIN_PX from the corner).
 */
export function topScales(
  v: View,
  touch: boolean,
  group: number,
  digit: number,
  dialWidth: number,
  side: number,
  top: number,
): TopScales {
  if (!touch) return { readout: 1, dial: 1, label: 12.5, margin: 0, inset: 0 };
  const css = v.k / v.dpr;
  const readout = Math.max(
    1,
    Math.min(
      TOUCH_READOUT_DIGIT_PX / (digit * css),
      TOUCH_READOUT_MAX,
      (TOUCH_READOUT_SHARE * v.w) / (2 * group * css),
    ),
  );
  const room =
    v.w -
    2 * (TOUCH_CORNER_MARGIN_PX + group * readout * css + TOUCH_TOP_GAP_PX);
  const dial = Math.max(
    1,
    Math.min(
      (TOUCH_DIAL_SHARE * v.w) / (dialWidth * css),
      room / (dialWidth * css),
    ),
  );
  return {
    readout,
    dial,
    label: Math.max(12.5, TOUCH_DIAL_LABEL_PX / (dial * css)),
    margin: TOUCH_CORNER_MARGIN_PX / css - side * readout,
    inset: TOUCH_CORNER_MARGIN_PX / css - top * readout,
  };
}

/**
 * How much larger the hints in the bottom-left corner (`rows` design pixels tall, their lettering `text` design pixels
 * tall) are drawn: 1 with a mouse; on a touch screen enough to make the lettering TOUCH_HINTS_TEXT_PX CSS pixels tall,
 * as far as the rows still fit TOUCH_HINTS_FIT of the screen's height, and TOUCH_HINTS_MAX.
 */
export function hintsScale(
  v: View,
  touch: boolean,
  rows: number,
  text: number,
): number {
  if (!touch) return 1;
  const css = v.k / v.dpr;
  const wanted = TOUCH_HINTS_TEXT_PX / (text * css);
  const fit = (TOUCH_HINTS_FIT * v.h) / (rows * css);
  return Math.max(1, Math.min(wanted, fit, TOUCH_HINTS_MAX));
}
