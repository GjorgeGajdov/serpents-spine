/**
 * The key hints, lettered along the left lip like the markings on an instrument's rim, and the lit state of each
 * key cap.
 */
import { GOLD, JADE } from "../../constants";
import type { Ctx, HudTexts, KeyCap } from "../types";
import { LIP_PTS, cornerGlass } from "./corners";
import { along, hair, scaleOf, text, textAlong } from "./draw";

const ROW = [20, 42, 64] as const;
const CAP_H = 17;

/** The key caps. Their places are fixed (not measured from the text), so the lit overlays always line up. */
export const KEYS = {
  w: { label: "W", s: 64, row: 0, w: 21 },
  s: { label: "S", s: 196, row: 0, w: 21 },
  a: { label: "A", s: 42, row: 1, w: 21 },
  d: { label: "D", s: 67, row: 1, w: 21 },
  " ": { label: "SPACE", s: 178, row: 1, w: 52 },
  shift: { label: "SHIFT", s: 58, row: 2, w: 48 },
} as const satisfies Record<string, KeyCap>;
export type KeyName = keyof typeof KEYS;

/** A cap's centre and tilt on the screen. */
function capPlace(cap: KeyCap): [number, number, number] {
  const [x, y, a] = along(LIP_PTS, cap.s + cap.w / 2);
  const off = ROW[cap.row];
  return [x - Math.sin(a) * off, y + Math.cos(a) * off, a];
}

/** The square of screen a cap's lit overlay needs, in mockup pixels. */
export function keyBox(
  name: KeyName,
): readonly [number, number, number, number] {
  const cap = KEYS[name];
  const [x, y] = capPlace(cap);
  const r = cap.w / 2 + 12;
  return [x - r, y - r, x + r, y + r];
}

function keyCap(ctx: Ctx, cap: KeyCap, lit: boolean) {
  const [x, y, a] = capPlace(cap);
  const k = scaleOf(ctx);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.roundRect(-cap.w / 2, -CAP_H / 2, cap.w, CAP_H, 3.4);
  if (lit) {
    ctx.shadowColor = `rgba(${JADE},0.95)`;
    ctx.shadowBlur = 8 * k;
    ctx.fillStyle = `rgba(${JADE},0.4)`;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    hair(ctx, "rgba(220,255,240,1)", 1.4);
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.09)";
    ctx.fill();
    hair(ctx, `rgba(${GOLD},0.82)`, 1.1);
  }
  text(ctx, cap.label, 0, 4.4, {
    size: 12,
    weight: 600,
    align: "center",
    spacing: cap.label.length > 1 ? 0.6 : 0,
  });
  ctx.restore();
}

/** The left corner: its glass, then the key caps and their labels. */
export function paintBottomLeft(ctx: Ctx, tx: HudTexts) {
  cornerGlass(ctx, false);
  for (const name of Object.keys(KEYS) as KeyName[])
    keyCap(ctx, KEYS[name], false);
  const label = (str: string, after: KeyCap) =>
    textAlong(
      ctx,
      str.toUpperCase(),
      LIP_PTS,
      after.s + after.w + 8,
      ROW[after.row] + 4.3,
      {
        size: 11.5,
        weight: 500,
        spacing: 1.3,
        color: "rgba(255,255,255,0.92)",
      },
    );
  label(tx.accelerate, KEYS.w);
  label(tx.slow, KEYS.s);
  label(tx.balanceKeys, KEYS.d);
  label(tx.jump, KEYS[" "]);
  label(tx.grab, KEYS.shift);
}

/** A key cap's lit state, laid over the cap while its key is held. */
export function paintKeyDown(ctx: Ctx, name: KeyName) {
  keyCap(ctx, KEYS[name], true);
}
