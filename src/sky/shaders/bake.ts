import { ATMOSPHERE, NOISE } from "./atmosphere";

/** A triangle that covers the whole target. */
export const BAKE_VERT = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/**
 * The far sky, baked into cube maps a face (or a strip of one) at a time. Linear radiance, before exposure and tone
 * mapping. Two passes share this header:
 * - AIR_FRAG: the air alone (no sun disc: the dome draws that, sharp).
 * - CLOUD_FRAG: towers of cumulus rising out of the sea of clouds, and high streaks of cirrus. It stores the light
 *   the clouds add (rgb) and how much of the air shows through them (alpha). Kept apart from the air, the clouds
 *   can be turned slowly round the player while the air and the sun stay put.
 *
 * Local coordinates are in kilometres with the eye at the origin, y up, the run toward -z. The sea of clouds' tops
 * are just below the eye; the towers stand on them.
 */
const HEADER = /* glsl */ `
uniform int face;
uniform float size;
uniform vec3 sunDir;
uniform float sunE;
uniform float altitude;
uniform float seaTop;

${ATMOSPHERE}
${NOISE}

/** The cumulus layer, in kilometres relative to the eye: from the sea's tops up to its highest towers. */
const float CLOUD_TOP = 3.4;
/** The towers start this far out: nearer than this, the bake would show clouds that never move as you pass. */
const float CLOUD_NEAR = 5.0;
const float CLOUD_FAR = 90.0;
/** Cloud extinction per kilometre at full density, and how bright the lit cloud is drawn. */
const float CLOUD_DENSITY = 22.0;
const float CLOUD_LIGHT = 3.2;
/** The high streaks: their height above the eye, in kilometres. */
const float CIRRUS_H = 6.5;

/** The direction through this pixel of this face (the cube map's own layout, as WebGL defines it). */
vec3 faceDir(vec2 st) {
  vec2 ab = st * 2.0 - 1.0;
  float a = ab.x;
  float b = ab.y;
  if (face == 0) return vec3(1.0, -b, -a);
  if (face == 1) return vec3(-1.0, -b, a);
  if (face == 2) return vec3(a, 1.0, b);
  if (face == 3) return vec3(a, -1.0, -b);
  if (face == 4) return vec3(a, -b, 1.0);
  return vec3(-a, -b, -1.0);
}

/** The direction this pixel of this face looks along. */
vec3 pixelDir() {
  return normalize(faceDir(gl_FragCoord.xy / size));
}

/** The air along rd. Below the horizon the sea of clouds hides the ground, so the air is taken at the horizon. */
vec3 airAlong(vec3 rd) {
  vec3 eye = vec3(0.0, R_GROUND + altitude, 0.0);
  vec3 dir = normalize(vec3(rd.x, max(rd.y, 0.0) + 0.0005, rd.z));
  return skyRadiance(eye, dir, sunDir, sunE);
}
`;

/** The air alone. */
export const AIR_FRAG = /* glsl */ `
${HEADER}
void main() {
  gl_FragColor = vec4(airAlong(pixelDir()), 1.0);
}`;

/** The clouds: rgb is the light they add, alpha how much of the air behind shows through. */
export const CLOUD_FRAG = /* glsl */ `
${HEADER}

/** A great mass of cloud standing left of the sun, as in the design: centre (km) and radius (km). */
const vec2 MASS_AT = vec2(-14.0, -9.5);
const float MASS_R = 5.5;

/** Where towers stand, 0 to 1: broad banks toward the far ring, and the great mass. */
float coverage(vec2 xz) {
  float n = fbm(vec3(xz / 11.0, 3.7), 4);
  float ring = smoothstep(14.0, 45.0, length(xz));
  float mass = 1.0 - smoothstep(0.0, MASS_R, length(xz - MASS_AT));
  return clamp(smoothstep(0.44, 0.8, n + 0.14 * ring + 0.5 * mass), 0.0, 1.0);
}

/** How much of the small billows to draw: they fade with distance, where they would be smaller than a pixel. */
float detailAmount = 1.0;

/** Cloud density at p, 0 to 1 (times CLOUD_DENSITY per kilometre). detail adds the small billows. */
float density(vec3 p, bool detail) {
  float hf = (p.y - seaTop) / (CLOUD_TOP - seaTop);
  if (hf < 0.0 || hf > 1.0) return 0.0;
  float cov = coverage(p.xz);
  if (cov < 0.01) return 0.0;
  // Taller towers where the banks are thickest, standing in the sea at the bottom. Each column's top varies, and
  // even the thickest bank leaves the noise room to carve it, so the tops stay domed rather than flat.
  vec3 q = p / 1.5;
  float top = mix(0.22, 1.0, cov * cov) * (0.7 + 0.45 * fbm(vec3(p.xz / 2.2, 5.3), 2));
  float hg = smoothstep(0.0, 0.05, hf) * (1.0 - smoothstep(top * 0.45, top, hf));
  float base = 0.55 * (1.0 - worley(q)) + 0.45 * fbm(q * 1.7, 3);
  float d = clamp(remap(base * hg, 1.0 - min(cov, 0.72), 1.0, 0.0, 1.0), 0.0, 1.0);
  // Without the small billows, erode by their average so the broad shape stays the same size.
  if (d <= 0.0 || !detail || detailAmount <= 0.0) return clamp(remap(d, 0.19, 1.0, 0.0, 1.0), 0.0, 1.0);
  float det = 0.62 * (1.0 - worley(q * 4.3)) + 0.38 * (1.0 - worley(q * 9.7));
  det = mix(0.5, det, detailAmount);
  // Wisps underneath, cauliflower billows on top.
  det = mix(1.0 - det, det, smoothstep(0.1, 0.5, hf));
  return clamp(remap(d, det * 0.38, 1.0, 0.0, 1.0), 0.0, 1.0);
}

/** Sunlight inside a cloud, after passing through 'depth' of it: a few octaves of ever-softer scattering. */
float sunInCloud(float depth, float mu) {
  float sum = 0.0;
  float a = 1.0;
  float b = 1.0;
  float c = 1.0;
  for (int i = 0; i < 4; i++) {
    float phase = mix(phaseHG(mu, 0.75 * c), phaseHG(mu, -0.2 * c), 0.3);
    sum += b * exp(-depth * a) * phase;
    a *= 0.42;
    b *= 0.55;
    c *= 0.5;
  }
  return sum;
}

void main() {
  vec3 rd = pixelDir();
  vec3 eye = vec3(0.0, R_GROUND + altitude, 0.0);
  vec3 air = airAlong(rd);
  vec3 sunLight = sunE * transmittance(eye, sunDir);
  float mu = dot(rd, sunDir);

  // Light round the clouds: the sky overhead and, from below, the bright sea of clouds.
  vec3 skyAbove = skyRadiance(eye, vec3(0.0, 1.0, 0.0), sunDir, sunE);
  vec3 lightBelow = skyAbove * vec3(0.7, 0.62, 0.8) + sunLight * 0.025;
  // Once the sun is down, the clouds still catch the afterglow: the bright band of sky over where it set. It is
  // left out while the sun is up, where the sun's own light outshines it.
  float sunDown = smoothstep(1.0, -2.0, degrees(asin(sunDir.y)));
  vec3 afterglow = sunDown * skyRadiance(eye, normalize(vec3(sunDir.x, 0.04, sunDir.z)), sunDir, sunE);

  vec3 scatter = vec3(0.0);
  float trans = 1.0;

  // The towers of cumulus.
  float tEnd = CLOUD_FAR;
  if (rd.y > 1e-4) tEnd = min(tEnd, CLOUD_TOP / rd.y);
  else if (rd.y < -1e-4) tEnd = min(tEnd, seaTop / rd.y);
  float t = CLOUD_NEAR;
  for (int i = 0; i < 180; i++) {
    if (t >= tEnd || trans < 0.01) break;
    float dt = clamp(t * 0.012, 0.05, 0.6);
    vec3 p = rd * (t + dt * 0.5);
    detailAmount = 1.0 - smoothstep(14.0, 42.0, t);
    float cov = coverage(p.xz);
    if (cov < 0.01) {
      t += dt * 2.0;
      continue;
    }
    float d = density(p, true);
    if (d > 0.0) {
      // Light toward the sun through the cloud.
      float depth = 0.0;
      float ls = 0.06;
      vec3 lp = p;
      for (int j = 0; j < 6; j++) {
        lp += sunDir * ls;
        depth += density(lp, false) * ls * CLOUD_DENSITY * 0.8;
        ls *= 1.7;
      }
      float hf = clamp((p.y - seaTop) / (CLOUD_TOP - seaTop), 0.0, 1.0);
      vec3 light = sunLight * sunInCloud(depth, mu) * CLOUD_LIGHT * 4.0 * PI * 0.25
        + mix(lightBelow, skyAbove, hf) * mix(0.45, 1.0, hf) * 0.75
        + afterglow * (0.35 + 0.65 * max(0.0, dot(rd, normalize(vec3(sunDir.x, 0.0, sunDir.z))))) * 0.9;
      // Haze between the eye and the cloud.
      light = mix(light, air, 1.0 - exp(-t / 34.0));
      float through = exp(-d * CLOUD_DENSITY * dt);
      scatter += trans * light * (1.0 - through);
      trans *= through;
    }
    t += dt;
  }

  // The high streaks, lit pink and gold from below by the low sun; they are behind the towers.
  if (rd.y > 0.015) {
    float tc = CIRRUS_H / rd.y;
    vec2 uv = (rd * tc).xz;
    vec2 su = vec2(uv.x * 0.8 + uv.y * 0.6, -uv.x * 0.6 + uv.y * 0.8);
    float n = fbm(vec3(su.x / 9.0, su.y / 2.6, 1.3), 5);
    float streak = smoothstep(0.5, 0.82, n) * smoothstep(140.0, 30.0, tc) * 0.75;
    vec3 lit = sunLight * (0.08 + phaseHG(mu, 0.6) * 0.6) + skyAbove * 0.7;
    lit = mix(lit, air, 1.0 - exp(-tc / 70.0));
    scatter += trans * lit * streak;
    trans *= 1.0 - streak;
  }

  gl_FragColor = vec4(scatter, trans);
}`;
