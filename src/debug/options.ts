/**
 * Options for working on the game, read from the address bar. Dev builds only: every use sits behind
 * `__DEBUG__`, so none of this ships.
 *
 * - `?d=0.34&v=12&b=0.2` holds the run still at that distance (0 to 1), speed (metres a second) and balance
 *   (-1 to 1). Time stops too, so the picture is identical from one load to the next and two builds can be
 *   compared pixel for pixel.
 * - `?from=0.3` starts the run there (0 to 1) instead of at the tail, running as usual: to try a stretch of it.
 * - `?from=0.995` starts the run next to the head; the dev tools' "Simulate the end" button does it from anywhere, any time.
 * - `?look=-30,5` turns the camera that many degrees right and up, to look round the sky.
 * - `?gp=0.5` holds the sunglasses being put on at that point of the animation (0 to 1); `?gt=0.5` taking them off;
 *   `?gw` has them on, with the shade.
 * - `?nohud` hides the HUD, for a clean picture of the world (a screenshot).
 * - `?s=KEY:value,KEY:a/b/c` sets sky settings by their constant names (a colour is a list split with `/`).
 * - `?profile=phone` (or tablet, desktop, low) picks a quality profile; `?q=2` forces a quality level (0 to 3).
 * - `__loop(phase)`, called from the console with 0 to 1, poses a frame of a seamless loop of a run (with the run held still at
 *   `?d=0.12&v=13.5&b=0&nohud`): the road slides past, the runner strides, the sky stays still. Numbers in debug/loop.ts.
 */

/** The values a held run shows. */
export interface HeldRun {
  distance: number;
  speed: number;
  balance: number;
}

export interface DebugOptions {
  /** Hold the run still at these values, or null to let it run. */
  hold: HeldRun | null;
  /** Start the run this far along (0 to 1), or null to start at the tail. */
  from: number | null;
  /** Hold the sunglasses' animation at this point (putting them on, or taking them off), or have them just on. */
  glasses: { progress: number; putting: boolean } | null;
  glassesOn: boolean;
  /** Hide the HUD. */
  hideHud: boolean;
  /** Turn the camera this many degrees right (yaw) and up (pitch), or null to leave it. */
  look: { yaw: number; pitch: number } | null;
}

export function debugOptions(defaultSpeed: number): DebugOptions {
  const q = new URLSearchParams(location.search);
  const held = q.has("d") || q.has("v") || q.has("b");
  return {
    hold: held
      ? {
          distance: Number(q.get("d") ?? 0),
          speed: Number(q.get("v") ?? defaultSpeed),
          balance: Number(q.get("b") ?? 0),
        }
      : null,
    from: q.has("from") ? Number(q.get("from")) : null,
    glasses: q.has("gp")
      ? { progress: Number(q.get("gp")), putting: true }
      : q.has("gt")
        ? { progress: Number(q.get("gt")), putting: false }
        : null,
    glassesOn: q.has("gw"),
    hideHud: q.has("nohud"),
    look: q.has("look")
      ? {
          yaw: Number(q.get("look")?.split(",")[0] ?? 0),
          pitch: Number(q.get("look")?.split(",")[1] ?? 0),
        }
      : null,
  };
}
