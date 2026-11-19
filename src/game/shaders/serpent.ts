/**
 * The serpent's body, bent to its path on the GPU. Added to the segment's own (glTF) material, so the model keeps
 * its baked colour, roughness and normal map and is lit like anything else.
 *
 * The segment is built straight, along -z from 0 to -length. Instance i stands for the stretch of the path from
 * (serpentFirst + i) * length onward: each vertex is placed at its distance along the path, out from the path's
 * centre line by its own x (right) and y (up). The path itself must match serpentPath in Serpent.ts.
 */

/** Uniforms and helpers, for both shaders. */
const COMMON = /* glsl */ `
uniform float serpentFirst;
uniform float serpentLength;
/** Metres the stones are slid back along the path (0 in play; the dev tools use it to make a looping picture of a run). */
uniform float serpentScroll;
/** Sway: amplitude, wave number; wiggle: amplitude, wave number. */
uniform vec4 serpentSway;
/** Rise: amplitude, wave number; the second, shorter rise: amplitude, wave number. */
uniform vec4 serpentRise;
/** The way to the head: where the last curve starts (metres along), its radius, its turn (radians), its climb. */
uniform vec4 serpentEnd;
/** Over how many metres before the last curve the winding dies away. */
uniform float serpentCalm;
varying vec3 vSerpentWorld;
varying float vSerpentS;
`;

export const SERPENT_VERT_HEAD = /* glsl */ `
${COMMON}
vec3 serpentPath(float s) {
  float start = serpentEnd.x;
  float calm = 1.0 - smoothstep(start - serpentCalm, start, s);
  float x = serpentSway.x * sin(s * serpentSway.y + 1.3) + serpentSway.z * sin(s * serpentSway.w + 0.4);
  float y = serpentRise.x * sin(s * serpentRise.y) + serpentRise.z * sin(s * serpentRise.w + 2.0);
  if (s <= start) return vec3(x * calm, y * calm, -s);
  // The last curve, to the left, climbing; then straight on to the head.
  float radius = serpentEnd.y;
  float turn = serpentEnd.z;
  float arc = radius * turn;
  float u = s - start;
  float a = min(u, arc) / radius;
  vec3 p = vec3(radius * (cos(a) - 1.0), 0.0, -start - radius * sin(a));
  p += max(u - arc, 0.0) * vec3(-sin(turn), 0.0, -cos(turn));
  p.y = serpentEnd.w * smoothstep(0.0, arc, u);
  return p;
}
`;

/** Replaces <beginnormal_vertex>: the path's frame at this vertex, and its normal turned into it. */
export const SERPENT_FRAME = /* glsl */ `
float serpentSTrue = (serpentFirst + float(gl_InstanceID)) * serpentLength - position.z;
// Where this vertex is placed: the stones slid back along the same path (the path itself does not move).
float serpentS = serpentSTrue - serpentScroll;
vec3 serpentCentre = serpentPath(serpentS);
vec3 serpentForward = normalize(serpentPath(serpentS + 0.5) - serpentPath(serpentS - 0.5));
// Level across: the back never tips sideways.
vec3 serpentRight = normalize(cross(serpentForward, vec3(0.0, 1.0, 0.0)));
vec3 serpentUp = cross(serpentRight, serpentForward);
// The segment's -z runs forward along the path.
vec3 objectNormal = serpentRight * normal.x + serpentUp * normal.y - serpentForward * normal.z;
`;

/** Replaces <begin_vertex>. */
export const SERPENT_PLACE = /* glsl */ `
vec3 transformed = serpentCentre + serpentRight * position.x + serpentUp * position.y;
vSerpentWorld = transformed;
// Its place along the path as if nothing had slid: the gaps, the fade and the hand-over stay where they are.
vSerpentS = serpentSTrue;
`;

/** After <begin_vertex>, for the head (placed, not bent): where it is in the world, and how far along it is. */
export const HEAD_PLACE = /* glsl */ `
vSerpentWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vSerpentS = serpentHeadAt - transformed.z;
`;

/**
 * After <begin_vertex>, for the obstacles (each instance placed by its own matrix, not bent): where it is in the
 * world, and how far along the path (the instance's own place along it, plus the model's -z, which runs along it).
 */
export const OBSTACLE_PLACE = /* glsl */ `
vSerpentWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
vSerpentS = obstacleAt - transformed.z;
`;

/**
 * At the start of the body's fragment shader:
 * - Cut it away in the gaps (each a start along the path, and one length for all), where the statue has broken. The
 *   broken faces are models of their own (Obstacles).
 * - Hand over between the near version (real stones) and the far one (flat, the paving baked on): over a band ahead
 *   of the player (serpentHandOver x to y metres), the near version dissolves out and the far one in, pixel by pixel,
 *   in the same fine pattern turned about (z is 0 for the near version, 1 for the far), so each pixel shows exactly
 *   one of them and the road turns to stone gradually rather than at a line.
 */
export const SERPENT_BODY_FRAG = (slots: number) => /* glsl */ `
uniform float serpentGaps[${slots}];
uniform float serpentGapLength;
uniform vec3 serpentHandOver;
void main() {
  for (int i = 0; i < ${slots}; i++) {
    float g = serpentGaps[i];
    if (vSerpentS > g && vSerpentS < g + serpentGapLength) discard;
  }
  {
    float over = smoothstep(serpentHandOver.x, serpentHandOver.y, vSerpentS - serpentPlayer);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (serpentHandOver.z < 0.5 ? over > grain : over <= grain) discard;
  }
`;

export const SERPENT_FRAG_HEAD = /* glsl */ `
${COMMON}
uniform samplerCube serpentAir;
uniform float serpentPlayer;
uniform float serpentBehind;
uniform vec2 serpentFade;
uniform float serpentHaze;
uniform float serpentMask;
`;

/**
 * After <opaque_fragment>: the air between the eye and the body (its colour is the baked air the same way). The
 * far end of the drawn body dissolves, pixel by pixel in a fine even pattern, so whatever is behind it (the sky or
 * the sea of clouds) shows through. In the sun's shafts' mask, the body is just black.
 */
export const SERPENT_HAZE_FRAG = /* glsl */ `
{
  float dissolve = smoothstep(serpentFade.x, serpentFade.y, vSerpentS - serpentPlayer);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (dissolve > grain || vSerpentS - serpentPlayer < -serpentBehind) discard;
  vec3 toFrag = vSerpentWorld - cameraPosition;
  vec3 hazeDir = normalize(vec3(toFrag.x, max(toFrag.y, 0.0) + 0.001 * length(toFrag), toFrag.z));
  float haze = 1.0 - exp(-length(toFrag) / serpentHaze);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, textureCube(serpentAir, hazeDir).rgb, haze);
  if (serpentMask > 0.5) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
}
`;
