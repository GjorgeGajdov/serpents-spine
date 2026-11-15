/**
 * The top of the HUD: the balance dial in the middle, and the labels of the two read-outs in the top corners. There
 * is no mask or glass: each piece floats over the world on its own, with a soft shade behind it so it reads against
 * a bright sky.
 */
import { DESIGN_W, DIAL_CX, DIAL_CY } from "../../constants";
import type { Ctx, HudTexts } from "../types";
import { paintDial } from "./dial";
import { axisGradient, dialAngle } from "./draw";
import { readoutLabel } from "./readouts";

/** A soft, round shade: dark in the middle, fading to nothing at its edge. */
export function shade(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(6,6,12,${alpha})`);
  g.addColorStop(0.55, `rgba(6,6,12,${alpha * 0.6})`);
  g.addColorStop(1, "rgba(6,6,12,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The top: a shade behind each read-out and behind the dial, the dial, and the read-outs' labels. */
export function paintTop(ctx: Ctx, tx: HudTexts) {
  shade(ctx, 300, 74, 230, 62, 0.42);
  shade(ctx, DESIGN_W - 300, 74, 230, 62, 0.42);

  // Behind the dial: a dark band along its arc, melting away at both ends.
  ctx.beginPath();
  ctx.arc(DIAL_CX, DIAL_CY, 712, dialAngle(-23), dialAngle(23));
  ctx.lineWidth = 44;
  ctx.lineCap = "butt";
  ctx.strokeStyle = axisGradient(ctx, "x", [
    [DIAL_CX - 280, "rgba(6,6,12,0)"],
    [DIAL_CX - 120, "rgba(6,6,12,0.2)"],
    [DIAL_CX + 120, "rgba(6,6,12,0.2)"],
    [DIAL_CX + 280, "rgba(6,6,12,0)"],
  ]);
  ctx.stroke();

  paintDial(ctx, tx.balance);
  readoutLabel(ctx, "left", tx.speed);
  readoutLabel(ctx, "right", tx.distance);
}
