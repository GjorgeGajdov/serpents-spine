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
import { safeMode } from "./Crash";
import type { Quality } from "./types";

/** What a throwaway graphics context (let go at once) says about the device. */
interface Probe {
  /** The graphics card's name, or "" if the browser will not say. */
  name: string;
  /** Whether it can draw into half-float pictures, which the baked sky needs (an old Android GPU may not). */
  halfFloat: boolean;
}

function probe(): Probe {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return { name: "", halfFloat: true };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info
      ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
      : "";
    const halfFloat = !!(
      gl.getExtension("EXT_color_buffer_float") ||
      gl.getExtension("EXT_color_buffer_half_float")
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { name, halfFloat };
  } catch {
    return { name: "", halfFloat: true };
  }
}

/**
 * What kind of device this is, from what a page can tell: a software renderer is the lowest profile; a touch
 * screen is a phone or a tablet by its size (and a tablet short of memory counts as a phone); the rest are desktops.
 * None of it is certain, which is why the frame rate has the last word (see Governor).
 */
function profileName(name: string): ProfileName {
  if (SOFTWARE_RENDERER.test(name)) return "low";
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
  const device = probe();
  let name = profileName(device.name);
  // The last visit was killed by the browser (too much memory): play it safe, with the lightest of everything.
  if (safeMode()) name = "low";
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
  // A recent result is trusted (it was measured on this device, climbing as far as the profile allows); an old one only caps
  // the start, and the loading screen measures again.
  const startLevel =
    forced ??
    (saved === null
      ? profile.level
      : saved.fresh
        ? Math.min(profile.ceiling, saved.level)
        : Math.min(profile.level, saved.level));
  // A recent result, or a forced level, means no calibration; otherwise the loading screen measures.
  const calibrated = forced !== null || (saved?.fresh ?? false);
  const ceiling = forced ?? profile.ceiling;
  return {
    name,
    profile,
    startLevel,
    storageKey: key,
    ceiling,
    calibrated,
    halfFloat: device.halfFloat,
  };
}
