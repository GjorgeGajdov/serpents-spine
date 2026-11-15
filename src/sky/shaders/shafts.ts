/**
 * The sun's shafts, as a camera sees them: light streaming from the sun through the gaps in the clouds and past
 * anything solid in front of it. Three passes, the first two at a quarter of the screen's size:
 * 1. MASK: how much of the sun's glow each pixel sees: the glow round the sun, hidden by the clouds (and, drawn
 *    over it in black, by the world).
 * 2. BLUR: each pixel gathers the mask along the line toward the sun on screen, fading as it goes, which smears
 *    the bright gaps into beams.
 * 3. COMPOSITE: the beams are added to the finished frame.
 */

/** A triangle that covers the screen, with the view direction through each pixel in world space. */
export const SHAFT_VERT = /* glsl */ `
uniform mat4 viewToWorld;
uniform mat4 clipToView;
varying vec2 vUv;
varying vec3 vDir;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vec4 view = clipToView * vec4(position.xy, 1.0, 1.0);
  vDir = (viewToWorld * vec4(view.xyz / view.w, 0.0)).xyz;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** A triangle that covers the screen, for the passes that only need the screen position. */
export const FLAT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const MASK_FRAG = /* glsl */ `
uniform samplerCube cloudMap;
uniform vec2 cloudTurn;
uniform vec3 sunDir;
uniform float time;
varying vec3 vDir;

/**
 * Uneven strips of light round the sun, 0.25 to 1: the haze and the cloud too thin or far to draw break the glow
 * up like this, and the blur draws each strip out into a beam. They turn very slowly.
 */
float strips(vec3 dir) {
  vec3 side = normalize(cross(sunDir, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(side, sunDir);
  float a = atan(dot(dir, up), dot(dir, side)) + time * 0.004;
  float s = 0.5 + 0.22 * sin(a * 7.0 + 1.3) + 0.16 * sin(a * 13.0 + 4.1) + 0.12 * sin(a * 29.0 + 0.7)
    + 0.08 * sin(a * 53.0 + 2.9);
  return mix(0.25, 1.0, smoothstep(0.35, 0.85, s));
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 turned = vec3(dir.x * cloudTurn.x + dir.z * cloudTurn.y, dir.y, -dir.x * cloudTurn.y + dir.z * cloudTurn.x);
  float clear = textureCube(cloudMap, turned).a;
  float ang = acos(clamp(dot(dir, sunDir), -1.0, 1.0));
  // Bright at the sun, a wide soft glow round it; the sea of clouds below the horizon hides it.
  float glow = exp(-ang * 16.0) + 0.15 * exp(-ang * 4.0);
  gl_FragColor = vec4(vec3(clear * glow * strips(dir) * smoothstep(-0.005, 0.02, dir.y)), 1.0);
}`;

export const BLUR_FRAG = /* glsl */ `
uniform sampler2D mask;
uniform vec2 sunUv;
varying vec2 vUv;
const int SAMPLES = 48;
/** How far toward the sun each pixel gathers (1 is all the way), and how fast the beam fades along it. */
const float REACH = 0.9;
const float DECAY = 0.965;
void main() {
  vec2 stride = (vUv - sunUv) * (REACH / float(SAMPLES));
  vec2 uv = vUv;
  float weight = 1.0;
  float sum = 0.0;
  float total = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    uv -= stride;
    sum += texture2D(mask, uv).r * weight;
    total += weight;
    weight *= DECAY;
  }
  gl_FragColor = vec4(vec3(sum / total), 1.0);
}`;

export const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D shafts;
uniform vec3 tint;
uniform float strength;
varying vec2 vUv;
void main() {
  // Added light, on the finished (tone-mapped) frame.
  gl_FragColor = vec4(tint * texture2D(shafts, vUv).r * strength, 1.0);
}`;
