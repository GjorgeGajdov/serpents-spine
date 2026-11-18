import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  type ShaderMaterial,
  Vector3,
} from "three";
import {
  PAUSE_VIGNETTE,
  PAUSE_VIGNETTE_COLOUR,
  PAUSE_VIGNETTE_INNER,
} from "../constants";
import { hudMaterial } from "./gl";

/** How many steps round the vignette's inner edge (a smooth ring needs few). */
const STEPS = 64;

/**
 * A soft colour, premultiplied: the vignette is clear at its inner edge (`vUv.x` 0) and darkest at the screen's edge (1),
 * eased between, and `amount` fades the whole of it.
 */
const FRAG = /* glsl */ `
uniform vec3 colour;
uniform float strength;
uniform float amount;
varying vec2 vUv;
void main() {
  float e = vUv.x * vUv.x * (3.0 - 2.0 * vUv.x);
  float a = e * strength * amount;
  gl_FragColor = vec4(colour * a, a);
}`;

/**
 * The pause's vignette: a dark frame round the edge of the view, clear in the middle. It is a ring of
 * about 136 triangles from an ellipse in the middle out to the screen's edge, so it blends only the border (about half the
 * pixels), not a full-screen layer; with the darkening done by the exposure it is all the pause costs. It is drawn first
 * in the HUD's pass, so the HUD itself stays clear.
 */
export class Shade {
  readonly mesh: Mesh;
  private material: ShaderMaterial;
  private amount = 0;
  private warming = false;

  constructor() {
    this.material = hudMaterial(FRAG, {
      colour: { value: new Vector3(...PAUSE_VIGNETTE_COLOUR) },
      strength: { value: PAUSE_VIGNETTE },
      amount: { value: 0 },
    });
    this.mesh = new Mesh(new BufferGeometry(), this.material);
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Fit the ring to a screen of `w` x `h` CSS pixels (the HUD's y runs down from the top, so it is negative here). */
  resize(w: number, h: number) {
    // The angles round the middle: evenly spaced, plus the four corners exactly, so the ring reaches into them.
    const angles: number[] = [];
    for (let i = 0; i < STEPS; i++)
      angles.push((i / STEPS) * Math.PI * 2 - Math.PI);
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) angles.push(Math.atan2(sy * h, sx * w));
    angles.sort((a, b) => a - b);
    const n = angles.length;
    const cx = w / 2;
    const cy = h / 2;
    const positions = new Float32Array(n * 2 * 3);
    const uvs = new Float32Array(n * 2 * 2);
    angles.forEach((a, i) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      // Out to the screen's edge along this ray (a little past it, so no gap shows).
      const reach = Math.min(
        Math.abs(c) < 1e-6 ? Number.POSITIVE_INFINITY : cx / Math.abs(c),
        Math.abs(s) < 1e-6 ? Number.POSITIVE_INFINITY : cy / Math.abs(s),
      );
      const inner = i * 2;
      const outer = i * 2 + 1;
      const rx = cx * PAUSE_VIGNETTE_INNER;
      const ry = cy * PAUSE_VIGNETTE_INNER;
      positions.set([cx + c * rx, -(cy + s * ry), 0], inner * 3);
      positions.set(
        [cx + c * reach * 1.01, -(cy + s * reach * 1.01), 0],
        outer * 3,
      );
      uvs.set([0, 0], inner * 2);
      uvs.set([1, 0], outer * 2);
    });
    const index: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      index.push(i * 2, i * 2 + 1, j * 2 + 1, i * 2, j * 2 + 1, j * 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
  }

  /** How dark the vignette is, 0 (none) to 1; at 0 nothing is drawn. */
  set(amount: number) {
    this.amount = amount;
    this.material.uniforms.amount.value = amount;
    this.mesh.visible = this.warming || amount > 0.003;
  }

  /** Drawn (with no effect) behind the loading screen, so its shader is compiled before the first time it is wanted. */
  warm(on: boolean) {
    this.warming = on;
    this.mesh.visible = on || this.amount > 0.003;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
