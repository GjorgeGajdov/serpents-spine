/**
 * Drawing helpers for the HUD's artwork: curves, hairlines, gradients, glints and lettering on a 2D canvas.
 * Nothing here knows what the HUD looks like; the pieces in this folder are built from these.
 *
 * Every coordinate in this folder is a pixel of the design's screen (see constants/hud.ts). The caller sets the
 * canvas transform, so the painting code never thinks about the real screen's size.
 */
import { DESIGN_W, DIAL_CX, DIAL_CY, HUD_FONT } from "../../constants";
import type { Ctx, Cubic, P, Stop } from "../types";

/** Device pixels per mockup pixel under the current transform (which may be mirrored). */
export const scaleOf = (ctx: Ctx) => {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b);
};

/** A hairline never gets thinner than about one device pixel, however small the screen. */
export const thin = (ctx: Ctx, w: number) => Math.max(w, 1.05 / scaleOf(ctx));

export const rad = (deg: number) => (deg * Math.PI) / 180;

/** Draws the left half's art again as the right half. Not for text. */
export function mirrored(ctx: Ctx, draw: () => void) {
  ctx.save();
  ctx.translate(DESIGN_W, 0);
  ctx.scale(-1, 1);
  draw();
  ctx.restore();
}

/** The same points on the other half of the screen. */
export const mirrorPts = (pts: readonly P[]): P[] =>
  pts.map(([x, y]) => [DESIGN_W - x, y] as const);

/** A smooth curve through points (Catmull-Rom, as Beziers), appended to the current path. */
export function spline(
  ctx: Ctx,
  pts: readonly P[],
  start: "move" | "line" | "none" = "move",
) {
  const n = pts.length;
  if (start === "move") ctx.moveTo(pts[0][0], pts[0][1]);
  else if (start === "line") ctx.lineTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    );
  }
}

export function cubic(ctx: Ctx, c: Cubic, start: "move" | "line" = "move") {
  if (start === "move") ctx.moveTo(c[0][0], c[0][1]);
  else ctx.lineTo(c[0][0], c[0][1]);
  ctx.bezierCurveTo(c[1][0], c[1][1], c[2][0], c[2][1], c[3][0], c[3][1]);
}

export function cubicBack(ctx: Ctx, c: Cubic) {
  ctx.lineTo(c[3][0], c[3][1]);
  ctx.bezierCurveTo(c[2][0], c[2][1], c[1][0], c[1][1], c[0][0], c[0][1]);
}

/** Points along a cubic, for the things that ride it (lettering, lights). */
export function sample(c: Cubic, n = 96): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const d = 3 * u * t * t;
    const e = t * t * t;
    out.push([
      a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0],
      a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1],
    ]);
  }
  return out;
}

/** Where a path is after `s` pixels along it: the point and the direction it is heading (radians). */
export function along(pts: readonly P[], s: number): [number, number, number] {
  let left = s;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    const len = Math.hypot(dx, dy);
    if (left <= len || i === pts.length - 1) {
      const f = left / len;
      return [
        pts[i - 1][0] + dx * f,
        pts[i - 1][1] + dy * f,
        Math.atan2(dy, dx),
      ];
    }
    left -= len;
  }
  return [pts[0][0], pts[0][1], 0];
}

/** A gradient along x (or y) with its stops given at mockup coordinates. */
export function axisGradient(
  ctx: Ctx,
  axis: "x" | "y",
  stops: readonly Stop[],
) {
  const a = stops[0][0];
  const b = stops[stops.length - 1][0];
  const g =
    axis === "x"
      ? ctx.createLinearGradient(a, 0, b, 0)
      : ctx.createLinearGradient(0, a, 0, b);
  for (const [at, color] of stops) g.addColorStop((at - a) / (b - a), color);
  return g;
}

/** Strokes the current path as a hairline, optionally with a soft glow of its own colour. */
export function hair(
  ctx: Ctx,
  style: string | CanvasGradient,
  width: number,
  glow?: readonly [string, number],
) {
  ctx.lineWidth = thin(ctx, width);
  ctx.strokeStyle = style;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (glow) {
    ctx.shadowColor = glow[0];
    ctx.shadowBlur = glow[1] * scaleOf(ctx);
  }
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
}

export function strokeSpline(
  ctx: Ctx,
  pts: readonly P[],
  style: string | CanvasGradient,
  width: number,
  glow?: readonly [string, number],
) {
  ctx.beginPath();
  spline(ctx, pts);
  hair(ctx, style, width, glow);
}

export function strokeCubic(
  ctx: Ctx,
  c: Cubic,
  style: string | CanvasGradient,
  width: number,
  glow?: readonly [string, number],
) {
  ctx.beginPath();
  cubic(ctx, c);
  hair(ctx, style, width, glow);
}

/** A glint: a soft round halo with a thin bright streak through it, added on top of what is there. */
export function glint(
  ctx: Ctx,
  x: number,
  y: number,
  angle: number,
  length: number,
  halo: number,
  color: string,
  strength: number,
) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(x, y);
  ctx.rotate(angle);
  let g = ctx.createRadialGradient(0, 0, 0, 0, 0, halo);
  g.addColorStop(0, `rgba(${color},${0.6 * strength})`);
  g.addColorStop(0.35, `rgba(${color},${0.2 * strength})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, halo, 0, Math.PI * 2);
  ctx.fill();
  // The streak: a circle squashed along the edge it sits on.
  ctx.scale(length / 2, 1.6);
  g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(255,246,232,${strength})`);
  g.addColorStop(0.3, `rgba(${color},${0.7 * strength})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface TextOptions {
  size: number;
  weight?: number;
  align?: "left" | "center" | "right";
  /** Extra space between letters, in mockup pixels. */
  spacing?: number;
  color?: string;
  /** A soft light of this colour behind the letters (an rgb triple), instead of the plain dark shadow. */
  glow?: string;
}

export function setFont(ctx: Ctx, o: TextOptions) {
  ctx.font = `${o.weight ?? 500} ${o.size}px ${HUD_FONT}`;
  // letterSpacing is recent; where it is missing the text is simply a little tighter.
  if ("letterSpacing" in ctx)
    (ctx as Ctx & { letterSpacing: string }).letterSpacing =
      `${o.spacing ?? 0}px`;
}

/** Draws text and returns its width. The trailing letter-space is left out of the alignment. */
export function text(
  ctx: Ctx,
  str: string,
  x: number,
  y: number,
  o: TextOptions,
) {
  ctx.save();
  setFont(ctx, o);
  const sp = o.spacing ?? 0;
  const width = ctx.measureText(str).width - sp;
  const k = scaleOf(ctx);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  if (o.glow) {
    ctx.shadowColor = `rgba(${o.glow},0.75)`;
    ctx.shadowBlur = 7 * k;
  } else {
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 3 * k;
    ctx.shadowOffsetY = 1 * k;
  }
  ctx.fillStyle = o.color ?? "#ffffff";
  const left =
    o.align === "right" ? x - width : o.align === "center" ? x - width / 2 : x;
  ctx.fillText(str, left, y);
  ctx.restore();
  return width;
}

/** Lettering that follows a path: each glyph sits on the path, `offset` pixels to its right-hand side. */
export function textAlong(
  ctx: Ctx,
  str: string,
  path: readonly P[],
  s: number,
  offset: number,
  o: TextOptions,
) {
  ctx.save();
  setFont(ctx, { ...o, spacing: 0 });
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const k = scaleOf(ctx);
  ctx.shadowColor = "rgba(0,0,0,0.7)";
  ctx.shadowBlur = 2.5 * k;
  ctx.fillStyle = o.color ?? "#ffffff";
  let at = s;
  for (const ch of str) {
    const w = ctx.measureText(ch).width;
    const [x, y, a] = along(path, at + w / 2);
    ctx.save();
    ctx.translate(x - Math.sin(a) * offset, y + Math.cos(a) * offset);
    ctx.rotate(a);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    at += w + (o.spacing ?? 0);
  }
  ctx.restore();
}

/** Canvas angle (clockwise from +x) of a dial angle (clockwise from straight up), in radians. */
export const dialAngle = (deg: number) => rad(deg - 90);

export function dialPoint(deg: number, r: number): P {
  const a = dialAngle(deg);
  return [DIAL_CX + r * Math.cos(a), DIAL_CY + r * Math.sin(a)];
}
