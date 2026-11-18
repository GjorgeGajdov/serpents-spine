/**
 * Wisps of cloud that stream past close by. Each is a soft puff on a quad turned to face the camera, kept upright in
 * the world (it does not roll with the view). They live in a box that travels with the player: a wisp's place is
 * taken modulo the box, so when one falls behind (or drifts out of the side) it comes back in at the far end, with no
 * work on the CPU. A wisp fades in at the far end of the box and out near its sides, over the player's path and as
 * it comes close, so none pops in or fills the view.
 *
 * Units are metres in world space.
 */
export const WISPS_VERT = /* glsl */ `
attribute vec4 place;
attribute vec4 look;
uniform vec2 drift;
varying vec2 vUv;
varying vec2 vSeed;
varying float vFade;
varying vec3 vView;

void main() {
  // The wisp's place, carried by the wind, wrapped into the box round the player: across, and mostly ahead.
  vec3 at = place.xyz + vec3(drift.x, 0.0, drift.y);
  vec3 rel = at - cameraPosition;
  rel.x = mod(rel.x + WISP_SPREAD * 0.5, WISP_SPREAD) - WISP_SPREAD * 0.5;
  rel.z = mod(rel.z + WISP_AHEAD, WISP_AHEAD + WISP_BEHIND) - WISP_AHEAD;
  vec3 centre = cameraPosition + rel;

  // Face the camera but stay upright in the world, turned and stretched a little per wisp. Its axes come from the
  // direction to it and the world's up, not from the camera's own, so when the view rolls (a lean, a fall's
  // tumble) the clouds stay level and the view turns past them.
  vec3 toWisp = normalize(centre - cameraPosition);
  vec3 right = cross(toWisp, vec3(0.0, 1.0, 0.0));
  float across = length(right);
  right = across > 1e-3 ? right / across : vec3(1.0, 0.0, 0.0);
  vec3 up = cross(right, toWisp);
  float c = cos(look.y);
  float s = sin(look.y);
  vec2 corner = vec2(position.x * look.z, position.y);
  corner = vec2(corner.x * c - corner.y * s, corner.x * s + corner.y * c);
  vec3 world = centre + (right * corner.x + up * corner.y) * place.w;

  float dist = length(rel);
  float far = 1.0 - smoothstep(WISP_AHEAD * 0.7, WISP_AHEAD * 0.95, -rel.z);
  float behind = 1.0 - smoothstep(0.0, WISP_BEHIND * 0.8, rel.z);
  float near = smoothstep(WISP_NEAR, WISP_NEAR * 2.5 + place.w * 0.5, dist);
  float sides = 1.0 - smoothstep(WISP_SPREAD * 0.38, WISP_SPREAD * 0.5, abs(rel.x));
  // Keep the player's path clear: a wisp at about eye height fades as it drifts over it.
  float path = max(smoothstep(WISP_CLEAR * 0.5, WISP_CLEAR * 1.5, abs(rel.x)), 1.0 - step(-WISP_CLEAR, rel.y));
  vFade = far * behind * near * sides * path * look.w;
  vUv = position.xy + 0.5;
  vSeed = vec2(look.x, look.x * 1.618);
  vView = normalize(world - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  // A wisp that has wholly faded (out of range, behind, off to the side) draws nothing: moved off the screen, so it
  // makes no fragments to be thrown away.
  if (vFade < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const WISPS_FRAG = /* glsl */ `
uniform sampler2D noise;
uniform float opacity;
uniform vec3 sunDir;
uniform vec3 sunLight;
uniform vec3 skyLight;
uniform vec3 shadeLight;
varying vec2 vUv;
varying vec2 vSeed;
varying float vFade;
varying vec3 vView;

const float PI = 3.14159265;

float phaseHG(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  // A soft round puff, broken up by the sea's noise so no two wisps look alike.
  float n = texture2D(noise, vUv * vec2(0.5, 0.25) + vSeed).r * 0.65
    + texture2D(noise, vUv * vec2(1.4, 0.7) + vSeed * 2.0).a * 0.35;
  // Flatter underneath than on top, like a cloud resting on still air.
  float body = 1.0 - dot(p, p) - max(0.0, -p.y) * 0.35;
  float density = clamp((body * 1.2 + n - 1.08) * 2.4, 0.0, 1.0);
  float alpha = density * density * vFade * opacity;
  if (alpha < 0.003) discard;

  // Lit from the sun's side, glowing when the sun is behind it, shaded underneath.
  float mu = dot(vView, sunDir);
  float topLit = clamp(0.5 + p.y * 0.5, 0.0, 1.0);
  vec3 color = sunLight * (0.6 + phaseHG(mu, 0.55) * 1.2) * mix(0.55, 1.0, topLit)
    + mix(shadeLight, skyLight, topLit) * 1.2;
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
