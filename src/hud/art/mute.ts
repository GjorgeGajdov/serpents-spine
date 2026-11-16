/**
 * The sound button in the bottom-right corner: a round dark button with a fine gold ring and a speaker, with jade
 * sound waves while the sound is on and a cinnabar cross while it is muted, and the M key cap beside it. The
 * speaker is drawn from SVG path data (on a 24 x 24 grid), so it stays crisp at any size.
 */
import { CINNABAR, DESIGN_H, DESIGN_W, GOLD, JADE } from "../../constants";
import type { Box, Ctx } from "../types";
import { hair, scaleOf, text } from "./draw";

/** The button's centre and radius, in design pixels. */
const CX = DESIGN_W - 62;
const CY = DESIGN_H - 62;
const R = 21;

/** The area the button's layer covers, and the area a click on it counts in (a little larger than the ring). */
export const MUTE_BOX: Box = [
  DESIGN_W - 200,
  DESIGN_H - 125,
  DESIGN_W,
  DESIGN_H,
];
export const MUTE_HIT: Box = [CX - R - 8, CY - R - 8, CX + R + 8, CY + R + 8];

// The icon, as SVG path data on a 24 x 24 grid centred on (12, 12).
const SPEAKER = "M4 9.5h3.6L12.5 5.5v13l-4.9-4H4z";
const WAVES = "M15.6 9a4.2 4.2 0 0 1 0 6M18.2 6.6a7.6 7.6 0 0 1 0 10.8";
const CROSS = "M15.8 9.6l4.8 4.8M20.6 9.6l-4.8 4.8";

/** A soft, round shade behind the button (and its key cap), like the one behind the key hints. */
function shade(ctx: Ctx, withKey: boolean) {
  ctx.save();
  ctx.translate(withKey ? CX - 18 : CX, CY);
  ctx.scale(withKey ? 95 : 58, withKey ? 60 : 52);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(6,6,12,0.36)");
  g.addColorStop(0.55, "rgba(6,6,12,0.2)");
  g.addColorStop(1, "rgba(6,6,12,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The button, showing the sound on or `muted`; on a touch screen (`touch`) without the M key beside it. */
export function paintMute(ctx: Ctx, muted: boolean, touch = false) {
  const k = scaleOf(ctx);
  shade(ctx, !touch);

  // The button: dark, a fine gold ring, and a fainter ring just inside it.
  ctx.beginPath();
  ctx.arc(CX, CY, R, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(10,10,18,0.55)";
  ctx.fill();
  hair(ctx, `rgba(${GOLD},0.85)`, 1.2);
  ctx.beginPath();
  ctx.arc(CX, CY, R - 3.5, 0, Math.PI * 2);
  hair(ctx, `rgba(${GOLD},0.25)`, 0.9);

  // The icon, scaled from its 24-unit grid to about 26 design pixels.
  ctx.save();
  ctx.translate(CX - 13.5, CY - 13);
  ctx.scale(26 / 24, 26 / 24);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 1.6;
  ctx.fillStyle = `rgba(${GOLD},0.95)`;
  ctx.fill(new Path2D(SPEAKER));
  const mark = muted ? CINNABAR : JADE;
  ctx.strokeStyle = `rgb(${mark})`;
  ctx.shadowColor = `rgba(${mark},0.8)`;
  ctx.shadowBlur = 5 * k;
  ctx.stroke(new Path2D(muted ? CROSS : WAVES));
  ctx.restore();

  // The M key cap, to the left of the button (a touch screen has no keys: the button is tapped).
  if (touch) return;
  const capX = CX - R - 26;
  ctx.beginPath();
  ctx.roundRect(capX - 10, CY - 9, 20, 18, 3.4);
  ctx.fillStyle = "rgba(10,10,18,0.45)";
  ctx.fill();
  hair(ctx, `rgba(${GOLD},0.82)`, 1.1);
  text(ctx, "M", capX, CY + 4.4, { size: 12, weight: 600, align: "center" });
}
