/**
 * One soft, round shade behind both buttons in the bottom-right corner (sunglasses above, sound below) and their key
 * caps, like the one behind the key hints on the left: dark in the middle, fading to nothing at its edge. It is one
 * shade for the pair, not one each, so the two never show as overlapping circles.
 */
import { DESIGN_H, DESIGN_W } from "../../constants";
import type { Box, Ctx } from "../types";

/** The area the shade's layer covers. */
export const BUTTONS_BOX: Box = [
  DESIGN_W - 280,
  DESIGN_H - 240,
  DESIGN_W,
  DESIGN_H,
];

/** The middle of the pair: between the two buttons, and a little left of them where the key caps are. */
const CY = DESIGN_H - 89;

/** Paints the shade; on a touch screen (`touch`) there are no key caps, so it is narrower and centred on the buttons. */
export function paintButtonsShade(ctx: Ctx, touch = false) {
  ctx.save();
  ctx.translate(touch ? DESIGN_W - 62 : DESIGN_W - 84, CY);
  ctx.scale(touch ? 84 : 124, 104);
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
