import {
  TILT_FULL,
  TILT_STILL,
  TOUCH_EDGE,
  TOUCH_HOLD,
  TOUCH_PRESS,
  TOUCH_REST,
  TOUCH_SPEED_HOLD,
  TOUCH_SWIPE,
  TOUCH_SWIPE_TIME,
  TOUCH_TAP_TIME,
} from "../constants";
import { onPage, turnedWay } from "../rotate";
import type { Input } from "./Input";

/** What the touch screen tells the game beyond the moves: a tap (to carry on). */
/** How the player balances: by tilting the phone, or by holding a finger at the left or right edge of the screen. */
export type BalanceMode = "tilt" | "edges";

export interface TouchEvents {
  tap(): void;
}

/** One finger on the screen. */
interface Finger {
  x: number;
  y: number;
  /** When it went down (milliseconds, performance.now). */
  at: number;
  /** Whether it has swiped (then it is not a hold or a tap). */
  swiped: boolean;
  /** Whether it is held at an edge, balancing that way (-1, 1), or 0. */
  edge: number;
  /** It went down where a thumb rests holding the phone (tilt balancing): it does nothing. */
  rest: boolean;
}

/** Whether the game is being played on a touch screen (a phone or a tablet), not with a mouse. */
export function isTouchScreen(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

/** iOS asks the player before a page may read the device's tilt (Safari 13 and later); others need no asking. */
type AskingOrientation = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

/**
 * Playing on a touch screen, turned sideways. It drives the same moves as the keyboard (Input):
 * - Tilt the device left or right to balance (as far as TILT_FULL degrees for a full push).
 * - Swipe up to jump, down to slide.
 * - Hold a finger down to run faster.
 * - Tap to carry on (there is no pause on a touch screen: the game only waits when it is not yet started, or the page was left).
 * Where the device cannot tell its tilt (no sensor, or the player said no), a finger held at the left or right edge
 * of the screen balances that way instead.
 *
 * A finger lifting also asks for what only the player's touch may ask for: the tilt (on iOS), and the whole screen, locked
 * sideways (Android; iOS has neither, so the game shows a picture asking to turn the phone, see rotate.ts).
 */
export class Touch {
  private fingers = new Map<number, Finger>();
  /** Moves pressed by a swipe, and when to let each go. */
  private releases = new Map<string, number>();
  /** Whether the device reports its tilt; until it does, the edges of the screen balance. */
  private tilting = false;
  /** How the player chose to balance (kept only while the page is open: a reload asks again). */
  private chosen: BalanceMode = "tilt";
  private tilt = 0;
  /** Whether the tilt has been refused, and whether a request for it is out; and how the whole screen was asked for. */
  private tiltRefused = false;
  private tiltAsking = false;
  /** The question to the player about the tilt, while it is out (see choose). */
  private tiltAnswer: Promise<void> | null = null;
  /** Refusals so far, and whether the screen has been entered: once it has, it is never asked for again this visit. */
  private fullscreenTries = 0;
  private fullscreenEntered = false;

  constructor(
    private input: Input,
    private surface: HTMLElement,
    private events: TouchEvents,
  ) {
    surface.addEventListener("touchstart", this.onStart, { passive: false });
    surface.addEventListener("touchmove", this.onMove, { passive: false });
    surface.addEventListener("touchend", this.onEnd, { passive: false });
    surface.addEventListener("touchcancel", this.onEnd, { passive: false });
    window.addEventListener("deviceorientation", this.onTilt);
  }

  /** How the player balances. */
  get mode(): BalanceMode {
    return this.chosen;
  }

  /**
   * The player's choice. Call it from their tap on the choice: on an iPhone that is what lets the tilt be asked for. The
   * tilt, if chosen, balances once the device reports it; until then (and if it never does) the edges do. The promise is kept
   * once the phone has answered about its tilt (an iPhone asks the player, over the game), so the run can wait for that.
   */
  choose(mode: BalanceMode): Promise<void> {
    this.chosen = mode;
    this.fingers.clear();
    this.ask();
    return this.tiltAnswer ?? Promise.resolve();
  }

  /** Whether the device's tilt is balancing (rather than the edges of the screen). */
  get tiltBalances(): boolean {
    return this.chosen === "tilt" && this.tilting;
  }

  /** Each frame: holds, swipes let go, and the lean from the tilt or the edges. */
  update(now: number) {
    for (const [move, at] of this.releases) {
      if (now >= at) {
        this.input.press(move, false);
        this.releases.delete(move);
      }
    }
    let held = false;
    let edge = 0;
    for (const f of this.fingers.values()) {
      if (f.swiped || f.rest) continue;
      if (f.edge !== 0) {
        if (now - f.at >= TOUCH_HOLD) edge += f.edge;
      } else if (now - f.at >= TOUCH_SPEED_HOLD) held = true;
    }
    this.input.press("w", held);
    this.input.lean = this.tiltBalances
      ? this.tilt
      : Math.max(-1, Math.min(1, edge));
  }

  private onStart = (e: TouchEvent) => {
    // The game owns the screen: no scrolling, zooming or long-press menus.
    e.preventDefault();
    const now = performance.now();
    const width = this.surface.clientWidth;
    for (const t of Array.from(e.changedTouches)) {
      const { x, y } = onPage(t);
      // The tilt balances: the sides are where thumbs rest (nothing), the middle runs faster. Otherwise the sides balance.
      const zone = this.tiltBalances ? TOUCH_REST : TOUCH_EDGE;
      const side = x < width * zone ? -1 : x > width * (1 - zone) ? 1 : 0;
      this.fingers.set(t.identifier, {
        x,
        y,
        at: now,
        swiped: false,
        edge: this.tiltBalances ? 0 : side,
        rest: this.tiltBalances && side !== 0,
      });
    }
  };

  private onMove = (e: TouchEvent) => {
    e.preventDefault();
    const now = performance.now();
    for (const t of Array.from(e.changedTouches)) {
      const f = this.fingers.get(t.identifier);
      if (!f || f.swiped || now - f.at > TOUCH_SWIPE_TIME) continue;
      const here = onPage(t);
      const dy = here.y - f.y;
      const dx = here.x - f.x;
      if (Math.abs(dy) < TOUCH_SWIPE || Math.abs(dy) < Math.abs(dx)) continue;
      f.swiped = true;
      // Up jumps, down slides: pressed for a moment, as a tap of the key would be.
      const move = dy < 0 ? " " : "s";
      this.input.press(move, true);
      this.releases.set(move, now + TOUCH_PRESS);
    }
  };

  private onEnd = (e: TouchEvent) => {
    e.preventDefault();
    // Only the lifting of a finger counts as the player's own doing (not the touching down), so it is what may ask.
    this.ask();
    const now = performance.now();
    let tapped = false;
    for (const t of Array.from(e.changedTouches)) {
      const f = this.fingers.get(t.identifier);
      this.fingers.delete(t.identifier);
      if (!f || f.swiped || now - f.at > TOUCH_TAP_TIME) continue;
      const here = onPage(t);
      if (Math.hypot(here.x - f.x, here.y - f.y) < TOUCH_SWIPE / 2)
        tapped = true;
    }
    // A quick tap, once every finger is up: carry on.
    if (tapped && e.touches.length === 0) this.events.tap();
  };

  private onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null) return;
    this.tilting = true;
    // Held sideways, tilting the left or right end down turns the device about its own long axis, which it reports
    // as beta; which way is "right" depends on which way round it is held.
    // A page turned by rotate.ts is held as if the browser had turned anticlockwise, whatever it reports.
    const way = turnedWay();
    const angle =
      way === 1
        ? 90
        : way === -1
          ? 270
          : (screen.orientation?.angle ??
            (window as Window & { orientation?: number }).orientation ??
            90);
    const side =
      angle === 90
        ? e.beta
        : angle === 270 || angle === -90
          ? -e.beta
          : e.gamma;
    const past =
      Math.max(0, Math.abs(side) - TILT_STILL) / (TILT_FULL - TILT_STILL);
    this.tilt = Math.sign(side) * Math.min(1, past);
  };

  /**
   * When a finger lifts: ask for what only the player's own touch may ask for. The tilt (iOS asks the player, and only
   * answers a request made as a finger lifts; a refusal is final, so it is not asked again), and the whole screen,
   * locked sideways (Android; iOS has neither, so the game shows a picture asking to turn the phone, see rotate.ts). The
   * whole screen is asked for until it has been entered once (a browser may refuse a request, so a refused one is tried again,
   * up to 3 times): after that never, so a player who leaves it is not pulled back in. A reload starts afresh.
   */
  private ask() {
    const ask = (DeviceOrientationEvent as AskingOrientation).requestPermission;
    if (
      ask &&
      this.chosen === "tilt" &&
      !this.tilting &&
      !this.tiltRefused &&
      !this.tiltAsking
    ) {
      this.tiltAsking = true;
      this.tiltAnswer = ask
        .call(DeviceOrientationEvent)
        .then((answer) => {
          if (answer === "denied") this.tiltRefused = true;
        })
        .catch(() => {})
        .finally(() => {
          this.tiltAsking = false;
        });
    }
    const root = document.documentElement;
    if (
      root.requestFullscreen &&
      !this.fullscreenEntered &&
      !document.fullscreenElement &&
      this.fullscreenTries++ < 3
    ) {
      root
        .requestFullscreen({ navigationUI: "hide" })
        .then(() => {
          this.fullscreenEntered = true;
          return (
            screen.orientation as ScreenOrientation & {
              lock?: (o: string) => Promise<void>;
            }
          )
            .lock?.("landscape")
            .catch(() => {});
        })
        .catch(() => {});
    }
  }

  dispose() {
    this.surface.removeEventListener("touchstart", this.onStart);
    this.surface.removeEventListener("touchmove", this.onMove);
    this.surface.removeEventListener("touchend", this.onEnd);
    this.surface.removeEventListener("touchcancel", this.onEnd);
    window.removeEventListener("deviceorientation", this.onTilt);
  }
}
