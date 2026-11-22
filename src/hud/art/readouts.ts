/**
 * The two read-outs at the top corners: speed on the left, distance on the right. Each has a fixed part (its mark, its
 * label, a rule) and a value with a bar that is repainted when the number changes: one layer each, so a touch screen can
 * set each at its own corner of the screen, larger.
 */
import { DESIGN_W, GOLD, JADE } from "../../constants";
import type { Ctx } from "../types";
import { hair, text } from "./draw";
import { chevronBar, cloudIcon, serpentIcon } from "./marks";

/** The fixed part of a read-out: its mark, the label and the rule under it. */
export function readoutLabel(
  ctx: Ctx,
  side: "left" | "right",
  label: string,
  compact = false,
) {
  const dir = side === "left" ? 1 : -1;
  const x = side === "left" ? 188 : DESIGN_W - 188;
  // The marks are drawn on a 12 x 10 grid and shown at 1.4 times that.
  ctx.save();
  ctx.translate(side === "left" ? x : x - 16.8, 30.2);
  ctx.scale(1.4, 1.4);
  if (side === "left") cloudIcon(ctx, 0, 0);
  else serpentIcon(ctx, 0, 0);
  ctx.restore();
  text(ctx, label.toUpperCase(), x + dir * 24, 42.6, {
    size: 12.5,
    weight: 600,
    align: side,
    spacing: 3.4,
    color: `rgb(${GOLD})`,
  });
  if (compact) return;
  // The rule: a fine gold line that fades out toward the centre, with a bead where it starts.
  ctx.beginPath();
  ctx.moveTo(x, 50.5);
  ctx.lineTo(x + dir * 132, 50.5);
  const a = x;
  const b = x + dir * 132;
  const g = ctx.createLinearGradient(a, 0, b, 0);
  g.addColorStop(0, `rgba(${GOLD},0.7)`);
  g.addColorStop(1, `rgba(${GOLD},0)`);
  hair(ctx, g, 1);
  ctx.beginPath();
  ctx.arc(x + dir * 1.5, 50.5, 1.6, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${GOLD},0.9)`;
  ctx.fill();
}

/** Where each read-out sits, with its label, in mockup pixels: x0, y0, x1, y1. */
export const SPEED_BOX = [176, 24, 440, 112] as const;
export const DISTANCE_BOX = [DESIGN_W - 440, 24, DESIGN_W - 176, 112] as const;

/** How far inside a read-out's area its drawing starts, from its outer side and from its top. */
export const READOUT_INSET_SIDE = 12;
export const READOUT_INSET_TOP = 6;

/**
 * The same read-outs as a touch screen shows them: only the icon, the label and the number, with no rule and no bar, so
 * they are narrow and the balance dial between them can take the room (the balance is what matters on a phone).
 */
export const SPEED_BOX_COMPACT = [176, 24, 336, 112] as const;
export const DISTANCE_BOX_COMPACT = [
  DESIGN_W - 336,
  24,
  DESIGN_W - 176,
  112,
] as const;

/** The digits' height, in design pixels. */
export const TOP_DIGIT = 40;
const VALUE = { size: TOP_DIGIT, weight: 500 } as const;
const UNIT = { size: 17, weight: 600, color: `rgb(${JADE})` } as const;

/** Speed, on the left: metres a second, and how near it is to flat out. */
export function paintSpeed(
  ctx: Ctx,
  speed: number,
  fraction: number,
  compact = false,
) {
  const w = text(ctx, `${speed}`, 188, 91, { ...VALUE, glow: JADE });
  const u = text(ctx, "m/s", 188 + w + 5, 91, UNIT);
  if (compact) return;
  chevronBar(ctx, Math.max(276, 188 + w + u + 22), 414, 78, fraction, 1, JADE);
}

/** Distance, on the right: how far along the serpent, tail to head. Its bar grows toward the centre too. */
export function paintDistance(ctx: Ctx, percent: number, compact = false) {
  const x = DESIGN_W - 188;
  const u = text(ctx, "%", x, 91, { ...UNIT, size: 19, align: "right" });
  const w = text(ctx, `${percent}`, x - u - 4, 91, {
    ...VALUE,
    align: "right",
    glow: JADE,
  });
  if (compact) return;
  chevronBar(
    ctx,
    DESIGN_W - 414,
    Math.min(DESIGN_W - 276, x - u - w - 24),
    78,
    percent / 100,
    -1,
    JADE,
  );
}
