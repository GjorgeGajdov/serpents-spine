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

/**
 * The same for the card of the pause and after a fall: on a touch screen it is drawn larger until its smallest lettering
 * is at least TOUCH_CARD_TEXT_PX CSS pixels tall, though never so large that it fills more than TOUCH_CARD_FIT of the
 * screen's height or width, nor more than TOUCH_CARD_MAX times its design size.
 */
export const TOUCH_CARD_TEXT_PX = 14;
export const TOUCH_CARD_FIT = 0.9;
export const TOUCH_CARD_MAX = 3.5;

/**
 * On a touch screen the top is drawn larger too. The speed and distance read-outs each sit at their own corner of the
 * screen (TOUCH_TOP_MARGIN_PX from its side, TOUCH_TOP_INSET_PX from the top), large enough for their digits to be
 * TOUCH_READOUT_DIGIT_PX CSS pixels tall (at most TOUCH_READOUT_MAX times their design size, and the two together
 * taking at most TOUCH_READOUT_SHARE of the screen's width); the balance dial between them is drawn as large as the
 * room left allows (TOUCH_TOP_GAP_PX clear of each), though not larger than they are. DIAL_WIDTH is the dial's width
 * in the design.
 */
export const TOUCH_READOUT_DIGIT_PX = 30;
export const TOUCH_READOUT_MAX = 2.2;
export const TOUCH_READOUT_SHARE = 0.55;
export const TOUCH_TOP_MARGIN_PX = 28;
export const TOUCH_TOP_INSET_PX = 12;
export const TOUCH_TOP_GAP_PX = 10;
export const DIAL_WIDTH = 540;

/**
 * And the hints in the bottom-left corner (the gestures): drawn larger until their lettering is TOUCH_HINTS_TEXT_PX CSS
 * pixels tall, though the five rows never fill more than TOUCH_HINTS_FIT of the screen's height, and at most
 * TOUCH_HINTS_MAX times their design size.
 */
export const TOUCH_HINTS_TEXT_PX = 12;
export const TOUCH_HINTS_FIT = 0.6;
export const TOUCH_HINTS_MAX = 2.4;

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
