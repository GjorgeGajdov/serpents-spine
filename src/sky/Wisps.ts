import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
} from "three";
import {
  SEA_SHADE_LIGHT,
  SEA_SKY_LIGHT,
  SEA_SUN_LIGHT,
  SEA_WIND_X,
  SEA_WIND_Z,
  WISP_ABOVE,
  WISP_AHEAD,
  WISP_BELOW,
  WISP_CLEAR,
  WISP_COUNT,
  WISP_NEAR,
  WISP_SIZE_MAX,
  WISP_SIZE_MIN,
  WISP_SPREAD,
} from "../constants";
import { WISPS_FRAG, WISPS_VERT } from "./shaders/wisps";

/** How far behind the player the box of wisps reaches, in metres, so a passing wisp is seen out of the view. */
const WISP_BEHIND = 60;

/** GLSL for a number, always with a decimal point. */
const glsl = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

/** A small seeded random generator, so the wisps are the same on every load. */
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

/**
 * Wisps of cloud streaming past close by, for a sense of speed: one draw of `WISP_COUNT` soft puffs. Where each is
 * is worked out on the GPU (see shaders/wisps.ts); each frame only the wind's drift is passed in.
 */
export class Wisps {
  readonly object: Mesh;
  private material: ShaderMaterial;
  private drift = new Vector2();

  constructor(noise: Texture, sunDir: Vector3) {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.instanceCount = WISP_COUNT;

    // place: x, y, z, size. look: seed, turn, stretch, opacity.
    const place = new Float32Array(WISP_COUNT * 4);
    const look = new Float32Array(WISP_COUNT * 4);
    const rand = random(7);
    for (let i = 0; i < WISP_COUNT; i++) {
      // Some hang between the player and the sea of clouds; the rest drift by about eye height, off to the sides.
      const low = rand() < 0.45;
      place[i * 4] = (rand() - 0.5) * WISP_SPREAD;
      place[i * 4 + 1] = low
        ? -WISP_BELOW + rand() * (WISP_BELOW - 15)
        : -30 + rand() * (30 + WISP_ABOVE);
      place[i * 4 + 2] = -rand() * WISP_AHEAD;
      place[i * 4 + 3] =
        WISP_SIZE_MIN + rand() ** 1.5 * (WISP_SIZE_MAX - WISP_SIZE_MIN);
      look[i * 4] = rand() * 10;
      // Lying flat, stretched along the wind, tilted only a little.
      look[i * 4 + 1] = (rand() - 0.5) * 0.3;
      look[i * 4 + 2] = 1.8 + rand() * 1.6;
      look[i * 4 + 3] = 0.6 + rand() * 0.4;
    }
    geometry.setAttribute("place", new InstancedBufferAttribute(place, 4));
    geometry.setAttribute("look", new InstancedBufferAttribute(look, 4));

    this.material = new ShaderMaterial({
      vertexShader: WISPS_VERT,
      fragmentShader: WISPS_FRAG,
      defines: {
        WISP_SPREAD: glsl(WISP_SPREAD),
        WISP_AHEAD: glsl(WISP_AHEAD),
        WISP_BEHIND: glsl(WISP_BEHIND),
        WISP_NEAR: glsl(WISP_NEAR),
        WISP_CLEAR: glsl(WISP_CLEAR),
      },
      uniforms: {
        noise: { value: noise },
        drift: { value: this.drift },
        sunDir: { value: sunDir },
        sunLight: { value: new Vector3(...SEA_SUN_LIGHT) },
        skyLight: { value: new Vector3(...SEA_SKY_LIGHT) },
        shadeLight: { value: new Vector3(...SEA_SHADE_LIGHT) },
      },
      transparent: true,
      depthWrite: false,
    });
    this.object = new Mesh(geometry, this.material);
    // Their places are worked out in the shader, so three.js cannot know where they are.
    this.object.frustumCulled = false;
  }

  /** The wind carries them along with the sea of clouds. */
  update(seconds: number) {
    this.drift.set(SEA_WIND_X * seconds, SEA_WIND_Z * seconds);
  }

  dispose() {
    this.object.geometry.dispose();
    this.material.dispose();
  }
}
