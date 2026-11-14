/**
 * The top of the mask: a wing in each corner and the brow between them, which carries the balance dial.
 * The left half is drawn and the right half is its mirror.
 */
import { DIAL_CX, DIAL_CY, DIAL_HALF } from "../../constants";
import type { Ctx, HudTexts, P } from "../types";
import { paintDial } from "./dial";
import {
  axisGradient,
  dialAngle,
  dialPoint,
  glint,
  hair,
  mirrorPts,
  mirrored,
  spline,
  strokeSpline,
} from "./draw";
import { readoutLabel } from "./readouts";

// The wing: dark glass from the top corner, ending in a rounded tip that points at the brow.
const W_UPPER: P[] = [
  [190, 0],
  [228, 10],
  [300, 26],
  [350, 45],
  [400, 70],
  [435, 93],
  [446, 104],
];
const W_TIP: P[] = [
  [446, 104],
  [447, 109],
  [441, 114],
  [428, 116],
];
export const W_LOWER: P[] = [
  [428, 116],
  [350, 115.5],
  [300, 115],
  [250, 114],
  [220, 112],
  [190, 106],
  [150, 90],
  [110, 72],
  [60, 58],
  [0, 53],
];

// The brow: dark glass across the top centre whose lower edge is an arch concentric with the balance dial.
const ARCH_R = 675;
const B_SIDE: P[] = [
  [335, 0],
  [360, 6],
  [400, 20],
  [440, 41],
  [470, 60],
  [500, 79],
  [530, 99],
  [560, 116],
  [568, 121],
  [579, 124.8],
  [589, 125],
  dialPoint(-DIAL_HALF, ARCH_R),
];

function wingGlass(ctx: Ctx, edgeX: number) {
  ctx.beginPath();
  ctx.moveTo(edgeX, 0);
  spline(ctx, W_UPPER, "line");
  spline(ctx, W_TIP, "none");
  spline(ctx, W_LOWER, "none");
  ctx.lineTo(edgeX, 53);
  ctx.closePath();
  ctx.fillStyle = axisGradient(ctx, "y", [
    [0, "rgba(14,15,24,0.84)"],
    [70, "rgba(18,18,28,0.80)"],
    [116, "rgba(34,26,34,0.72)"],
  ]);
  ctx.fill();

  // Warm streaks of light caught in the corner.
  const streak = "rgba(255,150,70,";
  strokeSpline(
    ctx,
    [
      [95, 0],
      [128, 40],
      [160, 85],
      [185, 103],
    ],
    axisGradient(ctx, "y", [
      [0, `${streak}0.25)`],
      [40, `${streak}0.75)`],
      [104, `${streak}0.2)`],
    ]),
    1.4,
    ["rgba(255,130,60,0.8)", 5],
  );
  strokeSpline(
    ctx,
    [
      [52, 0],
      [100, 30],
      [135, 62],
      [170, 96],
    ],
    `${streak}0.26)`,
    1.1,
  );
  strokeSpline(
    ctx,
    [
      [edgeX, 14],
      [70, 30],
      [120, 52],
    ],
    `${streak}0.16)`,
    1,
  );

  // Edges: dim along the top, warm and brighter along the bottom.
  strokeSpline(
    ctx,
    [...W_UPPER.slice(1), ...W_TIP.slice(1)],
    axisGradient(ctx, "x", [
      [215, "rgba(255,190,130,0)"],
      [262, "rgba(240,176,124,0.7)"],
      [320, "rgba(206,150,110,0.6)"],
      [447, "rgba(200,150,115,0.7)"],
    ]),
    1.3,
  );
  strokeSpline(
    ctx,
    [...W_LOWER, [edgeX, 53]],
    axisGradient(ctx, "x", [
      [edgeX, "rgba(120,90,80,0.35)"],
      [100, "rgba(160,105,80,0.5)"],
      [190, "rgba(225,150,100,0.82)"],
      [230, "rgba(255,196,128,0.96)"],
      [350, "rgba(196,138,98,0.76)"],
      [428, "rgba(200,150,112,0.7)"],
    ]),
    1.5,
    ["rgba(255,150,80,0.55)", 3],
  );
  glint(ctx, 229, 112.6, 0.12, 44, 11, "255,160,90", 0.4);
  glint(ctx, 128, 40, 0.95, 40, 14, "255,140,70", 0.5);
}

function browPath(ctx: Ctx) {
  ctx.beginPath();
  spline(ctx, B_SIDE);
  ctx.arc(
    DIAL_CX,
    DIAL_CY,
    ARCH_R,
    dialAngle(-DIAL_HALF),
    dialAngle(DIAL_HALF),
  );
  spline(ctx, mirrorPts(B_SIDE).reverse(), "none");
  ctx.closePath();
}

/**
 * The top of the mask: both wings, the brow with the balance dial, and the read-outs' labels. `x0` is the
 * screen's left edge in mockup pixels, so the wings can run out to it on a screen wider than the mockup.
 */
export function paintTop(ctx: Ctx, tx: HudTexts, x0: number) {
  const edge = Math.min(0, x0) - 2;

  wingGlass(ctx, edge);
  mirrored(ctx, () => wingGlass(ctx, edge));

  // ---- The brow ----
  browPath(ctx);
  ctx.fillStyle = axisGradient(ctx, "y", [
    [0, "rgba(26,21,33,0.84)"],
    [126, "rgba(18,16,26,0.80)"],
  ]);
  ctx.fill();
  // The dial's own band, a little darker, melting away at its ends.
  ctx.save();
  browPath(ctx);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(
    DIAL_CX,
    DIAL_CY,
    (752 + ARCH_R) / 2,
    dialAngle(-22.4),
    dialAngle(22.4),
  );
  ctx.lineWidth = 752 - ARCH_R;
  ctx.lineCap = "butt";
  ctx.strokeStyle = axisGradient(ctx, "x", [
    [556, "rgba(6,6,12,0)"],
    [616, "rgba(6,6,12,0.4)"],
    [1056, "rgba(6,6,12,0.4)"],
    [1116, "rgba(6,6,12,0)"],
  ]);
  ctx.stroke();
  ctx.restore();

  // Its edges: bronze where a side leaves the top, silver round the corner; then the arch.
  const side = () =>
    strokeSpline(
      ctx,
      B_SIDE,
      axisGradient(ctx, "x", [
        [335, "rgba(190,150,122,0.4)"],
        [430, "rgba(205,180,165,0.62)"],
        [470, "rgba(228,228,238,0.92)"],
        [600, "rgba(214,208,216,0.82)"],
      ]),
      1.7,
      ["rgba(200,205,230,0.4)", 2],
    );
  side();
  mirrored(ctx, side);
  ctx.beginPath();
  ctx.arc(
    DIAL_CX,
    DIAL_CY,
    ARCH_R,
    dialAngle(-DIAL_HALF),
    dialAngle(DIAL_HALF),
  );
  hair(ctx, "rgba(210,204,212,0.78)", 1.6);
  // The arc above the dial, fading out at its ends.
  ctx.beginPath();
  ctx.arc(DIAL_CX, DIAL_CY, 752, dialAngle(-22.2), dialAngle(22.2));
  hair(
    ctx,
    axisGradient(ctx, "x", [
      [552, "rgba(205,200,210,0)"],
      [600, "rgba(214,208,216,0.8)"],
      [1072, "rgba(214,208,216,0.8)"],
      [1120, "rgba(205,200,210,0)"],
    ]),
    1.5,
  );

  paintDial(ctx, tx.balance);
  readoutLabel(ctx, "left", tx.speed);
  readoutLabel(ctx, "right", tx.distance);
}
