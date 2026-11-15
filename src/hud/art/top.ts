/**
 * The top of the HUD: the balance dial in the middle, and the labels of the two read-outs in the top corners. There
 * is no mask or glass: the pieces float over the world, over one soft shade that darkens the top of the screen from
 * edge to edge, so they read against a bright sky.
 */
import { DESIGN_W } from "../../constants";
import type { Ctx, HudTexts } from "../types";
import { paintDial } from "./dial";
import { readoutLabel } from "./readouts";

/** How far down the top's shade reaches, in design pixels, and how dark it is at the very top. */
const SHADE_DEPTH = 150;
const SHADE_DARK = 0.5;

/**
 * The top: the shade across the whole width (`x0` is the screen's left edge in design pixels, so it reaches both
 * edges on a screen wider than the design), the dial, and the read-outs' labels.
 */
export function paintTop(ctx: Ctx, tx: HudTexts, x0: number) {
  const g = ctx.createLinearGradient(0, 0, 0, SHADE_DEPTH);
  g.addColorStop(0, `rgba(6,6,12,${SHADE_DARK})`);
  g.addColorStop(0.45, `rgba(6,6,12,${SHADE_DARK * 0.45})`);
  g.addColorStop(1, "rgba(6,6,12,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x0, 0, DESIGN_W - 2 * x0, SHADE_DEPTH);

  paintDial(ctx, tx.balance);
  readoutLabel(ctx, "left", tx.speed);
  readoutLabel(ctx, "right", tx.distance);
}
