/**
 * The HUD's design: the screen it is drawn for, the balance dial's geometry, the colours and the type.
 *
 * The HUD is a simple one, with no mask or frame: the read-outs float over the world, each with a soft shade behind
 * it. They are dressed in the game's Chinese style: jade for what is well, pale gold for the lettering, cinnabar red
 * for accents and danger, a key-fret border, chevrons like scales for the bars.
 */

/**
 * The size of the screen the HUD's artwork is drawn for. Every coordinate in `src/hud/art/` is a pixel of this
 * screen, and the whole is scaled from it to the real one.
 */
export const DESIGN_W = 1672;
export const DESIGN_H = 941;

/**
 * On a touch screen the HUD is drawn small (the design is fitted to the screen's height, a phone's is short), so the
 * round buttons in the bottom-right corner are made larger until the area that counts as a tap on one is at least
 * TOUCH_TARGET_PX CSS pixels across (the usual comfortable size for a fingertip), and at most TOUCH_BUTTON_MAX times
 * their design size. A mouse leaves them as designed.
 */
export const TOUCH_TARGET_PX = 56;
export const TOUCH_BUTTON_MAX = 3;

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
