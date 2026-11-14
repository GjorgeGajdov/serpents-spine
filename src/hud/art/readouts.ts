/**
 * The two read-outs in the wings: speed on the left, distance on the right. Each has a fixed part (its mark, its
 * label, a rule) painted with the wing, and a value with a bar that is repainted when the number changes.
 */
import { DESIGN_W, GOLD, JADE } from "../../constants";
import type { Ctx, P } from "../types";
import { hair, rad, text } from "./draw";
import { chevronBar, cloudIcon, serpentIcon } from "./marks";

/** The read-outs in the wings lean a little, as if the glass curved round the face. */
const LEAN = 3;
const LEFT_PIVOT: P = [188, 60];
const RIGHT_PIVOT: P = [DESIGN_W - 188, 60];

function leaning(ctx: Ctx, side: "left" | "right", draw: () => void) {
  const [px, py] = side === "left" ? LEFT_PIVOT : RIGHT_PIVOT;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(rad(side === "left" ? LEAN : -LEAN));
  ctx.translate(-px, -py);
  draw();
  ctx.restore();
}

/** The fixed part of a wing's read-out: its mark, the label and the rule under it. */
export function readoutLabel(ctx: Ctx, side: "left" | "right", label: string) {
  const dir = side === "left" ? 1 : -1;
  const x = side === "left" ? 188 : DESIGN_W - 188;
  leaning(ctx, side, () => {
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
  });
}

/** Where each changing piece sits, in mockup pixels: x0, y0, x1, y1. */
export const SPEED_BOX = [180, 50, 440, 112] as const;
export const DISTANCE_BOX = [DESIGN_W - 440, 50, DESIGN_W - 180, 112] as const;

const VALUE = { size: 40, weight: 500 } as const;
const UNIT = { size: 17, weight: 600, color: `rgb(${JADE})` } as const;

/** Speed, on the left: metres a second, and how near it is to flat out. */
export function paintSpeed(ctx: Ctx, speed: number, fraction: number) {
  leaning(ctx, "left", () => {
    const w = text(ctx, `${speed}`, 188, 91, { ...VALUE, glow: JADE });
    const u = text(ctx, "m/s", 188 + w + 5, 91, UNIT);
    chevronBar(
      ctx,
      Math.max(276, 188 + w + u + 22),
      414,
      78,
      fraction,
      1,
      JADE,
    );
  });
}

/** Distance, on the right: how far along the serpent, tail to head. Its bar grows toward the centre too. */
export function paintDistance(ctx: Ctx, percent: number) {
  const x = DESIGN_W - 188;
  leaning(ctx, "right", () => {
    const u = text(ctx, "%", x, 91, { ...UNIT, size: 19, align: "right" });
    const w = text(ctx, `${percent}`, x - u - 4, 91, {
      ...VALUE,
      align: "right",
      glow: JADE,
    });
    chevronBar(
      ctx,
      DESIGN_W - 414,
      Math.min(DESIGN_W - 276, x - u - w - 24),
      78,
      percent / 100,
      -1,
      JADE,
    );
  });
}
