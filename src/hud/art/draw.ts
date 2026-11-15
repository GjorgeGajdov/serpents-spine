/**
 * Drawing helpers for the HUD's artwork: hairlines, gradients, lettering and the dial's arc on a 2D canvas.
 * Nothing here knows what the HUD looks like; the pieces in this folder are built from these.
 *
 * Every coordinate in this folder is a pixel of the design's screen (see constants/hud.ts). The caller sets the
 * canvas transform, so the painting code never thinks about the real screen's size.
 */
import { DIAL_CX, DIAL_CY, HUD_FONT } from "../../constants";
import type { Ctx, P, Stop } from "../types";

/** Device pixels per mockup pixel under the current transform (which may be mirrored). */
export const scaleOf = (ctx: Ctx) => {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b);
};

/** A hairline never gets thinner than about one device pixel, however small the screen. */
export const thin = (ctx: Ctx, w: number) => Math.max(w, 1.05 / scaleOf(ctx));

export const rad = (deg: number) => (deg * Math.PI) / 180;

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

/** Canvas angle (clockwise from +x) of a dial angle (clockwise from straight up), in radians. */
export const dialAngle = (deg: number) => rad(deg - 90);

export function dialPoint(deg: number, r: number): P {
  const a = dialAngle(deg);
  return [DIAL_CX + r * Math.cos(a), DIAL_CY + r * Math.sin(a)];
}
