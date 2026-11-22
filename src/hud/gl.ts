/**
 * The three.js pieces every part of the HUD shares: its shaders, its blending, its textures and its quad.
 *
 * Colour: the textures hold finished sRGB with premultiplied alpha and the shaders write them untouched, so the
 * HUD composites over the frame exactly as it was painted.
 */
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CustomBlending,
  DoubleSide,
  LinearFilter,
  NoColorSpace,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from "three";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** A painted layer: the texture as it is. */
export const LAYER_FRAG = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(map, vUv);
}`;

/** A painted layer that can be faded in and out: the texture times `fade` (0 to 1; it is premultiplied, so all four scale). */
export const FADE_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float fade;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(map, vUv) * fade;
}`;

/** Added light: colour with no alpha, so the premultiplied blend only adds. */
export const GLINT_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 color;
uniform float power;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(color * texture2D(map, vUv).r * power, 0.0);
}`;

/**
 * A HUD material: premultiplied-alpha blending, no depth, drawn from either side (the HUD's root is flipped). In one pass:
 * three.js draws a see-through two-sided material twice (back faces, then front faces) unless `forceSinglePass` is set, and a
 * flat quad has nothing behind it to draw first, so the second draw only cost a draw call.
 */
export function hudMaterial(
  fragmentShader: string,
  uniforms: ShaderMaterial["uniforms"],
) {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });
}

export function canvasTexture(canvas: HTMLCanvasElement) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = NoColorSpace;
  t.premultiplyAlpha = true;
  t.generateMipmaps = false;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  return t;
}

/** A quad whose y runs down the screen, with the texture the right way up. By default the unit square. */
export function quad(x0 = 0, y0 = 0, x1 = 1, y1 = 1): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0]),
      3,
    ),
  );
  g.setAttribute(
    "uv",
    new BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
