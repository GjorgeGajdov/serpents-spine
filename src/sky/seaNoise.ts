import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  UnsignedByteType,
} from "three";

/** The texture's edge in pixels. It tiles, so the sea repeats it at several scales without a seam. */
const SIZE = 256;

/** A small seeded random generator, so the sea looks the same on every load. */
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

/** Smooth gradient noise that repeats every `period` cells, as a function of x, y in cells. */
function perlin(
  period: number,
  seed: number,
): (x: number, y: number) => number {
  const rand = random(seed);
  const gx = new Float32Array(period * period);
  const gy = new Float32Array(period * period);
  for (let i = 0; i < period * period; i++) {
    const a = rand() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const dot = (ix: number, iy: number, dx: number, dy: number) => {
    const k =
      (((iy % period) + period) % period) * period +
      (((ix % period) + period) % period);
    return gx[k] * dx + gy[k] * dy;
  };
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fade(fx);
    const v = fade(fy);
    const a = dot(ix, iy, fx, fy);
    const b = dot(ix + 1, iy, fx - 1, fy);
    const c = dot(ix, iy + 1, fx, fy - 1);
    const d = dot(ix + 1, iy + 1, fx - 1, fy - 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

/**
 * Round domes, one to a cell, that repeat every `cells` cells: the distance to the nearest point, turned into the
 * height of a dome over it. Overlapping octaves of these read as the cauliflower tops of cumulus.
 */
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
    const d = Math.min(1, Math.sqrt(best) / 0.85);
    return Math.sqrt(1 - d * d);
  };
}

/**
 * The sea of clouds' noise, four kinds in one texture, each read at its own scale by the sky's shader:
 * - red: broad banks (gradient noise in octaves),
 * - green: billows (domes, 6 to a tile),
 * - blue: smaller billows (domes, 13 to a tile, with a little of the green's octave blended in),
 * - alpha: fine detail (gradient noise in octaves).
 */
export function seaNoiseTexture(): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const bank = [perlin(3, 11), perlin(6, 12), perlin(12, 13), perlin(24, 14)];
  const billow = domes(6, 21);
  const small = domes(13, 22);
  const smaller = domes(26, 23);
  const fine = [perlin(8, 31), perlin(16, 32), perlin(32, 33)];
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      let b = 0;
      let amp = 0.5;
      for (let i = 0; i < bank.length; i++) {
        b += bank[i](u * 3 * 2 ** i, v * 3 * 2 ** i) * amp;
        amp *= 0.5;
      }
      let f = 0;
      amp = 0.5;
      for (let i = 0; i < fine.length; i++) {
        f += fine[i](u * 8 * 2 ** i, v * 8 * 2 ** i) * amp;
        amp *= 0.5;
      }
      const k = (y * SIZE + x) * 4;
      data[k] = toByte(b * 0.9 + 0.5);
      data[k + 1] = toByte(billow(u * 6, v * 6));
      data[k + 2] = toByte(
        small(u * 13, v * 13) * 0.7 + smaller(u * 26, v * 26) * 0.3,
      );
      data[k + 3] = toByte(f * 0.9 + 0.5);
    }
  }

  const tex = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
