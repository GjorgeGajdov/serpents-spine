/**
 * The air's physics, shared by the shaders (as GLSL, see shaders/atmosphere.ts) and by the game (here, in
 * TypeScript), so the live parts of the sky are lit by exactly the sunlight the bake used. Distances in kilometres.
 */
import type { Vector3 } from "three";

export const R_GROUND = 6360;
export const R_TOP = 6460;
export const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3] as const;
export const RAYLEIGH_H = 8;
export const MIE_SCATTER = 6.0e-3;
export const MIE_EXTINCT = 6.7e-3;
export const MIE_H = 1.2;
export const MIE_G = 0.8;
/** Twice the usual ozone: it soaks up orange and leaves the violet of the design's dawn. */
export const OZONE = [1.3e-3, 3.76e-3, 0.17e-3] as const;
/** The sun's irradiance in the sky's units; the camera's exposure brings it to the screen. */
export const SUN_IRRADIANCE = 22;
/** The sunlight fades out over this much of the sun's last height above the planet's edge, in radians (1 degree). */
const SET_FADE = Math.PI / 180;

/** Where a ray from `o` along `d` leaves a sphere of radius r round the planet's centre (o is inside it). */
function exitDistance(oy: number, dy: number, r: number): number {
  // The ray starts straight above the centre, so only the vertical parts matter for b and c.
  const b = oy * dy;
  const c = oy * oy - r * r;
  return -b + Math.sqrt(b * b - c);
}

/**
 * The colour of sunlight that reaches an eye `altitudeKm` up, for the sun along `sunDir`: the sun's irradiance
 * times what the air lets through (the same sum as `transmittance` in the shaders). Written into `out` as r, g, b.
 */
export function sunlightAt(
  altitudeKm: number,
  sunDir: Vector3,
  out: Vector3,
): Vector3 {
  const oy = R_GROUND + altitudeKm;
  // A sun below the planet's edge (it has set, even from up here) sends no light. Its light fades out over the
  // last degree above that edge, rather than stopping in one frame.
  const elevation = Math.asin(Math.max(-1, Math.min(1, sunDir.y)));
  const edge = -Math.acos(R_GROUND / oy);
  const fade = Math.min(1, Math.max(0, (elevation - edge) / SET_FADE));
  if (fade <= 0) return out.set(0, 0, 0);
  const len = exitDistance(oy, sunDir.y, R_TOP);
  const steps = 16;
  const ds = len / steps;
  let dr = 0;
  let dg = 0;
  let db = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds;
    const x = sunDir.x * t;
    const y = oy + sunDir.y * t;
    const z = sunDir.z * t;
    const h = Math.sqrt(x * x + y * y + z * z) - R_GROUND;
    const ray = Math.exp(-h / RAYLEIGH_H);
    const mie = MIE_EXTINCT * Math.exp(-h / MIE_H);
    const ozone = Math.max(0, 1 - Math.abs(h - 25) / 15);
    dr += (RAYLEIGH[0] * ray + mie + OZONE[0] * ozone) * ds;
    dg += (RAYLEIGH[1] * ray + mie + OZONE[1] * ozone) * ds;
    db += (RAYLEIGH[2] * ray + mie + OZONE[2] * ozone) * ds;
  }
  const e = SUN_IRRADIANCE * fade * fade * (3 - 2 * fade);
  return out.set(e * Math.exp(-dr), e * Math.exp(-dg), e * Math.exp(-db));
}
