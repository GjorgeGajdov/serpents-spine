/**
 * The key hints in the bottom-left corner: one row a move, its key caps and then its name, behind a thin gold
 * bracket with a key-fret at each end. The names run on to the right, so a longer translation only makes its row
 * longer. Each cap also has a lit state, laid over it while its key is held.
 */
import { DESIGN_H, GOLD, JADE } from "../../constants";
import type { Ctx, HudTexts, KeyCap } from "../types";
import { hair, scaleOf, text } from "./draw";
import { edgesIcon, holdIcon, swipeIcon, tiltIcon } from "./gestures";

/** The rows, from the top: the middle of each, in design pixels from the top of the screen. */
const ROW = [
  DESIGN_H - 166,
  DESIGN_H - 138,
  DESIGN_H - 110,
  DESIGN_H - 82,
  DESIGN_H - 54,
];
/** Where the caps start, and how tall they are. */
const LEFT = 60;
const CAP_H = 18;

/** The key caps. Their places are fixed (not measured from the text), so the lit overlays always line up. */
export const KEYS = {
  w: { label: "W", s: LEFT, row: 0, w: 22 },
  s: { label: "S", s: LEFT, row: 1, w: 22 },
  a: { label: "A", s: LEFT, row: 2, w: 22 },
  d: { label: "D", s: LEFT + 27, row: 2, w: 22 },
  " ": { label: "SPACE", s: LEFT, row: 3, w: 58 },
  escape: { label: "ESC", s: LEFT, row: 4, w: 34 },
} as const satisfies Record<string, KeyCap>;
export type KeyName = keyof typeof KEYS;

/** The area the hints' layer covers (drawn larger from the bottom-left corner on a touch screen), and its lettering. */
export const HINTS_BOX = [0, DESIGN_H - 260, 560, DESIGN_H] as const;
export const HINTS_ROWS = 260;
export const HINTS_TEXT = 12;

/** On a touch screen, how far the drawing's left edge (the bracket) and its bottom edge are from the screen's corner. */
export const HINTS_EDGE_X = LEFT - 16;
export const HINTS_EDGE_Y = DESIGN_H - (ROW[3] + 16);

/** The names' size on a touch screen, in design pixels (12 as designed with keys). */
const TOUCH_NAME_SIZE = 10.2;

/** Where every row's name starts: past the widest row of caps. */
const NAMES_AT = LEFT + 74;

/** A cap's centre on the screen. */
function capCentre(cap: KeyCap): [number, number] {
  return [cap.s + cap.w / 2, ROW[cap.row]];
}

/** The square of screen a cap's lit overlay needs, in design pixels. */
export function keyBox(
  name: KeyName,
): readonly [number, number, number, number] {
  const cap = KEYS[name];
  const [x, y] = capCentre(cap);
  const r = cap.w / 2 + 12;
  return [x - r, y - r, x + r, y + r];
}

function keyCap(ctx: Ctx, cap: KeyCap, lit: boolean) {
  const [x, y] = capCentre(cap);
  paintCap(ctx, cap.label, x, y, cap.w, lit);
}

/** A key cap `w` wide, centred on (x, y), lettered `label`: dark with a gold edge, or lit jade while held. */
export function paintCap(
  ctx: Ctx,
  label: string,
  x: number,
  y: number,
  w: number,
  lit = false,
) {
  const k = scaleOf(ctx);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - CAP_H / 2, w, CAP_H, 3.4);
  if (lit) {
    ctx.shadowColor = `rgba(${JADE},0.95)`;
    ctx.shadowBlur = 8 * k;
    ctx.fillStyle = `rgba(${JADE},0.4)`;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    hair(ctx, "rgba(220,255,240,1)", 1.4);
  } else {
    ctx.fillStyle = "rgba(10,10,18,0.45)";
    ctx.fill();
    hair(ctx, `rgba(${GOLD},0.82)`, 1.1);
  }
  text(ctx, label, x, y + 4.4, {
    size: 12,
    weight: 600,
    align: "center",
    spacing: label.length > 1 ? 0.6 : 0,
  });
}

/** One unit of key-fret, a small square spiral, at (x, y), curling down (`dir` 1) or up (-1). */
function fretEnd(ctx: Ctx, x: number, y: number, dir: 1 | -1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 7, y);
  ctx.lineTo(x + 7, y + dir * 6);
  ctx.lineTo(x + 2.5, y + dir * 6);
  ctx.lineTo(x + 2.5, y + dir * 3);
  ctx.lineTo(x + 4.5, y + dir * 3);
  hair(ctx, `rgba(${GOLD},0.8)`, 1);
}

/** A soft, round shade behind the hints: dark in the middle, fading to nothing at its edge. */
function shade(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(6,6,12,0.38)");
  g.addColorStop(0.55, "rgba(6,6,12,0.23)");
  g.addColorStop(1, "rgba(6,6,12,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * The bottom-left corner: a soft shade, the bracket, the key caps and the moves' names. On a touch screen
 * (`touch`), each row shows the gesture instead of the keys: hold, swipe down, tilt (or, where the device does not
 * report its tilt, hold an edge: `tilt` false), swipe up: four rows, with no pause. (The caller draws it larger on a small
 * screen.)
 */
export function paintBottomLeft(
  ctx: Ctx,
  tx: HudTexts,
  touch = false,
  tilt = true,
) {
  shade(ctx, 150, ROW[2], 220, 122);

  // The bracket: a gold line down the left of the rows, a key-fret at each end.
  const top = ROW[0] - 16;
  const bottom = ROW[touch ? 3 : ROW.length - 1] + 16;
  ctx.beginPath();
  ctx.moveTo(LEFT - 16, top);
  ctx.lineTo(LEFT - 16, bottom);
  hair(ctx, `rgba(${GOLD},0.7)`, 1.1);
  fretEnd(ctx, LEFT - 16, top, 1);
  fretEnd(ctx, LEFT - 16, bottom, -1);

  if (touch) {
    const x = LEFT + 26;
    holdIcon(ctx, x, ROW[0]);
    swipeIcon(ctx, x, ROW[1], 1);
    if (tilt) tiltIcon(ctx, x - 2, ROW[2]);
    else edgesIcon(ctx, x - 2, ROW[2]);
    swipeIcon(ctx, x, ROW[3], -1);
  } else {
    for (const name of Object.keys(KEYS) as KeyName[])
      keyCap(ctx, KEYS[name], false);
  }
  const names = [tx.accelerate, tx.slide, tx.balanceKeys, tx.jump];
  if (!touch) names.push(tx.pause);
  names.forEach((name, row) => {
    // (On a touch screen the names are a little smaller than the icons beside them; the whole is drawn larger there.)
    const size = touch ? TOUCH_NAME_SIZE : 12;
    text(ctx, name.toUpperCase(), NAMES_AT, ROW[row] + size * 0.358, {
      size,
      weight: 500,
      spacing: (1.6 * size) / 12,
      color: "rgba(255,255,255,0.92)",
    });
  });
}

/** A key cap's lit state, laid over the cap while its key is held. */
export function paintKeyDown(ctx: Ctx, name: KeyName) {
  keyCap(ctx, KEYS[name], true);
}
