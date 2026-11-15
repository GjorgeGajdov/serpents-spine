/** A point: x, y. */
export type P = readonly [number, number];

/** The 2D canvas the HUD's artwork is painted on. */
export type Ctx = CanvasRenderingContext2D;

/** A gradient stop: where it is, and its colour. */
export type Stop = readonly [number, string];

/** A cubic Bezier curve: its start, its two control points and its end. */
export type Cubic = readonly [P, P, P, P];

/** The words on the HUD, already translated. */
export interface HudTexts {
  speed: string;
  distance: string;
  balance: string;
  accelerate: string;
  balanceKeys: string;
  slow: string;
  jump: string;
  grab: string;
}

/** A key cap in the key hints. */
export interface KeyCap {
  label: string;
  /** Where it starts along the lip, how far below the lip's edge its row runs, and its width. */
  s: number;
  row: number;
  w: number;
}

/** Which part of the screen a piece is fixed to: the top (centred), the bottom-left or the bottom-right corner. */
export type Anchor = "top" | "bl" | "br";

/** An area of the design, in its own pixels: x0, y0, x1, y1. */
export type Box = readonly [number, number, number, number];

/** How the design is fitted to the real screen. */
export interface View {
  /** The screen's size in CSS pixels, and its device pixels per CSS pixel. */
  w: number;
  h: number;
  dpr: number;
  /** Device pixels per pixel of the design. */
  k: number;
  /** The screen's size in the design's pixels (at least the design's own size). */
  wd: number;
  hd: number;
  /** How strongly the mask is bent (HUD_CURVE: things at the screen's edges are this much larger). */
  curve: number;
  /** The bend's normalising factor, 1 + curve / 3 (see layout.ts). */
  norm: number;
}

/** Paints a layer. The canvas is already set up in the design's pixels; `x0` is the screen's left edge in them. */
export type Painter = (ctx: Ctx, x0: number) => void;

/** A light that rides one of the glass's edges. */
export interface GlintSpec {
  /** Which part of the screen its edge belongs to, and the edge itself (points in the design's pixels). */
  anchor: Anchor;
  edge: readonly P[];
  /** Where on the edge it rests: the point of the edge nearest to this. */
  near: P;
  /** Its size in the design's pixels, its colour (r, g, b from 0 to 1) and its brightness. */
  width: number;
  height: number;
  color: readonly [number, number, number];
  power: number;
  /** How far it wanders along the edge (a fraction of its length), and how fast. */
  wander: number;
  speed: number;
  /** How far the player's balance pushes it along the edge, as reflections slide when a head tilts. */
  lean: number;
}
