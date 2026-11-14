/**
 * The artwork for the lights that move along the glass: the one sprite they all share, and the edges they ride.
 */
import type { Ctx } from "../types";
import { GOLD_PTS, LIP_PTS } from "./corners";
import { mirrorPts } from "./draw";
import { W_LOWER } from "./top";

/** The moving glint's sprite: a soft white dot with a streak through it, on black (it is added, tinted, by the shader). */
export function paintGlintSprite(ctx: Ctx, size: number) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  const c = size / 2;
  let g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, "rgba(255,255,255,0.75)");
  g.addColorStop(0.16, "rgba(255,255,255,0.34)");
  g.addColorStop(0.45, "rgba(255,255,255,0.08)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(c, c);
  ctx.scale(c, c * 0.07);
  g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.4)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The paths the moving glints ride along, in mockup pixels. */
export const GLINT_PATHS = {
  lipRight: mirrorPts(LIP_PTS),
  goldRight: mirrorPts(GOLD_PTS),
  goldLeft: GOLD_PTS,
  wingLeft: W_LOWER,
  wingRight: mirrorPts(W_LOWER),
} as const;
