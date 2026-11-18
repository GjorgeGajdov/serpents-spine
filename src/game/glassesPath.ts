import type { GlassesKey } from "../constants";

/**
 * The numbers along a path of keys at `progress` (each key is [progress, ...numbers]): eased through the keys on smooth
 * curves (cubic Hermite, the slope at a key worked from its neighbours, so the motion flows through the keys rather
 * than stopping at each). `out` receives the numbers, without the progress.
 */
export function samplePath(
  keys: readonly GlassesKey[],
  progress: number,
  out: number[],
) {
  const last = keys.length - 1;
  let i = 0;
  while (i < last - 1 && progress > keys[i + 1][0]) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const span = Math.max(1e-6, b[0] - a[0]);
  const t = Math.min(1, Math.max(0, (progress - a[0]) / span));
  const before = keys[Math.max(0, i - 1)];
  const after = keys[Math.min(last, i + 2)];
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  for (let k = 1; k < a.length; k++) {
    // The slope (per unit of progress) at each end of the segment.
    const slopeA = (b[k] - before[k]) / Math.max(1e-6, b[0] - before[0]);
    const slopeB = (after[k] - a[k]) / Math.max(1e-6, after[0] - a[0]);
    out[k - 1] =
      h00 * a[k] + h10 * span * slopeA + h01 * b[k] + h11 * span * slopeB;
  }
}
