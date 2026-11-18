import {
  CALIBRATION_DAYS,
  DEVICE_MEMORY_LOW,
  PHONE_SHORT_SIDE,
  PROFILES,
  QUALITY_STORAGE,
  SOFTWARE_RENDERER,
} from "../constants";
import type { ProfileName } from "../constants";
import { isTouchScreen } from "../game/Touch";
import type { Quality } from "./types";

/** The graphics card's name, if the browser says (a throwaway context, let go at once). Empty if it will not. */
function rendererName(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return "";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info
      ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
      : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return "";
  }
}

/**
 * What kind of device this is, from what a page can tell: a software renderer is the lowest profile; a touch
 * screen is a phone or a tablet by its size (and a tablet short of memory counts as a phone); the rest are desktops.
 * None of it is certain, which is why the frame rate has the last word (see Governor).
 */
function profileName(): ProfileName {
  if (SOFTWARE_RENDERER.test(rendererName())) return "low";
  if (!isTouchScreen()) return "desktop";
  const short = Math.min(screen.width, screen.height);
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  if (short < PHONE_SHORT_SIDE) return "phone";
  if (memory !== undefined && memory <= DEVICE_MEMORY_LOW) return "phone";
  return "tablet";
}

/** Where the level reached is kept: per kind of device and screen, so a window moved to another screen starts afresh. */
function storageKey(name: ProfileName): string {
  return `${QUALITY_STORAGE}.${name}.${screen.width}x${screen.height}@${window.devicePixelRatio}`;
}

/** The level an earlier visit ended at, and whether it is recent enough to trust (see CALIBRATION_DAYS). */
function savedLevel(key: string): { level: number; fresh: boolean } | null {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) return null;
    const { level, at } = JSON.parse(stored) as { level: number; at: number };
    if (!Number.isInteger(level) || level < 0 || level > 3) return null;
    const age = (Date.now() - Number(at)) / 86_400_000;
    return { level, fresh: age >= 0 && age < CALIBRATION_DAYS };
  } catch {
    return null;
  }
}

/** Decide how much to draw: once, at the start, before anything is built. */
export function decideQuality(): Quality {
  let name = profileName();
  // Dev only: ?profile=phone and ?q=0..3 to try another device's settings on this one.
  let forced: number | null = null;
  if (__DEBUG__) {
    const q = new URLSearchParams(location.search);
    const wanted = q.get("profile") as ProfileName | null;
    if (wanted && wanted in PROFILES) name = wanted;
    if (q.has("q")) forced = Math.max(0, Math.min(3, Number(q.get("q"))));
  }
  const profile = PROFILES[name];
  const key = storageKey(name);
  const saved = savedLevel(key);
  // The level an earlier visit reached caps this one (never above the profile's); a forced level (dev) is taken as it is.
  const startLevel =
    forced ??
    (saved === null ? profile.level : Math.min(profile.level, saved.level));
  // A recent result, or a forced level, means no calibration; otherwise the loading screen measures.
  const calibrated = forced !== null || (saved?.fresh ?? false);
  const ceiling = forced ?? profile.level;
  return { name, profile, startLevel, storageKey: key, ceiling, calibrated };
}
