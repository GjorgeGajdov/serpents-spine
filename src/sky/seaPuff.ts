import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  UnsignedByteType,
} from "three";

/** How many metres of sea the map covers (it tiles). */
export const PUFF_TILE = 6000;

/** What a baked puff map is made from. */
export interface PuffSpec {
  /** The map's edge in texels. */
  size: number;
  /** Toward the sun along the sea: x and z of a unit vector. */
  sunX: number;
  sunZ: number;
  /** The sun's height in degrees at the start of the run and when it is low (the shadows are made for both). */
  elevationHigh: number;
  elevationLow: number;
  /** How tall the puffs can stand, in metres. */
  thickness: number;
  /** How much of the sea is gap (0 to 1: the clumping field's cut-off). */
  gap: number;
  /** How much of the small cauliflower detail rides on the big puffs (0 to 1). */
  cauliflower: number;
  /** Puff size: 1 is as first made, 2 makes the big puffs half the width (more of them, less like hills). */
  scale: number;
  /** 0 to 1: how much the big rolling shapes are pressed flat, leaving the small puffs as the shape. */
  flatten: number;
}

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Domes, one to a cell, repeating every `cells` cells: 0 at the edge of a dome, 1 at its top (see seaNoise.ts). */
function domes(cells: number, seed: number): (x: number, y: number) => number {
  const rand = random(seed);
  const px = new Float32Array(cells * cells);
  const py = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) {
    px[i] = rand();
    py[i] = rand();
  }
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let best = 9;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = ix + ox;
        const cy = iy + oy;
        const k =
          (((cy % cells) + cells) % cells) * cells +
          (((cx % cells) + cells) % cells);
        const dx = cx + px[k] - x;
        const dy = cy + py[k] - y;
        best = Math.min(best, dx * dx + dy * dy);
      }
    }
    const d = Math.min(1, Math.sqrt(best) / 0.9);
    // A rounder shoulder than a sphere: the dome meets the next one in a crease.
    return (1 - d * d) ** 0.75;
  };
}

/** Smooth value noise repeating every `period` cells (for the clumping). */
function value(period: number, seed: number): (x: number, y: number) => number {
  const rand = random(seed);
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  const at = (ix: number, iy: number) =>
    g[
      (((iy % period) + period) % period) * period +
        (((ix % period) + period) % period)
    ];
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const u = fade(x - ix);
    const v = fade(y - iy);
    const a = at(ix, iy);
    const b = at(ix + 1, iy);
    const c = at(ix, iy + 1);
    const d = at(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

/** A box blur that wraps, `radius` texels each way, in place. */
function blur(src: Float32Array, radius: number, n: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const w = 2 * radius + 1;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++)
        sum += src[y * n + ((x + k + n) % n)];
      tmp[y * n + x] = sum / w;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++)
        sum += tmp[((y + k + n) % n) * n + x];
      out[y * n + x] = sum / w;
    }
  }
  return out;
}

/** The field sampled with bilinear filtering and wrapping, at fractional texel coordinates. */
function sample(f: Float32Array, x: number, y: number, n: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const u = x - x0;
  const v = y - y0;
  const at = (ix: number, iy: number) =>
    f[(((iy % n) + n) % n) * n + (((ix % n) + n) % n)];
  const a = at(x0, y0);
  const b = at(x0 + 1, y0);
  const c = at(x0, y0 + 1);
  const d = at(x0 + 1, y0 + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * A tiled map of a cumulus deck, made and lit once (a few hundred milliseconds), for the sea of clouds to read instead
 * of working the light out for every pixel:
 * - red: the height of the cloud, 0 (the gaps) to 1,
 * - green: the sun's shadow when the sun is low (1 lit, 0 shadowed),
 * - blue: how open to the sky it is (creases and gaps dark),
 * - alpha: the sun's shadow at the start of the run, when it is higher (shorter shadows).
 * The sun's light on the slopes is worked out as it is drawn, from the sun as it is then.
 * The puffs come in four sizes, the small riding on the big, with clear gaps between clumps, as in a real deck seen
 * from above.
 */
export function seaPuffTexture(spec: PuffSpec): DataTexture {
  const n = spec.size;
  const sc = Math.max(1, Math.round(spec.scale));
  const big = domes(4 * sc, 41);
  const mid = domes(9 * sc, 42);
  const small = domes(20, 43);
  const tiny = domes(44, 44);
  const clump = [value(3, 51), value(6, 52), value(12, 53)];
  const c = spec.cauliflower;
  const height = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const b = big(u * 4 * sc, v * 4 * sc);
      const body =
        (0.55 * (1 - 0.6 * spec.flatten) * b +
          c *
            (0.28 * mid(u * 9 * sc, v * 9 * sc) * (0.5 + 0.5 * b) +
              0.12 * small(u * 20, v * 20) * b +
              0.05 * tiny(u * 44, v * 44) * b)) /
        (0.55 * (1 - 0.6 * spec.flatten) + c * 0.45);
      const cover =
        clump[0](u * 3, v * 3) * 0.55 +
        clump[1](u * 6, v * 6) * 0.3 +
        clump[2](u * 12, v * 12) * 0.15 +
        b * 0.18;
      const m = Math.min(1, Math.max(0, (cover - spec.gap) / 0.2));
      const shaped = m * m * (3 - 2 * m);
      height[y * n + x] =
        (shaped * (0.18 + 0.82 * body) * Math.sqrt(shaped)) **
        (1 - 0.5 * spec.flatten);
    }
  }

  const T = spec.thickness;
  const cell = PUFF_TILE / n;
  const wide = blur(height, Math.max(1, Math.round((7 * n) / 512)), n);
  const wider = blur(height, Math.max(2, Math.round((22 * n) / 512)), n);
  // Distances (in metres) along the sun's way at which a cloud may block it.
  const taps: number[] = [];
  for (let d = 45; d < 4200; d *= 1.5) taps.push(d);
  const tanHigh = Math.tan((spec.elevationHigh * Math.PI) / 180);
  const tanLow = Math.tan((spec.elevationLow * Math.PI) / 180);

  const data = new Uint8Array(n * n * 4);
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const h = height[i] * T;
      // How far the cloud toward the sun stands above the sun's line, for the high sun and for the low one.
      let high = 0;
      let low = 0;
      for (const d of taps) {
        const there =
          sample(
            height,
            x + (spec.sunX * d) / cell,
            y + (spec.sunZ * d) / cell,
            n,
          ) *
            T -
          h;
        high += Math.max(0, there - d * tanHigh) / T;
        low += Math.max(0, there - d * tanLow) / T;
      }
      // Open to the sky: the cloud around it, nearer and farther, standing above it darkens it.
      const open =
        1 -
        Math.min(
          0.95,
          Math.max(0, (wide[i] - height[i]) * 2.4) +
            Math.max(0, (wider[i] - height[i]) * 1.1),
        );
      const k = i * 4;
      data[k] = toByte(height[i]);
      data[k + 1] = toByte(Math.exp(-low * 4));
      data[k + 2] = toByte(open);
      data[k + 3] = toByte(Math.exp(-high * 4));
    }
  }

  const tex = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
