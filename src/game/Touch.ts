import {
  TILT_FULL,
  TILT_STILL,
  TOUCH_EDGE,
  TOUCH_HOLD,
  TOUCH_PRESS,
  TOUCH_SWIPE,
  TOUCH_SWIPE_TIME,
  TOUCH_TAP_TIME,
} from "../constants";
import type { Input } from "./Input";

/** What the touch screen tells the game beyond the moves: a tap (to carry on) and a two-finger tap (to pause). */
/** How the player balances: by tilting the phone, or by holding a finger at the left or right edge of the screen. */
export type BalanceMode = "tilt" | "edges";

export interface TouchEvents {
  tap(): void;
  pause(): void;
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
 * - Tap with two fingers to pause; tap to carry on.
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
  /** Whether the tilt has been refused, and whether a request for it is out; and how many times the whole screen was asked for. */
  private tiltRefused = false;
  private tiltAsking = false;
  private fullscreenTries = 0;
  /** Two fingers paused the run and one is still down: its lifting is not a tap (it would carry the run on again). */
  private afterPause = false;
  /** Two fingers down together: when the second came down, for a two-finger tap. */
  private pair = -1;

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
   * tilt, if chosen, balances once the device reports it; until then (and if it never does) the edges do.
   */
  choose(mode: BalanceMode) {
    this.chosen = mode;
    this.fingers.clear();
    this.ask();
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
      if (f.swiped || now - f.at < TOUCH_HOLD) continue;
      if (f.edge !== 0) edge += f.edge;
      else held = true;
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
      const side =
        t.clientX < width * TOUCH_EDGE
          ? -1
          : t.clientX > width * (1 - TOUCH_EDGE)
            ? 1
            : 0;
      this.fingers.set(t.identifier, {
        x: t.clientX,
        y: t.clientY,
        at: now,
        swiped: false,
        edge: this.tiltBalances ? 0 : side,
      });
    }
    if (e.touches.length === 2) this.pair = now;
  };

  private onMove = (e: TouchEvent) => {
    e.preventDefault();
    const now = performance.now();
    for (const t of Array.from(e.changedTouches)) {
      const f = this.fingers.get(t.identifier);
      if (!f || f.swiped || now - f.at > TOUCH_SWIPE_TIME) continue;
      const dy = t.clientY - f.y;
      const dx = t.clientX - f.x;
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
      if (Math.hypot(t.clientX - f.x, t.clientY - f.y) < TOUCH_SWIPE / 2)
        tapped = true;
    }
    // Two fingers never lift at the very same moment: the one still down after a pause is not a tap to carry on.
    if (this.afterPause) {
      if (e.touches.length === 0) this.afterPause = false;
      return;
    }
    if (!tapped) return;
    // Two fingers that came down together and lifted quickly: pause. One: carry on.
    if (this.pair >= 0 && now - this.pair < TOUCH_TAP_TIME) {
      this.pair = -1;
      this.afterPause = e.touches.length > 0;
      this.events.pause();
    } else if (e.touches.length === 0) {
      this.events.tap();
    }
  };

  private onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null) return;
    this.tilting = true;
    // Held sideways, tilting the left or right end down turns the device about its own long axis, which it reports
    // as beta; which way is "right" depends on which way round it is held.
    const angle =
      screen.orientation?.angle ??
      (window as Window & { orientation?: number }).orientation ??
      90;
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
   * locked sideways (Android; iOS has neither, so the game shows a picture asking to turn the phone, see rotate.ts).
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
      ask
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
      !document.fullscreenElement &&
      this.fullscreenTries++ < 3
    ) {
      root
        .requestFullscreen({ navigationUI: "hide" })
        .then(() =>
          (
            screen.orientation as ScreenOrientation & {
              lock?: (o: string) => Promise<void>;
            }
          )
            .lock?.("landscape")
            .catch(() => {}),
        )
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
