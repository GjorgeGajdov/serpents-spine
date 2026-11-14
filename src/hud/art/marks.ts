/**
 * The small marks the instruments are made of: the two icons, the red diamond and the bar of chevrons.
 */
import { CINNABAR, GOLD, JADE } from "../../constants";
import type { Ctx } from "../types";
import { hair, scaleOf } from "./draw";

/** Speed's mark: a cloud scroll, the curl of wind, with two short streaks trailing it. Drawn in a 12 x 10 box. */
export function cloudIcon(ctx: Ctx, x: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(x + 0.6, y + 8.6);
  ctx.lineTo(x + 7, y + 8.6);
  // Round the outside of the curl, then on into its centre.
  ctx.arc(x + 7, y + 5.4, 3.2, Math.PI / 2, Math.PI, true);
  ctx.arc(x + 5.4, y + 5.4, 1.6, Math.PI, 0, true);
  ctx.moveTo(x + 0.4, y + 5.7);
  ctx.lineTo(x + 2.3, y + 5.7);
  ctx.moveTo(x + 1.6, y + 2.8);
  ctx.lineTo(x + 3.4, y + 2.8);
  hair(ctx, `rgb(${JADE})`, 1.3, [`rgba(${JADE},0.7)`, 3]);
}

/** Distance's mark: the serpent itself, a winding body in jade with a red head. Drawn in a 12 x 10 box. */
export function serpentIcon(ctx: Ctx, x: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(x + 0.8, y + 6.8);
  ctx.bezierCurveTo(x + 2.4, y + 2.2, x + 4.2, y + 2.2, x + 5.4, y + 5);
  ctx.bezierCurveTo(x + 6.6, y + 7.8, x + 8, y + 7.8, x + 9, y + 4.8);
  hair(ctx, `rgb(${JADE})`, 1.5, [`rgba(${JADE},0.7)`, 3]);
  diamond(ctx, x + 10.2, y + 3.2, 1.9);
}

/** A small cinnabar diamond with its glow: the serpent's head, and the mark at each limit of the dial. */
export function diamond(ctx: Ctx, x: number, y: number, r: number) {
  const k = scaleOf(ctx);
  ctx.save();
  ctx.shadowColor = `rgba(${CINNABAR},0.8)`;
  ctx.shadowBlur = 5 * k;
  ctx.fillStyle = `rgb(${CINNABAR})`;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * A bar of chevrons, like scales laid in a row. `dir` 1 runs left to right from x0, -1 right to left from x1;
 * `fraction` of them are lit, the leading one brightest. A fine ruler runs under it.
 */
export function chevronBar(
  ctx: Ctx,
  x0: number,
  x1: number,
  y: number,
  fraction: number,
  dir: 1 | -1,
  rgb: string,
) {
  const pitch = 7.4;
  const h = 6.5;
  const body = 4.4;
  const nose = 3;
  const n = Math.max(1, Math.floor((x1 - x0 - nose) / pitch));
  const lit = Math.round(Math.min(1, Math.max(0, fraction)) * n);
  const origin = dir === 1 ? x0 : x1;
  const cell = (i: number) => {
    const x = origin + dir * i * pitch;
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + dir * body, y - h);
    ctx.lineTo(x + dir * (body + nose), y);
    ctx.lineTo(x + dir * body, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + dir * nose, y);
    ctx.closePath();
  };
  const k = scaleOf(ctx);
  // Unlit.
  ctx.beginPath();
  for (let i = lit; i < n; i++) cell(i);
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  ctx.fill();
  // Lit, with their glow; then the leading one, near white.
  if (lit > 0) {
    ctx.save();
    ctx.shadowColor = `rgba(${rgb},0.8)`;
    ctx.shadowBlur = 6 * k;
    ctx.beginPath();
    for (let i = 0; i < lit - 1; i++) cell(i);
    ctx.fillStyle = `rgb(${rgb})`;
    ctx.fill();
    ctx.beginPath();
    cell(lit - 1);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }
  // The ruler.
  const span = (n - 1) * pitch + body + nose;
  const ry = y + h + 5.5;
  ctx.beginPath();
  ctx.moveTo(origin, ry);
  ctx.lineTo(origin + dir * span, ry);
  for (let i = 0; i <= 4; i++) {
    const x = origin + (dir * span * i) / 4;
    ctx.moveTo(x, ry);
    ctx.lineTo(x, ry + (i % 2 === 0 ? 4 : 2.5));
  }
  hair(ctx, `rgba(${GOLD},0.42)`, 1);
}
