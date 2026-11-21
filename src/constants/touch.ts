/**
 * Playing on a touch screen (a phone or a tablet, turned sideways): tilt to balance, swipe up to jump and down to
 * slide, hold a finger down to run faster, tap to carry on (no pause on a touch screen). Where the device cannot
 * tell its tilt, holding the left or right edge of the screen balances instead. See game/Touch.ts.
 */

/** How far a finger must travel (CSS pixels), and how quickly (milliseconds), for a swipe. */
export const TOUCH_SWIPE = 40;
export const TOUCH_SWIPE_TIME = 400;
/** A tap: a touch shorter than this (milliseconds) that hardly moved. */
export const TOUCH_TAP_TIME = 260;
/** How long a finger must stay down before it balances at an edge, in milliseconds. */
export const TOUCH_HOLD = 160;
/**
 * How long a finger must stay down before it runs faster, in milliseconds: longer than TOUCH_HOLD, so a thumb resting or
 * brushing the glass while the phone is held does not speed the run up.
 */
export const TOUCH_SPEED_HOLD = 300;
/** How long a swipe holds its move down (milliseconds): a jump or a slide starts when its move goes down. */
export const TOUCH_PRESS = 120;
/** Without tilt: how much of the screen's width, at each side, balances toward that side while held (a third: the middle third runs faster). */
export const TOUCH_EDGE = 0.33;
/**
 * With tilt balancing: how much of the screen's width, at each side, is where thumbs rest holding the phone: a finger there
 * does nothing (only one in the middle runs faster).
 */
export const TOUCH_REST = 0.24;
/**
 * Tilt: how many degrees of tilt push the balance all the way, and how many in the middle do nothing (so a hand that
 * is not quite level does not lean).
 */
export const TILT_FULL = 20;
export const TILT_STILL = 3;
/**
 * On a touch screen the balance is a little gentler (the game is played with a thumb on glass, or a phone in the hands): the
 * wind and the tipping are TOUCH_BALANCE_EASE times what they are with a keyboard, and what steers back is
 * TOUCH_BALANCE_PUSH times.
 */
export const TOUCH_BALANCE_EASE = 0.85;
export const TOUCH_BALANCE_PUSH = 1.1;
/**
 * On a touch screen a jump over a gap forgives more (a swipe comes later than a key press): the feet still hold this far in
 * from each broken lip, in metres (0.15 with a keyboard). About a tenth of a second of running each side, so the moment
 * to jump is nearly twice as long. Fixed, not growing with falls: a jump is a timing the player learns.
 */
export const TOUCH_GAP_FORGIVE = 0.6;
/**
 * The guide shown at the start of a run on a touch screen (see hud/art/guide.ts): how long it stays (seconds of play), how
 * long it takes to come in and to go out, and how strong it is at most (0 to 1: it is faint, the run is under way behind it).
 */
export const GUIDE_SECONDS = 5;
export const GUIDE_IN = 0.5;
export const GUIDE_OUT = 1.2;
export const GUIDE_STRENGTH = 0.8;

/** The most device pixels a CSS pixel is drawn with on a touch screen: phones keep their frame rate. */
export const TOUCH_PIXEL_RATIO = 1.25;
