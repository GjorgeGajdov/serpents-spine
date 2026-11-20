/** Small maths helpers shared by the game, the sky and the sea. */

/** 0 below a, 1 above b, eased smoothly between (GLSL's smoothstep). */
export function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** A small seeded random generator (0 to 1), so what it makes is the same on every load. */
export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** GLSL for a number, always with a decimal point. */
export const glsl = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
