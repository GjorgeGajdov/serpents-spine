/**
 * The HUD's design: the screen it is drawn for, the balance dial's geometry, the colours and the type.
 *
 * The HUD is a mask the player looks through: dark, slightly see-through glass round the edges of the view,
 * with instruments projected on it. The rules of the design:
 * - The mask is symmetrical: the right half mirrors the left, top and bottom.
 * - Its edges are clean curves.
 * - Between the brow and the two wings there is nothing: fully see-through.
 * - The instruments are a visor read-out in the game's Chinese dress: jade for what is well, pale gold for the
 *   lettering, cinnabar red for accents and danger, a key-fret border, chevrons like scales for the bars.
 */

/**
 * The size of the screen the HUD's artwork is drawn for. Every coordinate in `src/hud/art/` is a pixel of this
 * screen, and the whole is scaled from it to the real one.
 */
export const DESIGN_W = 1672;
export const DESIGN_H = 941;

/**
 * How strongly the mask is bent round the player's face, like a curved monitor: things at the left and right
 * edges of the screen are drawn this much larger than things in the middle (0.32 is 32%). 0 is flat.
 */
export const HUD_CURVE = 0.32;

/** The balance dial is a ring around this centre, far below the top of the design's screen. */
export const DIAL_CX = 836;
export const DIAL_CY = 755;
/** The radius of the dial's ring of cells. */
export const DIAL_R = 700;
/** Half the dial's sweep, in degrees either side of straight up. */
export const DIAL_HALF = 20.5;
/** How far short of the dial's limit the needle stops, in degrees, so it never covers the red diamond there. */
export const NEEDLE_MARGIN = 1.5;

/** The HUD's typeface, with fallbacks for the moment before it loads. */
export const HUD_FONT = `"Chakra Petch", Roboto, Arial, sans-serif`;
/** The weights of it the HUD is lettered in. They are loaded before the HUD is painted for real. */
export const HUD_FONT_WEIGHTS = [400, 500, 600] as const;

/** The HUD's colours, as "r,g,b" so an opacity can be added: `rgba(${JADE},0.5)`. */
export const JADE = "126,230,189";
export const GOLD = "236,217,176";
export const CINNABAR = "232,72,50";
