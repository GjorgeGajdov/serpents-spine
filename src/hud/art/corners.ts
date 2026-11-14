/**
 * The bottom of the mask: in each corner, an amber ribbon of glass and a dark lip below it, bounded by four clean
 * curves. The left corner is drawn and the right corner is its mirror.
 */
import type { Ctx, Cubic } from "../types";
import {
  along,
  axisGradient,
  cubic,
  cubicBack,
  glint,
  mirrored,
  sample,
  strokeCubic,
} from "./draw";

// Four clean curves sweep round the corner, from the side of the screen down to its bottom.
const GOLD_EDGE: Cubic = [
  [0, 672],
  [170, 801],
  [342, 895],
  [672, 938],
];
const GOLD_UNDER: Cubic = [
  [0, 710],
  [150, 819.5],
  [360, 905],
  [660, 940],
];
const THREAD: Cubic = [
  [0, 727],
  [80, 790],
  [190, 838],
  [300, 870],
];
const LIP: Cubic = [
  [0, 772],
  [150, 869.5],
  [380, 935],
  [680, 945],
];

export const LIP_PTS = sample(LIP);
export const GOLD_PTS = sample(GOLD_EDGE);

/** The corner's glass and its edges. `flare` adds the white-hot light on the lip (the right corner has it). */
export function cornerGlass(ctx: Ctx, flare: boolean) {
  // The lip: dark glass below the lowest, brightest edge.
  ctx.beginPath();
  cubic(ctx, LIP);
  ctx.lineTo(680, 948);
  ctx.lineTo(-2, 948);
  ctx.lineTo(-2, 772);
  ctx.closePath();
  ctx.fillStyle = axisGradient(ctx, "x", [
    [0, "rgba(13,8,8,0.78)"],
    [470, "rgba(13,8,8,0.72)"],
    [680, "rgba(13,8,8,0.4)"],
  ]);
  ctx.fill();

  // A shade between the amber ribbon and the lip.
  ctx.beginPath();
  cubic(ctx, GOLD_UNDER);
  cubicBack(ctx, LIP);
  ctx.closePath();
  ctx.fillStyle = axisGradient(ctx, "x", [
    [0, "rgba(40,16,12,0.34)"],
    [272, "rgba(40,16,12,0.26)"],
    [672, "rgba(40,16,12,0)"],
  ]);
  ctx.fill();

  // The amber ribbon of glass.
  ctx.beginPath();
  cubic(ctx, GOLD_EDGE);
  cubicBack(ctx, GOLD_UNDER);
  ctx.closePath();
  ctx.fillStyle = axisGradient(ctx, "x", [
    [0, "rgba(238,170,74,0.44)"],
    [172, "rgba(232,162,72,0.32)"],
    [322, "rgba(214,150,74,0.15)"],
    [662, "rgba(214,150,74,0)"],
  ]);
  ctx.fill();

  // Edges, top to bottom: gold, dim gold, a thin orange thread, then the lip's thick silver edge.
  strokeCubic(
    ctx,
    GOLD_EDGE,
    axisGradient(ctx, "x", [
      [0, "rgba(255,190,100,0.9)"],
      [111, "rgba(255,242,208,1)"],
      [192, "rgba(255,186,96,0.86)"],
      [322, "rgba(222,162,92,0.5)"],
      [522, "rgba(200,150,95,0.22)"],
      [672, "rgba(200,150,95,0)"],
    ]),
    2.2,
    ["rgba(255,170,70,0.7)", 6],
  );
  strokeCubic(
    ctx,
    GOLD_UNDER,
    axisGradient(ctx, "x", [
      [0, "rgba(235,160,85,0.66)"],
      [272, "rgba(235,160,85,0.4)"],
      [660, "rgba(235,160,85,0)"],
    ]),
    1.3,
  );
  strokeCubic(
    ctx,
    THREAD,
    axisGradient(ctx, "x", [
      [0, "rgba(255,140,75,0.82)"],
      [212, "rgba(255,140,75,0.7)"],
      [300, "rgba(255,140,75,0)"],
    ]),
    1.3,
  );
  strokeCubic(
    ctx,
    LIP,
    axisGradient(
      ctx,
      "x",
      flare
        ? [
            [0, "rgba(196,202,224,0.95)"],
            [112, "rgba(214,214,230,0.95)"],
            [172, "rgba(255,236,214,1)"],
            [190, "rgba(255,255,255,1)"],
            [232, "rgba(255,172,122,0.96)"],
            [322, "rgba(234,160,140,0.82)"],
            [400, "rgba(216,170,170,0.62)"],
            [572, "rgba(200,170,175,0.3)"],
            [680, "rgba(200,170,175,0)"],
          ]
        : [
            [0, "rgba(196,202,224,0.95)"],
            [150, "rgba(214,214,230,0.9)"],
            [322, "rgba(226,190,180,0.72)"],
            [572, "rgba(200,170,175,0.3)"],
            [680, "rgba(200,170,175,0)"],
          ],
    ),
    3,
    ["rgba(255,190,150,0.6)", 5],
  );

  const [gx, gy, ga] = along(GOLD_PTS, 148);
  glint(ctx, gx, gy, ga, 70, 24, "255,190,90", 0.5);
  if (flare) {
    const [fx, fy, fa] = along(LIP_PTS, 232);
    glint(ctx, fx, fy, fa, 160, 66, "255,120,50", 0.85);
  }
}

export function paintBottomRight(ctx: Ctx) {
  mirrored(ctx, () => cornerGlass(ctx, true));
}
