/**
 * Small drawn icons for the touch screen's moves, in place of key caps: a held fingertip, a swipe up or down, a
 * device tilting, two fingers, a tap. Each is about 30 design pixels wide, centred on (x, y), in the HUD's gold with
 * jade for the motion, so it says what to do rather than reading as an empty box.
 */
import { GOLD, JADE } from "../../constants";
import type { Ctx } from "../types";
import { hair } from "./draw";

/** A fingertip: a filled gold dot. */
function tip(ctx: Ctx, x: number, y: number, r = 3.6) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${GOLD},0.95)`;
  ctx.fill();
}

/** A ring round a point: the touch pressing in. */
function ring(ctx: Ctx, x: number, y: number, r: number, alpha = 0.8) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  hair(ctx, `rgba(${JADE},${alpha})`, 1.1);
}

/** An arrow from (x, y0) to (x, y1). */
function arrow(ctx: Ctx, x: number, y0: number, y1: number) {
  const dir = Math.sign(y1 - y0);
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.moveTo(x - 3.6, y1 - dir * 3.6);
  ctx.lineTo(x, y1);
  ctx.lineTo(x + 3.6, y1 - dir * 3.6);
  hair(ctx, `rgb(${JADE})`, 1.4, [`rgba(${JADE},0.6)`, 4]);
}

/** Hold: a fingertip pressed down, two rings round it. */
export function holdIcon(ctx: Ctx, x: number, y: number) {
  tip(ctx, x, y);
  ring(ctx, x, y, 6.5);
  ring(ctx, x, y, 9.5, 0.4);
}

/** Swipe up (dir -1) or down (1): a fingertip and an arrow the way it goes. */
export function swipeIcon(ctx: Ctx, x: number, y: number, dir: 1 | -1) {
  tip(ctx, x - 7, y + dir * -2);
  arrow(ctx, x + 5, y - dir * 7, y + dir * 7);
}

/** A phone on its side, `w` wide, centred on the origin: its body, its screen, and the camera dot at one end. */
function phone(ctx: Ctx, w: number, alpha: number) {
  const h = w * 0.52;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.22);
  hair(ctx, `rgba(${GOLD},${0.95 * alpha})`, 1.3);
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 3.2, -h / 2 + 1.8, w - 6.4, h - 3.6, 1.2);
  ctx.fillStyle = `rgba(${GOLD},${0.16 * alpha})`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w / 2 - 1.6, 0, 0.7, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${GOLD},${0.9 * alpha})`;
  ctx.fill();
}

/**
 * Tilt: a phone on its side tipping like a steering wheel. A faint ghost of it tipped one way, the phone itself
 * tipped the other, and a curved arrow over it with a head at each end: tip it either way.
 */
export function tiltIcon(ctx: Ctx, x: number, y: number) {
  const tip = 0.22;
  for (const [angle, alpha] of [
    [tip, 0.25],
    [-tip, 1],
  ] as const) {
    ctx.save();
    ctx.translate(x, y + 5);
    ctx.rotate(angle);
    phone(ctx, 24, alpha);
    ctx.restore();
  }
  // The arc, clear above it, and an arrowhead at each end along the arc.
  const r = 20;
  const cy = y + 11;
  const from = Math.PI * 1.27;
  const to = Math.PI * 1.73;
  ctx.beginPath();
  ctx.arc(x, cy, r, from, to);
  hair(ctx, `rgb(${JADE})`, 1.3, [`rgba(${JADE},0.6)`, 4]);
  for (const [a, dir] of [
    [from, -1],
    [to, 1],
  ] as const) {
    const px = x + r * Math.cos(a);
    const py = cy + r * Math.sin(a);
    // Along the arc, the way it runs out at this end.
    const tx = -Math.sin(a) * dir;
    const ty = Math.cos(a) * dir;
    const nx = -ty;
    const ny = tx;
    ctx.beginPath();
    ctx.moveTo(px - tx * 3.4 + nx * 2.6, py - ty * 3.4 + ny * 2.6);
    ctx.lineTo(px, py);
    ctx.lineTo(px - tx * 3.4 - nx * 2.6, py - ty * 3.4 - ny * 2.6);
    hair(ctx, `rgb(${JADE})`, 1.3, [`rgba(${JADE},0.6)`, 4]);
  }
}

/** Two fingers: two fingertips side by side, each pressing. */
export function twoFingersIcon(ctx: Ctx, x: number, y: number) {
  for (const dx of [-5, 5]) {
    tip(ctx, x + dx, y, 3.2);
    ring(ctx, x + dx, y, 5.6, 0.7);
  }
}

/** A tap: one fingertip, a ring round it. */
export function tapIcon(ctx: Ctx, x: number, y: number) {
  tip(ctx, x, y);
  ring(ctx, x, y, 7);
}

/**
 * Hold an edge: a phone on its side with a fingertip pressing at each end. Where the device does not report its tilt,
 * a finger held at the left or the right edge of the screen balances that way instead.
 */
export function edgesIcon(ctx: Ctx, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  phone(ctx, 19, 1);
  ctx.restore();
  for (const dx of [-17, 17]) {
    tip(ctx, x + dx, y, 3);
    ring(ctx, x + dx, y, 5.8, 0.8);
  }
}
