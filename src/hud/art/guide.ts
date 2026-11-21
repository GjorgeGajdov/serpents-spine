/**
 * The guide shown for a few seconds at the start of a run on a touch screen: the screen's zones as faint full-height
 * columns (a thin strip would look as if only the strip were touch-sensitive), each saying in the middle what a finger held
 * in it does (see game/Touch.ts). With the tilt balancing, the
 * outer sides are where thumbs rest (nothing) and the middle runs faster; without it, the outer sides balance. The zones are
 * fractions of the screen's width, so the columns span the screen and are painted at its real size.
 */
import {
  DESIGN_H,
  DESIGN_W,
  GOLD,
  JADE,
  TOUCH_EDGE,
  TOUCH_REST,
} from "../../constants";
import type { Box, Ctx, HudTexts } from "../types";
import { hair, setFont, text } from "./draw";

/** Half the height of the darker plate the words sit on, centred on the middle of the design. */
const PLATE = 62;

/** Words broken into lines no wider than `max`, in the font set on `ctx`. */
function lines(ctx: Ctx, words: string[], max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) out.push(line);
  return out;
}

/**
 * Paints the columns. `x0` is the screen's left edge in the design's pixels, `top` and `bottom` its top and bottom edges
 * in them, `size` the lettering's size (larger on a touch screen, so it reads), `tilt` whether the tilt balances.
 */
export function paintGuide(
  ctx: Ctx,
  tx: HudTexts,
  x0: number,
  top: number,
  bottom: number,
  size: number,
  tilt: boolean,
) {
  const width = DESIGN_W - 2 * x0;
  const zone = tilt ? TOUCH_REST : TOUCH_EDGE;
  const middle = DESIGN_H / 2;
  const left = x0;
  const a = x0 + width * zone;
  const b = x0 + width * (1 - zone);
  const right = x0 + width;

  const fill = (from: number, to: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(from, top, to - from, bottom - top);
  };
  const side = tilt ? "rgba(255,255,255,0.05)" : `rgba(${GOLD},0.1)`;
  fill(left, a, side);
  fill(a, b, `rgba(${JADE},0.13)`);
  fill(b, right, side);

  // A soft dark plate under the words, so they read on a bright sky.
  ctx.fillStyle = "rgba(6,6,12,0.3)";
  ctx.fillRect(left, middle - PLATE, right - left, PLATE * 2);

  // Where one zone ends and the next begins.
  for (const x of [a, b]) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    hair(ctx, `rgba(${GOLD},0.55)`, 1.2);
  }

  // What a finger held in each does.
  const style = {
    size,
    weight: 500,
    spacing: size * 0.12,
    align: "center" as const,
  };
  ctx.save();
  setFont(ctx, style);
  const labels: [number, number, string, string][] = [
    [left, a, tilt ? tx.guideRest : tx.guideLean, "rgba(255,255,255,0.9)"],
    [a, b, tx.guideRun, "rgba(255,255,255,0.97)"],
    [b, right, tilt ? tx.guideRest : tx.guideLean, "rgba(255,255,255,0.9)"],
  ];
  const wrapped = labels.map(([from, to, words]) =>
    lines(ctx, words.toUpperCase().split(" "), (to - from) * 0.86),
  );
  ctx.restore();
  labels.forEach(([from, to, , colour], i) => {
    const rows = wrapped[i];
    const lead = size * 1.35;
    const first = middle - ((rows.length - 1) * lead) / 2 + size * 0.35;
    rows.forEach((row, r) => {
      text(ctx, row, (from + to) / 2, first + r * lead, {
        ...style,
        color: colour,
      });
    });
  });
}
