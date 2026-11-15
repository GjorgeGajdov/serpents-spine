/** A point: x, y. */
export type P = readonly [number, number];

/** The 2D canvas the HUD's artwork is painted on. */
export type Ctx = CanvasRenderingContext2D;

/** A gradient stop: where it is, and its colour. */
export type Stop = readonly [number, string];

/** The words on the HUD, already translated. */
export interface HudTexts {
  speed: string;
  distance: string;
  balance: string;
  accelerate: string;
  balanceKeys: string;
  slide: string;
  jump: string;
}

/** A key cap in the key hints. */
export interface KeyCap {
  label: string;
  /** Where it starts (design pixels from the left), which row of the hints it is on, and its width. */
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
