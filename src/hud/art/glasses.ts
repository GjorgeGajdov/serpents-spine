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

// The shades, as in the sunglasses emoji: two wide lenses with flat tops, the bottom outer corner swept round and the inner one
// tighter, a curved bridge across the top, and thin arms running out and a little down.
const LENSES =
  "M3.6 8.6h7.2V12c0 2.4-1.4 3.8-3.4 3.8C4.6 15.8 3 14 3 11.6V9.2q0-.6.6-.6zM20.4 8.6h-7.2V12c0 2.4 1.4 3.8 3.4 3.8 2.8 0 4.4-1.8 4.4-4.2V9.2q0-.6-.6-.6z";
const FRAME = "M10.8 9.4Q12 8 13.2 9.4M3.1 9L1.2 9.9M20.9 9l1.9.9";

/** The button, showing the sunglasses `on` or off; on a touch screen (`touch`) without the G key cap beside it. */
export function paintGlasses(ctx: Ctx, on: boolean, touch = false) {
  const k = scaleOf(ctx);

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
  // Solid lenses: jade and glowing while they are on, a dim gold while off.
  if (on) {
    ctx.shadowColor = `rgba(${JADE},0.9)`;
    ctx.shadowBlur = 6 * k;
    ctx.fillStyle = `rgba(${JADE},0.7)`;
    ctx.fill(lenses);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgb(${JADE})`;
  } else {
    ctx.fillStyle = `rgba(${GOLD},0.3)`;
    ctx.fill(lenses);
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
