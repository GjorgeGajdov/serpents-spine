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
  pause: string;
  /** The pause card: its title, and the name of the move its keys make (carry on). */
  paused: string;
  resume: string;
  /** The same card before the run has begun (a touch screen waits for the first tap): its title and the move's name. */
  ready: string;
  start: string;
  /** The link to the source code on the cards. */
  link: string;
  /** The card after a fall: its title, the line saying how far the player got (with `{n}` for the percent), and the move's name. */
  fell: string;
  /** The title instead of `fell` when the run ended against a ring. */
  knocked: string;
  reached: string;
  retry: string;
  /** After enough falls, the card offers to carry on from where the run ended (the move's name), and a start from the tail. */
  carryOn: string;
  fromStart: string;
  /** The guide at the start of a run on a touch screen: what a finger held in the outer sides, and in the middle, does. */
  guideRest: string;
  guideLean: string;
  guideRun: string;
  /** The card at the end of the game, after the quake: its title, a line under it, and the move's name. */
  thanks: string;
  endInfo: string;
  again: string;
}

/** A key cap in the key hints. */
export interface KeyCap {
  label: string;
  /** Where it starts (design pixels from the left), which row of the hints it is on, and its width. */
  s: number;
  row: number;
  w: number;
}

/**
 * Which part of the screen a piece is fixed to: the top (centred), the top-left, top-right, bottom-left or bottom-right
 * corner, or the middle of the screen both ways.
 */
export type Anchor = "top" | "tl" | "tr" | "bl" | "br" | "centre";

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
}

/** Paints a layer. The canvas is already set up in the design's pixels; `x0` is the screen's left edge in them. */
export type Painter = (ctx: Ctx, x0: number) => void;
