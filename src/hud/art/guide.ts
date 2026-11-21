/**
 * The guide shown for a few seconds at the start of a run on a touch screen: a band across the middle of the screen, split
 * where the screen's zones are, saying what a finger held in each does (see game/Touch.ts). With the tilt balancing, the
 * outer sides are where thumbs rest (nothing) and the middle runs faster; without it, the outer sides balance. The zones are
 * fractions of the screen's width, so the band spans the screen and is painted at its real width.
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

/** The band's rows (the same whatever the screen's width), centred on the middle of the design. */
export const GUIDE_BAND: Box = [
  0,
  DESIGN_H / 2 - 62,
  DESIGN_W,
  DESIGN_H / 2 + 62,
];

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
 * Paints the band. `x0` is the screen's left edge in the design's pixels, `size` the lettering's size (larger on a touch
 * screen, so it reads), `tilt` whether the tilt balances.
 */
export function paintGuide(
  ctx: Ctx,
  tx: HudTexts,
  x0: number,
  size: number,
  tilt: boolean,
) {
  const width = DESIGN_W - 2 * x0;
  const zone = tilt ? TOUCH_REST : TOUCH_EDGE;
  const top = GUIDE_BAND[1];
  const bottom = GUIDE_BAND[3];
  const left = x0;
  const a = x0 + width * zone;
  const b = x0 + width * (1 - zone);
  const right = x0 + width;

  const fill = (from: number, to: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(from, top, to - from, bottom - top);
  };
  // A soft dark base, so the words read on a bright sky.
  fill(left, right, "rgba(6,6,12,0.34)");
  const side = tilt ? "rgba(255,255,255,0.06)" : `rgba(${GOLD},0.12)`;
  fill(left, a, side);
  fill(a, b, `rgba(${JADE},0.16)`);
  fill(b, right, side);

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
    const first =
      (top + bottom) / 2 - ((rows.length - 1) * lead) / 2 + size * 0.35;
    rows.forEach((row, r) => {
      text(ctx, row, (from + to) / 2, first + r * lead, {
        ...style,
        color: colour,
      });
    });
  });
}
