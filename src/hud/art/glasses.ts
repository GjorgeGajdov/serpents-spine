/**
 * The sunglasses button, above the sound button in the bottom-right corner: the same round dark button with a fine gold
 * ring, a small pair of sport shades in the middle (a pale gold outline while they are off; the lenses filled with jade
 * glow while they are on), and the G key cap beside it. The icon is SVG path data on a 24 x 24 grid.
 */
import { DESIGN_H, DESIGN_W, GOLD, JADE } from "../../constants";
import type { Box, Ctx } from "../types";
import { hair, scaleOf, text } from "./draw";

/** The button's centre and radius, in design pixels (just above the sound button's). */
const CX = DESIGN_W - 62;
const CY = DESIGN_H - 62 - 54;
const R = 21;

/** The area the button's layer covers, and the area a click on it counts in (a little larger than the ring). */
export const GLASSES_BOX: Box = [
  DESIGN_W - 200,
  DESIGN_H - 62 - 54 - 62,
  DESIGN_W,
  DESIGN_H - 62 - 54 + 40,
];
export const GLASSES_HIT: Box = [
  CX - R - 8,
  CY - R - 8,
  CX + R + 8,
  CY + R + 8,
];

// The shades: two wraparound lenses, the bridge, and the temples running back.
const LENSES =
  "M3.2 9.9c0-1 .7-1.7 1.8-1.7h4.9c1 0 1.7.6 1.9 1.6l.3 1.5c.2 1.7-.8 3-2.5 3H6c-1.5 0-2.4-1-2.6-2.4zM20.8 9.9c0-1-.7-1.7-1.8-1.7h-4.9c-1 0-1.7.6-1.9 1.6l-.3 1.5c-.2 1.7.8 3 2.5 3H18c1.5 0 2.4-1 2.6-2.4z";
const FRAME = "M11.7 10.2q.3-.5.6 0M3.2 9.6L1.4 8.8M20.8 9.6l1.8-.8";

/** A soft, round shade behind the button (and its key cap), like the one behind the sound button. */
function shade(ctx: Ctx, withKey: boolean) {
  ctx.save();
  ctx.translate(withKey ? CX - 18 : CX, CY);
  ctx.scale(withKey ? 95 : 58, 56);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(6,6,12,0.32)");
  g.addColorStop(0.55, "rgba(6,6,12,0.18)");
  g.addColorStop(1, "rgba(6,6,12,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The button, showing the sunglasses `on` or off; on a touch screen (`touch`) without the G key cap beside it. */
export function paintGlasses(ctx: Ctx, on: boolean, touch = false) {
  const k = scaleOf(ctx);
  shade(ctx, !touch);

  ctx.beginPath();
  ctx.arc(CX, CY, R, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(10,10,18,0.55)";
  ctx.fill();
  hair(ctx, `rgba(${GOLD},0.85)`, 1.2);
  ctx.beginPath();
  ctx.arc(CX, CY, R - 3.5, 0, Math.PI * 2);
  hair(ctx, `rgba(${GOLD},0.25)`, 0.9);

  ctx.save();
  ctx.translate(CX - 14, CY - 13.5);
  ctx.scale(28 / 24, 28 / 24);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 1.5;
  const lenses = new Path2D(LENSES);
  if (on) {
    ctx.shadowColor = `rgba(${JADE},0.9)`;
    ctx.shadowBlur = 6 * k;
    ctx.fillStyle = `rgba(${JADE},0.55)`;
    ctx.fill(lenses);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgb(${JADE})`;
  } else {
    ctx.strokeStyle = `rgba(${GOLD},0.95)`;
  }
  ctx.stroke(lenses);
  ctx.strokeStyle = `rgba(${GOLD},0.95)`;
  ctx.stroke(new Path2D(FRAME));
  ctx.restore();

  // The G key cap, to the left of the button (a touch screen has no keys: the button is tapped).
  if (touch) return;
  const capX = CX - R - 26;
  ctx.beginPath();
  ctx.roundRect(capX - 10, CY - 9, 20, 18, 3.4);
  ctx.fillStyle = "rgba(10,10,18,0.45)";
  ctx.fill();
  hair(ctx, `rgba(${GOLD},0.82)`, 1.1);
  text(ctx, "G", capX, CY + 4.4, { size: 12, weight: 600, align: "center" });
}
