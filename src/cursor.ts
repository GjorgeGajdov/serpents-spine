import { JADE } from "./constants";

/**
 * The game's cursor, shown on the pause card and the card after a fall (while playing the cursor is hidden: the mouse
 * turns the head). Two states, drawn as small SVG pictures in the HUD's own language (fine light lines and a soft jade
 * glow, like its key caps) and handed to CSS as a cursor, which the browser draws itself with the system pointer's zero
 * lag:
 * - default: a slender pointer in a fine jade line with a soft glow, over a faint pale fill and a soft dark edge so it holds
 *   on a bright ground (the fill a pale, soft tint and the edge light, so it is not a dark blot on a card);
 * - hover (over something that can be clicked): the same pointer in white-jade, its glow stronger and its fill lit.
 * Both have their tip at the hotspot. A 1x and a 2x picture are given, so it is crisp on a sharp screen.
 */

export type CursorName = "default" | "hover";

/** Where the pointer's tip is, in the 32 x 32 grid the pictures are drawn on. */
const HOTSPOT: [number, number] = [6, 5];
const FALLBACK: Record<CursorName, string> = {
  default: "default",
  hover: "pointer",
};

/** The pointer: a slender arrow, tip up and to the left. */
const ARROW =
  "M6 5 L6 22 L10.2 18.1 L13.4 24.6 L15.9 23.4 L12.7 17 L18.6 16.7 Z";

function svg(name: CursorName, size: number): string {
  const hover = name === "hover";
  const line = hover ? "rgb(226,255,243)" : `rgb(${JADE})`;
  const fill = hover ? `rgba(${JADE},0.34)` : "rgba(214,236,228,0.26)";
  const glow = hover ? 1.9 : 1.3;
  const blur = `<feGaussianBlur in="SourceGraphic" stdDeviation="${glow}" result="b"/>`;
  const merge = '<feMerge><feMergeNode in="b"/><feMergeNode in="b"/></feMerge>';
  const defs = `<defs><filter id="g" x="-60%" y="-60%" width="220%" height="220%">${blur}${merge}</filter></defs>`;
  // From the back: a dark edge (so it shows on a bright sky), the glow, the faint fill, then the fine light line.
  const edge = `<path d="${ARROW}" fill="none" stroke="rgba(4,6,10,0.42)" stroke-width="3.4" stroke-linejoin="round"/>`;
  const halo = `<path d="${ARROW}" fill="none" stroke="rgba(${JADE},${hover ? 0.95 : 0.8})" stroke-width="2.2" stroke-linejoin="round" filter="url(#g)"/>`;
  const body = `<path d="${ARROW}" fill="${fill}" stroke="${line}" stroke-width="1.3" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">${defs}${edge}${halo}${body}</svg>`;
}

function dataUrl(name: CursorName, size: number): string {
  return `data:image/svg+xml,${encodeURIComponent(svg(name, size))}`;
}

/** The CSS `cursor` value for a state: a 1x and a 2x picture, the hotspot, and a system cursor to fall back on. */
function css(name: CursorName): string {
  const [x, y] = HOTSPOT;
  return `-webkit-image-set(url("${dataUrl(name, 32)}") 1x, url("${dataUrl(name, 64)}") 2x) ${x} ${y}, ${FALLBACK[name]}`;
}

/**
 * The two cursors, as CSS values. A browser that cannot take a picture cursor in this form gets the system pointer and hand
 * instead (setting an invalid cursor would be ignored, and the cursor would stay hidden on the card).
 */
export const cursors: Record<CursorName, string> =
  typeof CSS !== "undefined" && CSS.supports("cursor", css("default"))
    ? { default: css("default"), hover: css("hover") }
    : { default: "default", hover: "pointer" };
