import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
  Vector2,
  type Vector3,
} from "three";
import {
  WISP_ABOVE,
  WISP_AHEAD,
  WISP_BELOW,
  WISP_CLEAR,
  WISP_COUNT,
  WISP_NEAR,
  WISP_OPACITY,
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

/** The most wisps there can be; `WISP_COUNT` of them are drawn. */
const CAPACITY = 128;

/**
 * Wisps of cloud streaming past close by, for a sense of speed: one draw of `WISP_COUNT` soft puffs. Where each is
 * is worked out on the GPU (see shaders/wisps.ts); each frame only the wind's drift is passed in.
 */
export class Wisps {
  readonly object: Mesh;
  private geometry = new InstancedBufferGeometry();
  private material: ShaderMaterial;
  private drift = new Vector2();
  /** place: x, y, z, size. look: seed, turn, stretch, opacity. */
  private place = new InstancedBufferAttribute(
    new Float32Array(CAPACITY * 4),
    4,
  );
  private look = new InstancedBufferAttribute(
    new Float32Array(CAPACITY * 4),
    4,
  );

  /** The light is shared with the sea of clouds, so the two always match. */
  constructor(
    noise: Texture,
    sunDir: Vector3,
    light: { sun: Vector3; sky: Vector3; shade: Vector3 },
  ) {
    const quad = new PlaneGeometry(1, 1);
    this.geometry.index = quad.index;
    this.geometry.setAttribute("position", quad.getAttribute("position"));
    this.geometry.setAttribute("place", this.place);
    this.geometry.setAttribute("look", this.look);
    this.lay(WISP_SIZE_MIN, WISP_SIZE_MAX);
    this.setCount(WISP_COUNT);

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
        opacity: { value: WISP_OPACITY },
        drift: { value: this.drift },
        sunDir: { value: sunDir },
        sunLight: { value: light.sun },
        skyLight: { value: light.sky },
        shadeLight: { value: light.shade },
      },
      transparent: true,
      depthWrite: false,
    });
    this.object = new Mesh(this.geometry, this.material);
    // Their places are worked out in the shader, so three.js cannot know where they are.
    this.object.frustumCulled = false;
  }

  /** Scatter the wisps, sized between `min` and `max` metres. The same seed each time, so the same wisps. */
  lay(min: number, max: number) {
    const place = this.place.array as Float32Array;
    const look = this.look.array as Float32Array;
    const rand = random(7);
    for (let i = 0; i < CAPACITY; i++) {
      // Some hang between the player and the sea of clouds; the rest drift by about eye height, off to the sides.
      const low = rand() < 0.45;
      place[i * 4] = (rand() - 0.5) * WISP_SPREAD;
      place[i * 4 + 1] = low
        ? -WISP_BELOW + rand() * (WISP_BELOW - 15)
        : -30 + rand() * (30 + WISP_ABOVE);
      place[i * 4 + 2] = -rand() * WISP_AHEAD;
      place[i * 4 + 3] = min + rand() ** 1.5 * (max - min);
      look[i * 4] = rand() * 10;
      // Lying flat, stretched along the wind, tilted only a little.
      look[i * 4 + 1] = (rand() - 0.5) * 0.3;
      look[i * 4 + 2] = 1.8 + rand() * 1.6;
      look[i * 4 + 3] = 0.6 + rand() * 0.4;
    }
    this.place.needsUpdate = true;
    this.look.needsUpdate = true;
  }

  /** How many wisps to draw, up to 128. */
  setCount(count: number) {
    this.geometry.instanceCount = Math.max(
      0,
      Math.min(CAPACITY, Math.round(count)),
    );
  }

  setOpacity(opacity: number) {
    this.material.uniforms.opacity.value = opacity;
  }

  /** The wind carries them along with the sea of clouds; `wind` is in metres a second along x and z. */
  update(seconds: number, windX: number, windZ: number) {
    this.drift.set(windX * seconds, windZ * seconds);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
