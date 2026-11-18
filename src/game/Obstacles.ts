import {
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  OBSTACLES_FILE,
  OBSTACLE_END_CLEAR,
  OBSTACLE_FIRST,
  OBSTACLE_GAP_END,
  OBSTACLE_GAP_LENGTH,
  OBSTACLE_GAP_START,
  RUN_LENGTH,
  SERPENT_SEGMENT,
} from "../constants";
import { quality } from "../quality";
import {
  OBSTACLE_PLACE,
  SERPENT_FRAG_HEAD,
  SERPENT_HAZE_FRAG,
  SERPENT_VERT_HEAD,
} from "./shaders/serpent";
import { shrinkTextures } from "./shrinkTextures";
import type { SerpentFrame } from "./types";

/** The kinds of obstacle: a ring to slide under, a gap in the body to jump. */
export type ObstacleKind = "ring" | "gap";

/** One obstacle: what it is, and where it stands (metres from the tail; for a gap, where it starts). */
export interface Obstacle {
  kind: ObstacleKind;
  at: number;
}

/** A repeatable random number in [0, 1) for obstacle `i`, so the run is the same every time. */
function pick(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Where the obstacles stand: from OBSTACLE_FIRST to just before the head, the spaces between them closing from
 * OBSTACLE_GAP_START to OBSTACLE_GAP_END, each a little uneven. Rings and gaps come in a shuffled order, never more
 * than two of a kind in a row. A gap starts where two segments of the body meet (its broken faces are made to fit
 * there).
 */
export function layOut(): Obstacle[] {
  const list: Obstacle[] = [];
  const end = RUN_LENGTH - OBSTACLE_END_CLEAR;
  let at = OBSTACLE_FIRST;
  for (let i = 0; at < end; i++) {
    let kind: ObstacleKind = pick(i + 500) < 0.5 ? "ring" : "gap";
    const n = list.length;
    if (n >= 2 && list[n - 1].kind === kind && list[n - 2].kind === kind)
      kind = kind === "ring" ? "gap" : "ring";
    const place =
      kind === "gap" ? Math.round(at / SERPENT_SEGMENT) * SERPENT_SEGMENT : at;
    list.push({ kind, at: place });
    const p = at / RUN_LENGTH;
    at +=
      OBSTACLE_GAP_START +
      (OBSTACLE_GAP_END - OBSTACLE_GAP_START) * p +
      (pick(i) - 0.5) * 16;
  }
  return list;
}

/** Scratch, so nothing is allocated per frame. */
const frame: SerpentFrame = {
  centre: new Vector3(),
  forward: new Vector3(),
  up: new Vector3(),
  right: new Vector3(),
};
const back = new Vector3();
const basis = new Matrix4();

/**
 * The obstacles on the serpent's back, as the player sees them. Each kind is one instanced mesh, its instances
 * placed once along the path (the statue never moves), in order along it, so each frame only the ones up to the
 * end of the drawn body are drawn. They share the body's haze, so they come out of the distance with it.
 */
export class Obstacles {
  readonly object = new Group();
  readonly ready: Promise<void>;
  readonly list = layOut();
  /** Where each gap starts, in order: the body's shader cuts these away (Serpent). */
  readonly gaps = this.list.filter((o) => o.kind === "gap").map((o) => o.at);
  private meshes: {
    mesh: InstancedMesh;
    at: number[];
    /** Every instance's matrix and place along the path, in order: the drawn ones are copied to the front. */
    matrices: Float32Array;
    places: InstancedBufferAttribute;
    /** Which instances are in the buffers now: the first, and how many (-1 before the first update). */
    first: number;
    count: number;
  }[] = [];

  /** `uniforms` are the body's (Serpent): the same haze, fade and mask. */
  constructor(
    private uniforms: Record<string, { value: unknown }>,
    place: (s: number, out: SerpentFrame) => void,
  ) {
    this.ready = this.load(place);
  }

  private async load(place: (s: number, out: SerpentFrame) => void) {
    const gltf = await new GLTFLoader().loadAsync(OBSTACLES_FILE);
    await shrinkTextures(gltf.scene, quality.profile.textureScale.obstacles);
    const parts: Mesh[] = [];
    gltf.scene.traverse((o) => {
      if ((o as Mesh).isMesh) parts.push(o as Mesh);
    });
    for (const part of parts) {
      const at = this.placesOf(part.name);
      if (at.length === 0) continue;
      const material = (part.material as MeshStandardMaterial).clone();
      // These parts are closed solids: their back faces are never seen, so they are not drawn (the gap faces are open
      // shells, seen from both sides).
      if (
        part.name === "rib_ring" ||
        part.name === "rib_setts" ||
        part.name === "gap_iron"
      )
        material.side = FrontSide;
      this.haze(material);
      const mesh = new InstancedMesh(part.geometry, material, at.length);
      at.forEach((s, i) => {
        place(s, frame);
        // The model's +x is the serpent's right, +y its up, and -z the way the body runs.
        back.copy(frame.forward).negate();
        basis.makeBasis(frame.right, frame.up, back).setPosition(frame.centre);
        mesh.setMatrixAt(i, basis);
      });
      mesh.instanceMatrix.needsUpdate = true;
      // Each instance's place along the path, for the haze and the fade (the path is not a straight line).
      const places = new InstancedBufferAttribute(new Float32Array(at), 1);
      part.geometry.setAttribute("obstacleAt", places);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.meshes.push({
        mesh,
        at,
        matrices: Float32Array.from(mesh.instanceMatrix.array),
        places,
        first: -1,
        count: -1,
      });
      this.object.add(mesh);
    }
  }

  /**
   * Where each of the model's parts stands: a ring at each ring; a gap's near broken face where the gap starts and
   * its far one where it ends.
   */
  private placesOf(name: string): number[] {
    const rings = this.list.filter((o) => o.kind === "ring").map((o) => o.at);
    if (name === "rib_ring" || name === "rib_setts") return rings;
    if (name === "gap_edge_near" || name === "gap_iron") return this.gaps;
    if (name === "gap_edge_far")
      return this.gaps.map((g) => g + OBSTACLE_GAP_LENGTH);
    return [];
  }

  /** The body's haze and fade, for instances placed by their own matrices. */
  private haze(material: MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\n${SERPENT_VERT_HEAD}\nattribute float obstacleAt;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\n${OBSTACLE_PLACE}`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${SERPENT_FRAG_HEAD}`)
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>\n${SERPENT_HAZE_FRAG}`,
        );
    };
    material.customProgramCacheKey = () => "obstacle";
  }

  /**
   * Each frame: draw only the obstacles from `from` to `until` metres along (a little behind the player, to the end of
   * the drawn body). The statue never moves, so the buffers are refilled only when that window picks up or drops an
   * obstacle (every so many metres), not every frame; the ones passed or too far off cost nothing.
   */
  update(from: number, until: number) {
    for (const m of this.meshes) {
      const { at } = m;
      let first = 0;
      while (first < at.length && at[first] < from) first++;
      let end = first;
      while (end < at.length && at[end] <= until) end++;
      const count = end - first;
      if (first !== m.first || count !== m.count) {
        m.first = first;
        m.count = count;
        m.mesh.instanceMatrix.array.set(
          m.matrices.subarray(first * 16, end * 16),
        );
        (m.places.array as Float32Array).set(at.slice(first, end));
        m.mesh.instanceMatrix.needsUpdate = true;
        m.places.needsUpdate = true;
      }
      m.mesh.count = count;
    }
  }

  dispose() {
    for (const { mesh } of this.meshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
  }
}
