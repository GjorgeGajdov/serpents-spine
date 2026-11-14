/**
 * The balance dial on the brow: a key-fret border, a ruler, a cell a degree coloured by how safe it is, a red
 * diamond at each limit, and the needle (painted on its own, so it can turn).
 */
import {
  DIAL_CX,
  DIAL_CY,
  DIAL_HALF,
  DIAL_R,
  GOLD,
  JADE,
} from "../../constants";
import type { Ctx } from "../types";
import {
  axisGradient,
  dialAngle,
  dialPoint,
  hair,
  rad,
  scaleOf,
  text,
} from "./draw";
import { diamond } from "./marks";

/** Where the needle is painted, in the design's pixels (x0, y0, x1, y1): pointing straight up at the top of the dial. */
export const NEEDLE_BOX = [820, 16, 852, 82] as const;

/** One unit of the key-fret border (the square spiral), on a 8 x 6 cell with its foot on the baseline. */
function fret(ctx: Ctx) {
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -6);
  ctx.lineTo(6, -6);
  ctx.lineTo(6, -1.7);
  ctx.lineTo(2.3, -1.7);
  ctx.lineTo(2.3, -3.9);
  ctx.lineTo(4, -3.9);
  ctx.moveTo(0, 0);
  ctx.lineTo(8, 0);
}

/** The dial's colour at `d` degrees from the centre: jade where balance is good, cinnabar at the limits. */
const ZONES: readonly (readonly [number, number, number, number])[] = [
  [0, 126, 230, 189],
  [0.18, 126, 230, 189],
  [0.42, 232, 228, 120],
  [0.62, 255, 180, 60],
  [0.82, 255, 112, 56],
  [1, 255, 66, 50],
];

function zone(d: number): string {
  const t = Math.min(1, Math.abs(d) / 20);
  let i = 1;
  while (i < ZONES.length - 1 && ZONES[i][0] < t) i++;
  const a = ZONES[i - 1];
  const b = ZONES[i];
  const f = (t - a[0]) / (b[0] - a[0]);
  const c = (j: 1 | 2 | 3) => Math.round(a[j] + (b[j] - a[j]) * f);
  return `rgb(${c(1)},${c(2)},${c(3)})`;
}

export function paintDial(ctx: Ctx, label: string) {
  const k = scaleOf(ctx);

  // The key-fret border, either side of the label.
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const d = side * (5.4 + i * 0.64);
      const [x, y] = dialPoint(d, 733);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rad(d));
      // Mirror the spiral on the left, so both borders curl away from the label.
      ctx.scale(side, 1);
      ctx.translate(-4, 0);
      fret(ctx);
      ctx.restore();
    }
  }
  hair(
    ctx,
    axisGradient(ctx, "x", [
      [DIAL_CX - 216, `rgba(${GOLD},0)`],
      [DIAL_CX - 150, `rgba(${GOLD},0.38)`],
      [DIAL_CX + 150, `rgba(${GOLD},0.38)`],
      [DIAL_CX + 216, `rgba(${GOLD},0)`],
    ]),
    0.9,
  );

  // The ruler above the cells: a tick a degree, longer every five, longest at the centre.
  ctx.beginPath();
  ctx.arc(DIAL_CX, DIAL_CY, 708.5, dialAngle(-DIAL_HALF), dialAngle(DIAL_HALF));
  hair(ctx, `rgba(${GOLD},0.32)`, 1);
  for (const major of [false, true]) {
    ctx.beginPath();
    for (let d = -20; d <= 20; d++) {
      if ((d % 5 === 0) !== major) continue;
      const [x0, y0] = dialPoint(d, 708.5);
      const [x1, y1] = dialPoint(d, d === 0 ? 721 : major ? 716.5 : 712.5);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    }
    hair(ctx, `rgba(${GOLD},${major ? 0.8 : 0.42})`, major ? 1.3 : 1);
  }

  // The cells: one a degree, glowing in their zone's colour.
  ctx.lineCap = "butt";
  for (let pass = 0; pass < 2; pass++) {
    for (let d = -20; d <= 20; d++) {
      const color = zone(d);
      ctx.beginPath();
      ctx.arc(
        DIAL_CX,
        DIAL_CY,
        DIAL_R,
        dialAngle(d - 0.39),
        dialAngle(d + 0.39),
      );
      ctx.strokeStyle = color;
      if (pass === 0) {
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 8;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10 * k;
      } else {
        ctx.globalAlpha = 1;
        ctx.lineWidth = 11;
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  // A line of gloss along their upper side.
  ctx.beginPath();
  ctx.arc(
    DIAL_CX,
    DIAL_CY,
    DIAL_R + 3.2,
    dialAngle(-DIAL_HALF),
    dialAngle(DIAL_HALF),
  );
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.stroke();
  // A fine line under them.
  ctx.beginPath();
  ctx.arc(DIAL_CX, DIAL_CY, 689.5, dialAngle(-DIAL_HALF), dialAngle(DIAL_HALF));
  hair(ctx, `rgba(${GOLD},0.26)`, 1);

  // A red diamond at each limit.
  for (const side of [-1, 1]) {
    const [x, y] = dialPoint(side * (DIAL_HALF + 1.1), DIAL_R);
    diamond(ctx, x, y, 4.6);
  }

  // The label, between two small diamonds.
  const w = text(ctx, label.toUpperCase(), DIAL_CX, 24, {
    size: 12.5,
    weight: 600,
    align: "center",
    spacing: 4,
    color: `rgb(${GOLD})`,
  });
  ctx.beginPath();
  for (const side of [-1, 1]) {
    const x = DIAL_CX + side * (w / 2 + 11);
    ctx.moveTo(x, 16.6);
    ctx.lineTo(x + 3, 19.6);
    ctx.lineTo(x, 22.6);
    ctx.lineTo(x - 3, 19.6);
    ctx.closePath();
  }
  ctx.fillStyle = `rgba(${JADE},0.9)`;
  ctx.fill();
}

/** The needle, drawn pointing straight up at the top of the dial; Needle turns it about the dial's centre. */
export function paintNeedle(ctx: Ctx) {
  const k = scaleOf(ctx);
  const y = (r: number) => DIAL_CY - r;
  // A slim spearhead: its point above the ruler, its tail below the cells.
  ctx.beginPath();
  ctx.moveTo(DIAL_CX, y(733));
  ctx.lineTo(DIAL_CX + 6.8, y(713));
  ctx.lineTo(DIAL_CX + 2.6, y(705));
  ctx.lineTo(DIAL_CX, y(683));
  ctx.lineTo(DIAL_CX - 2.6, y(705));
  ctx.lineTo(DIAL_CX - 6.8, y(713));
  ctx.closePath();
  ctx.shadowColor = "rgba(0,0,0,0.75)";
  ctx.shadowBlur = 5 * k;
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.shadowColor = `rgba(${JADE},0.9)`;
  ctx.shadowBlur = 7 * k;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  hair(ctx, `rgba(${GOLD},0.9)`, 0.9);
}
