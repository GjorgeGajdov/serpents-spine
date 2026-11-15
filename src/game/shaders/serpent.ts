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
uniform float serpentTime;
/** Sway: amplitude, wave number; wiggle: amplitude, wave number. */
uniform vec4 serpentSway;
/** Sway and wiggle: phase speeds (radians a second). */
uniform vec2 serpentSlither;
/** Rise: amplitude, wave number, phase speed (radians a second); and the second, shorter rise. */
uniform vec3 serpentRise;
uniform vec3 serpentRise2;
/** How strongly it all moves (calm at the tail, wild at the head). */
uniform float serpentMotion;
/** Lean into the turns: radians a unit of bend, and the most. */
uniform vec2 serpentBank;
varying vec3 vSerpentWorld;
varying float vSerpentS;
`;

export const SERPENT_VERT_HEAD = /* glsl */ `
${COMMON}
/** How sharply the path bends sideways at s (its sideways curvature, 1/metres; negative bends left). */
float serpentBend(float s) {
  return -serpentMotion * (
    serpentSway.x * serpentSway.y * serpentSway.y * sin(s * serpentSway.y + serpentTime * serpentSlither.x + 1.3)
    + serpentSway.z * serpentSway.w * serpentSway.w * sin(s * serpentSway.w + serpentTime * serpentSlither.y + 0.4));
}

vec3 serpentPath(float s) {
  float x = serpentSway.x * sin(s * serpentSway.y + serpentTime * serpentSlither.x + 1.3)
    + serpentSway.z * sin(s * serpentSway.w + serpentTime * serpentSlither.y + 0.4);
  float y = serpentRise.x * sin(s * serpentRise.y + serpentTime * serpentRise.z)
    + serpentRise2.x * sin(s * serpentRise2.y + serpentTime * serpentRise2.z + 2.0);
  return vec3(x * serpentMotion, y * serpentMotion, -s);
}
`;

/** Replaces <beginnormal_vertex>: the path's frame at this vertex, and its normal turned into it. */
export const SERPENT_FRAME = /* glsl */ `
float serpentS = (serpentFirst + float(gl_InstanceID)) * serpentLength - position.z;
vec3 serpentCentre = serpentPath(serpentS);
vec3 serpentForward = normalize(serpentPath(serpentS + 0.5) - serpentPath(serpentS - 0.5));
vec3 serpentFlatRight = normalize(cross(serpentForward, vec3(0.0, 1.0, 0.0)));
vec3 serpentFlatUp = cross(serpentFlatRight, serpentForward);
// Lean into the turn: the back tips toward the inside of the bend.
float serpentRoll = clamp(serpentBank.x * serpentBend(serpentS), -serpentBank.y, serpentBank.y);
vec3 serpentRight = cos(serpentRoll) * serpentFlatRight - sin(serpentRoll) * serpentFlatUp;
vec3 serpentUp = cos(serpentRoll) * serpentFlatUp + sin(serpentRoll) * serpentFlatRight;
// The segment's -z runs forward along the path.
vec3 objectNormal = serpentRight * normal.x + serpentUp * normal.y - serpentForward * normal.z;
`;

/** Replaces <begin_vertex>. */
export const SERPENT_PLACE = /* glsl */ `
vec3 transformed = serpentCentre + serpentRight * position.x + serpentUp * position.y;
vSerpentWorld = transformed;
vSerpentS = serpentS;
`;

/** After <begin_vertex>, for the head (placed, not bent): where it is in the world, and how far along it is. */
export const HEAD_PLACE = /* glsl */ `
vSerpentWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vSerpentS = serpentHeadAt - transformed.z;
`;

export const SERPENT_FRAG_HEAD = /* glsl */ `
${COMMON}
uniform samplerCube serpentAir;
uniform float serpentPlayer;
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
  if (dissolve > grain) discard;
  vec3 toFrag = vSerpentWorld - cameraPosition;
  vec3 hazeDir = normalize(vec3(toFrag.x, max(toFrag.y, 0.0) + 0.001 * length(toFrag), toFrag.z));
  float haze = 1.0 - exp(-length(toFrag) / serpentHaze);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, textureCube(serpentAir, hazeDir).rgb, haze);
  if (serpentMask > 0.5) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
}
`;
