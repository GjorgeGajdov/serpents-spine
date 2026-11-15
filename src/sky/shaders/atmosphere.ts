import {
  MIE_EXTINCT,
  MIE_G,
  MIE_H,
  MIE_SCATTER,
  OZONE,
  RAYLEIGH,
  RAYLEIGH_H,
  R_GROUND,
  R_TOP,
} from "../air";

/** GLSL for a number, always with a decimal point or an exponent. */
const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const v3 = (v: readonly number[]) => `vec3(${v.map(f).join(", ")})`;

/**
 * The air: single scattering through a planet's atmosphere (Rayleigh for the blue, Mie for the haze, ozone for the
 * violet at dawn), with a cheap allowance for light scattered more than once. Distances are in kilometres.
 *
 * Coordinates: the planet's centre is the origin, so a point `h` kilometres up is `(0, R_GROUND + h, 0)`.
 */
export const ATMOSPHERE = /* glsl */ `
const float PI = 3.14159265;
const float R_GROUND = ${f(R_GROUND)};
const float R_TOP = ${f(R_TOP)};
const vec3 RAYLEIGH = ${v3(RAYLEIGH)};
const float RAYLEIGH_H = ${f(RAYLEIGH_H)};
const float MIE_SCATTER = ${f(MIE_SCATTER)};
const float MIE_EXTINCT = ${f(MIE_EXTINCT)};
const float MIE_H = ${f(MIE_H)};
const float MIE_G = ${f(MIE_G)};
const vec3 OZONE = ${v3(OZONE)};

/** Near and far distances where a ray meets a sphere round the planet's centre; far < 0 when it misses. */
vec2 raySphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float d = b * b - c;
  if (d < 0.0) return vec2(-1.0);
  d = sqrt(d);
  return vec2(-b - d, -b + d);
}

/** How much light the air takes out per kilometre at height h. */
vec3 extinctionAt(float h) {
  float ozone = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  return RAYLEIGH * exp(-h / RAYLEIGH_H) + MIE_EXTINCT * exp(-h / MIE_H) + OZONE * ozone;
}

/** How much of the light from far along rd reaches p (planet coordinates). */
vec3 transmittance(vec3 p, vec3 rd) {
  if (raySphere(p, rd, R_GROUND).x > 0.0) return vec3(0.0);
  float len = raySphere(p, rd, R_TOP).y;
  float ds = len / 16.0;
  vec3 depth = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    vec3 q = p + rd * (float(i) + 0.5) * ds;
    depth += extinctionAt(length(q) - R_GROUND) * ds;
  }
  return exp(-depth);
}

float phaseRayleigh(float mu) {
  return 3.0 / (16.0 * PI) * (1.0 + mu * mu);
}

/** Henyey-Greenstein: how much light turns from the sun toward the eye; g > 0 scatters forward. */
float phaseHG(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}

/** The light the air sends toward p along -rd, for the sun at sunDir with irradiance sunE. */
vec3 skyRadiance(vec3 p, vec3 rd, vec3 sunDir, float sunE) {
  float tMax = raySphere(p, rd, R_TOP).y;
  float g = raySphere(p, rd, R_GROUND).x;
  if (g > 0.0) tMax = g;
  float mu = dot(rd, sunDir);
  float pr = phaseRayleigh(mu);
  float pm = phaseHG(mu, MIE_G);
  vec3 sum = vec3(0.0);
  vec3 depth = vec3(0.0);
  float tPrev = 0.0;
  const int STEPS = 32;
  for (int i = 0; i < STEPS; i++) {
    // Steps bunch up near the eye, where the air is thickest.
    float f = (float(i) + 0.5) / float(STEPS);
    float t = tMax * f * f;
    float dt = t - tPrev;
    tPrev = t;
    vec3 q = p + rd * t;
    float h = length(q) - R_GROUND;
    vec3 ray = RAYLEIGH * exp(-h / RAYLEIGH_H);
    float mie = MIE_SCATTER * exp(-h / MIE_H);
    depth += extinctionAt(h) * dt;
    vec3 sunT = transmittance(q, sunDir);
    vec3 viewT = exp(-depth);
    // Single scattering, plus a little light that has bounced more than once (it keeps dawn shadows from going black).
    vec3 single = (ray * pr + mie * pm) * sunT;
    vec3 multi = (ray + mie) * (sunT * 0.05 + 0.006);
    sum += viewT * (single + multi) * dt;
  }
  return sum * sunE;
}
`;

/** Hashes and noise for the clouds: gradient noise and Worley (cell) noise in 2D and 3D. */
export const NOISE = /* glsl */ `
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

/** Gradient noise, about -0.7 to 0.7. */
float gnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash33(i) * 2.0 - 1.0, f);
  float b = dot(hash33(i + vec3(1, 0, 0)) * 2.0 - 1.0, f - vec3(1, 0, 0));
  float c = dot(hash33(i + vec3(0, 1, 0)) * 2.0 - 1.0, f - vec3(0, 1, 0));
  float d = dot(hash33(i + vec3(1, 1, 0)) * 2.0 - 1.0, f - vec3(1, 1, 0));
  float e = dot(hash33(i + vec3(0, 0, 1)) * 2.0 - 1.0, f - vec3(0, 0, 1));
  float g = dot(hash33(i + vec3(1, 0, 1)) * 2.0 - 1.0, f - vec3(1, 0, 1));
  float h = dot(hash33(i + vec3(0, 1, 1)) * 2.0 - 1.0, f - vec3(0, 1, 1));
  float k = dot(hash33(i + vec3(1, 1, 1)) * 2.0 - 1.0, f - vec3(1, 1, 1));
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, g, u.x), mix(h, k, u.x), u.y), u.z);
}

/** Gradient noise in octaves, 0 to 1. */
float fbm(vec3 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    sum += gnoise(p) * amp;
    norm += amp;
    amp *= 0.5;
    p = p * 2.03 + vec3(17.1, 31.7, 7.3);
  }
  return clamp(sum / norm * 0.75 + 0.5, 0.0, 1.0);
}

/** Distance to the nearest of a scatter of points, one per cell: round cells, like billows. */
float worley(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d = 1.0;
  for (int z = -1; z <= 1; z++)
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec3 o = vec3(float(x), float(y), float(z));
        vec3 r = o + hash33(i + o) - f;
        d = min(d, dot(r, r));
      }
  return sqrt(d);
}

float remap(float v, float lo, float hi, float a, float b) {
  return a + (v - lo) / (hi - lo) * (b - a);
}
`;
