/**
 * The sky dome, drawn behind everything each frame (last, but at the far end of the depth range, so it only shades what
 * nothing is in front of). Above the horizon it shows the baked sky: the air, with the
 * baked clouds over it turned slowly round the player (the drift) and lit between their start and dusk bakes as
 * the sun sinks, and the sun drawn here so it stays sharp. Below, it marches each view ray into the sea of clouds (a
 * height field in a slab under the run, read from a cloud map made once at start-up, with small puffs added here),
 * lights the first puff it meets with the low sun, and fades it into the baked haze with distance. (SEA_STYLE 0 is the
 * older sea, whose billows are lit here too, with no map.)
 *
 * Units are metres in world space; the camera's position comes from three.js (cameraPosition).
 */
export const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 world = vec4(cameraPosition + position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  // At the far end of the depth range: drawn last, only where nothing nearer is, so the sea is never marched under
  // the serpent, the hands or the rings (early depth testing skips those pixels).
  gl_Position.z = gl_Position.w * 0.99999;
}`;

export const DOME_FRAG = /* glsl */ `
uniform samplerCube airMap;
/** The clouds lit for the start of the run and for its end (dusk), and how far between them the sun is now. */
uniform samplerCube cloudStart;
uniform samplerCube cloudEnd;
uniform float cloudBlend;
/** How many steps a ray is marched through the sea of clouds (at most SEA_STEPS, the loop's bound). */
uniform int seaSteps;
/** The sea's shadow samples (5 is full), and whether its finest layer of billows is read (1.0) or left out (0.0). */
uniform int seaShadowTaps;
uniform float seaFine;
/** The sunlight now over the sunlight the start's clouds were lit by, colour by colour: it dims and reddens them. */
uniform vec3 startSunScale;
uniform sampler2D seaNoise;
/** The baked, lit cumulus map the puff style reads (see seaPuff.ts). */
uniform sampler2D seaPuff;
uniform vec3 sunDir;
/** The bare sunlight (for the disc and its glare). */
uniform vec3 sunRadiance;
/** The far clouds' drift: the cosine and sine of how far they have turned. */
uniform vec2 cloudTurn;
uniform vec2 wind;
uniform float pixelAngle;
uniform vec3 sunLight;
uniform vec3 skyLight;
uniform vec3 shadeLight;
varying vec3 vDir;

const float PI = 3.14159265;
/** The sun's apparent radius, in radians (larger than the real sun, as a camera sees it at dawn). */
const float SUN_RADIUS = 0.011;

/**
 * The far sky along dir: the air, the drifting clouds over it, and the sun's glare, with its disc if withDisc (the
 * haze over the sea of clouds leaves the disc out: the sea hides a sun that has gone below its horizon).
 */
vec3 skyColor(vec3 dir, bool withDisc) {
  vec3 turned = vec3(dir.x * cloudTurn.x + dir.z * cloudTurn.y, dir.y, -dir.x * cloudTurn.y + dir.z * cloudTurn.x);
  vec4 start = textureCube(cloudStart, turned);
  // The dusk clouds are read only once they are blended in.
  vec4 end = cloudBlend > 0.0 ? textureCube(cloudEnd, turned) : start;
  // Dusk's light on the clouds, a little greyed: rose and mauve rather than a flat red.
  end.rgb = mix(vec3(dot(end.rgb, vec3(0.2126, 0.7152, 0.0722))), end.rgb, DUSK_CLOUD_SATURATION);
  vec4 clouds = vec4(start.rgb * startSunScale * (1.0 - cloudBlend) + end.rgb * cloudBlend, mix(start.a, end.a, cloudBlend));
  vec3 color = textureCube(airMap, dir).rgb * clouds.a + clouds.rgb;
  float ang = acos(clamp(dot(dir, sunDir), -1.0, 1.0));
  // The disc, dimmed toward its edge and hidden by cloud.
  float disc = withDisc ? smoothstep(SUN_RADIUS, SUN_RADIUS * 0.8, ang) : 0.0;
  float limb = 0.55 + 0.45 * sqrt(max(0.0, 1.0 - ang / SUN_RADIUS));
  color += sunRadiance * disc * limb * 60.0 * clouds.a;
  // Glare: the sun's light spread by the air and the lens, partly over the clouds too.
  float glare = 2.5 * exp(-ang * 55.0) + 0.3 * exp(-ang * 11.0) + 0.04 * exp(-ang * 3.0);
  return color + sunRadiance * glare * (0.35 + 0.65 * clouds.a);
}

float phaseHG(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}

/** One channel of the sea's noise at this scale (metres a tile), blurred to suit the size of a pixel there. */
float layer(vec2 p, float scale, float footprint, int channel) {
  float lod = max(0.0, log2(footprint * 256.0 / scale));
  vec4 n = textureLod(seaNoise, p / scale, lod);
  return channel == 0 ? n.r : channel == 1 ? n.g : channel == 2 ? n.b : n.a;
}

/** The height of the billows at p, 0 (the bottom of the slab) to 1 (its top), blurred to no sharper than SEA_SOFTNESS. */
float seaHeight(vec2 p, float footprint) {
#if SEA_STYLE == 3
  footprint = max(footprint, SEA_SOFTNESS);
  // Blurred a little more with distance than the pixel needs, so far edges do not stair-step.
  float base = textureLod(seaPuff, (p + wind) / PUFF_TILE, max(0.0, log2(footprint * 1.6 / PUFF_TILE * PUFF_SIZE))).r;
  // The cauliflower: small domes riding on the baked puffs, only where there is cloud, finer detail on top.
  vec2 q = p + wind;
  // The map repeats every PUFF_TILE metres: a slow swell of the cover, on a period that does not divide it, keeps the
  // same puffs from standing in a row.
  base *= 0.72 + 0.56 * layer(q, 9300.0, footprint, 0);
  float cauli = (layer(q, 900.0, footprint, 2) - 0.5) * 0.14 + (layer(q, 320.0, footprint, 2) - 0.5) * 0.07 + (seaFine > 0.5 ? layer(q, 300.0, footprint, 3) - 0.5 : 0.0) * 0.03;
  // The deck between puffs sits a little above the slab's bottom, so a ray always finds it; the puffs stop short
  // of the slab's top, so the cauliflower on them is not cut flat.
  return clamp(0.05 + base * 0.7 + cauli * SEA_DETAIL * (0.35 + 0.65 * smoothstep(0.02, 0.3, base)), 0.03, 1.0);
#endif
  p += wind;
  footprint = max(footprint, SEA_SOFTNESS);
  float bank = layer(p, SEA_BANK, footprint, 0);
  float billow = layer(p, SEA_BILLOW, footprint, 1);
  float small = layer(p, SEA_BILLOW * 0.29, footprint, 2);
  // Left out on weaker levels: its fetch is skipped, and it counts as the middle of its range, which adds nothing.
  float fine = seaFine > 0.5 ? layer(p, SEA_BILLOW * 0.083, footprint, 3) : 0.5;
  float cover = smoothstep(0.28, 0.72, bank);
  // The small and fine billowing scaled by SEA_DETAIL, about its middle, so the sea's mean height stays the same.
  float h = cover * 0.42 + billow * 0.5 + ((small - 0.5) * 0.2 + (fine - 0.5) * 0.03) * SEA_DETAIL - 0.055;
  return clamp(h, 0.0, 1.0);
}

/**
 * The sea's shadow: how much light the billows between p and the sun let through, 0 (none) to 1. Taps at growing
 * distances along the sun's ray, each against the sea's height there.
 */
float seaShadow(vec3 p, float footprint, float bottom) {
  float occluded = 0.0;
  float s = 50.0;
  for (int i = 0; i < 5; i++) {
    if (i >= seaShadowTaps) break;
    vec3 q = p + sunDir * s;
    float above = (bottom + seaHeight(q.xz, footprint + s * 0.02) * SEA_THICKNESS) - q.y;
    occluded += max(0.0, above) / SEA_THICKNESS;
    s *= 2.0;
  }
  return exp(-occluded * 5.0 * SEA_SHADOW);
}

/** The billow's up-direction at p, from a softened copy of the field. */
vec3 seaNormal(vec2 p, float footprint) {
  float soft = (footprint * SEA_NORMAL_REACH + SEA_SOFTNESS * 2.0) * SEA_NORMAL_SOFT;
  float e = max(SEA_SOFTNESS, footprint * SEA_NORMAL_REACH) * SEA_NORMAL_SOFT;
  float hc = seaHeight(p, soft);
  float hx = seaHeight(p + vec2(e, 0.0), soft);
  float hz = seaHeight(p + vec2(0.0, e), soft);
  return normalize(vec3(-(hx - hc) * SEA_THICKNESS / e, 1.0, -(hz - hc) * SEA_THICKNESS / e));
}

void main() {
  vec3 dir = normalize(vDir);
  // The sky itself, unless the sea hides it: a pixel that marches the sea never needs it.
  vec3 color = vec3(0.0);
  bool marched = false;

  if (dir.y < -1e-4) {
    float top = SEA_TOP;
    float bottom = SEA_TOP - SEA_THICKNESS;
    float t0 = (top - cameraPosition.y) / dir.y;
    float t1 = min((bottom - cameraPosition.y) / dir.y, t0 + SEA_REACH);
    if (t0 < SEA_FAR) {
      marched = true;
      // A pixel spans more of the sea the farther it is and the more it grazes.
      float grazing = 1.0 / max(sqrt(-dir.y), 0.12);
      float dt = (t1 - t0) / float(seaSteps);
      float t = t0;
      float prevT = t0;
      float prevGap = top - cameraPosition.y;
      bool hit = false;
      float h = 0.0;
      for (int i = 0; i < SEA_STEPS; i++) {
        if (i >= seaSteps) break;
        vec3 p = cameraPosition + dir * t;
        h = seaHeight(p.xz, t * pixelAngle * grazing);
        float gap = p.y - (bottom + h * SEA_THICKNESS);
        if (gap < 0.0) {
          // Between the last step above the billow and this one inside it: home in on the surface.
          float lo = prevT;
          float hi = t;
          float gLo = prevGap;
          float gHi = gap;
          for (int k = 0; k < 4; k++) {
            float mid = lo + (hi - lo) * gLo / (gLo - gHi);
            vec3 q = cameraPosition + dir * mid;
            float g = q.y - (bottom + seaHeight(q.xz, mid * pixelAngle * grazing) * SEA_THICKNESS);
            if (g < 0.0) {
              hi = mid;
              gHi = g;
            } else {
              lo = mid;
              gLo = g;
            }
          }
          t = lo + (hi - lo) * gLo / (gLo - gHi);
          hit = true;
          break;
        }
        prevT = t;
        prevGap = gap;
        t += dt;
      }

      vec3 sea;
      if (hit) {
        vec3 p = cameraPosition + dir * t;
        float footprint = t * pixelAngle * grazing;
        h = seaHeight(p.xz, footprint);
        // The billow's slope, from a softened copy of the field and over a width that grows with distance, so
        // the light on it stays smooth instead of fizzing at every pixel.
        vec3 n = seaNormal(p.xz, footprint);
        // Shadow: does the sea rise between here and the sun?
#if SEA_STYLE == 3
        // Lit once, in the baked map: the sun on the slope and its shadow, and how open to the sky.
        vec4 baked = textureLod(seaPuff, (p.xz + wind) / PUFF_TILE, max(0.0, log2(max(footprint, SEA_SOFTNESS) * 1.6 / PUFF_TILE * PUFF_SIZE)));
        // The sun's shadow: the start's, shortening to the long low-sun one as the sun sinks.
        float lowSun = clamp((SEA_SUN_HIGH - sunDir.y) / (SEA_SUN_HIGH - SEA_SUN_LOW + 1e-5), 0.0, 1.0);
        float shadow = mix(baked.a, baked.g, lowSun);
        float mu = dot(dir, sunDir);
        float rim = pow(1.0 - clamp(dot(n, -dir), 0.0, 1.0), 3.0) * 0.5;
        // The sky's light by how far each bump faces up: gentle or steeper, so the bumps show in the
        // flat white of the side the sun does not reach.
        float upward = mix(n.y * 0.5 + 0.5, smoothstep(0.72, 1.0, n.y), SEA_SKY_CONTRAST);
        vec3 ambient = mix(shadeLight, skyLight, upward) * mix(SEA_AO, 1.0, baked.b);
        if (SEA_CREASE > 0.0) {
          // Optional: small puffs darken in their own creases and brighten on their tops against a wider blur of the
          // same sea, so the side turned from the sun (lit by the sky alone) is bumpy, not a smooth pale plain.
          float wide = seaHeight(p.xz, footprint * 8.0 + 60.0);
          float crease = clamp(0.8 + (h - wide) * SEA_THICKNESS / 30.0, 0.5, 1.2);
          ambient *= mix(1.0, crease, SEA_CREASE);
        }
        float wrap = clamp((dot(n, sunDir) + 0.12) / 1.12, 0.0, 1.0);
        sea = sunLight * (wrap * 1.6 + rim * phaseHG(mu, 0.55) * 3.0) * shadow + ambient;
#else
        float shadow = seaShadow(p, footprint, bottom);

        float wrap = clamp((dot(n, sunDir) + 0.12) / 1.12, 0.0, 1.0);
        float mu = dot(dir, sunDir);
        // Light through the thin edges of billows when looking toward the sun.
        float rim = pow(1.0 - clamp(dot(n, -dir), 0.0, 1.0), 3.0) * 0.5;
        vec3 ambient = mix(shadeLight, skyLight, n.y * 0.5 + 0.5) * mix(SEA_AO, 1.0, h);
        sea = sunLight * (wrap * 1.6 + rim * phaseHG(mu, 0.55) * 3.0) * shadow + ambient;
#endif
        // Deep in the valleys the cloud is dim and blue.
#if SEA_STYLE == 3
        // The deck between the puffs: a deep blue-grey, not a pale plain.
        sea = mix(sea, shadeLight * 1.6, (1.0 - smoothstep(0.0, 0.38, h)) * SEA_FLOOR);
#else
        sea = mix(sea, shadeLight, (1.0 - h) * SEA_FLOOR);
#endif
      } else {
        // A gap in the sea: soft blue depths below.
        t = t1;
        sea = mix(shadeLight, skyLight, 0.5);
      }
#if SEA_STYLE == 3
      sea *= mix(SEA_TINT, SEA_TINT_END, cloudBlend);
#else
      sea *= SEA_TINT;
#endif

      // Haze: far billows fade into the baked air (sampled no lower than the horizon's band).
      vec3 hazeDir = normalize(vec3(dir.x, max(dir.y, -0.03), dir.z));
      vec3 haze = skyColor(hazeDir, false);
      float fade = 1.0 - (1.0 - SEA_MIST) * exp(-t / SEA_HAZE);
      color = mix(sea, haze, fade);
    }
  }

  if (!marched) color = skyColor(dir, true);

  // The horizon's mist: the far clouds' feet and the edge of the sea sink into the haze the sea fades into.
  // Above it, a broader, gentler haze: the farther, lower clouds paler and softer, as distance does.
  float mistAt = 1.0 - smoothstep(0.0, HORIZON_MIST, abs(dir.y));
  float hazeAt = dir.y > 0.0 ? 1.0 - smoothstep(0.0, HORIZON_HAZE, dir.y) : 0.0;
  if (mistAt > 0.0 || hazeAt > 0.0) {
    vec3 mist = skyColor(normalize(vec3(dir.x, -0.03, dir.z)), false);
    color = mix(color, mist, hazeAt * hazeAt * HORIZON_HAZE_AMOUNT);
    color = mix(color, mist, mistAt * mistAt * HORIZON_MIST_AMOUNT);
  }

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // A touch of noise so the long dawn gradients do not band.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(41.31, 289.71))) * 13758.5453);
  gl_FragColor.rgb += (grain - 0.5) / 255.0;
}`;
