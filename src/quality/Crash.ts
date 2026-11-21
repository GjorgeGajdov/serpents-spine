import {
  CRASH_BEAT_MS,
  CRASH_MAX_AGE_MS,
  CRASH_STALE_MS,
  SAFE_DAYS,
} from "../constants";
import { isTouchScreen } from "../game/Touch";

const RUNNING = "serpents-spine.running.v1";
const SAFE = "serpents-spine.safe.v1";

function read(key: string): { beat?: number; until?: number } | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: object | null) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    // Storage can be blocked: the game just does without the memory of a crash.
  }
}

/**
 * Whether this device should play it safe: its last visit died while the game was running (a phone's browser kills a page
 * that uses too much memory, with no warning to the page). That is only known from what was left behind: while it runs
 * the game marks "running" and keeps the mark fresh, and clears it whenever the page is left or hidden, so a mark that is
 * old (but not ancient) and was never cleared means the page was killed. A fresh mark is another tab still playing. Touch
 * screens only. Once found, safe mode lasts SAFE_DAYS days, so a phone that cannot hold the game is not asked again.
 */
export function safeMode(): boolean {
  if (!isTouchScreen()) return false;
  const now = Date.now();
  const safe = read(SAFE);
  if (safe?.until && safe.until > now) return true;
  const age = now - (read(RUNNING)?.beat ?? Number.NEGATIVE_INFINITY);
  if (age > CRASH_STALE_MS && age < CRASH_MAX_AGE_MS) {
    write(SAFE, { until: now + SAFE_DAYS * 86_400_000 });
    write(RUNNING, null);
    return true;
  }
  return false;
}

/** The game is on screen and running: leave the mark, keep it fresh, and take it away whenever the page is left or hidden. */
export function markRunning() {
  if (!isTouchScreen()) return;
  let timer = 0;
  const mark = () => write(RUNNING, { beat: Date.now() });
  const start = () => {
    mark();
    timer = window.setInterval(mark, CRASH_BEAT_MS);
  };
  const stop = () => {
    clearInterval(timer);
    write(RUNNING, null);
  };
  document.addEventListener("visibilitychange", () =>
    document.hidden ? stop() : start(),
  );
  window.addEventListener("pagehide", stop);
  if (!document.hidden) start();
}
