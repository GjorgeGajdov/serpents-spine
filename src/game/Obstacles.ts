import {
  Group,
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
  OBSTACLE_GAP_START,
  RUN_LENGTH,
} from "../constants";
import {
  OBSTACLE_PLACE,
  SERPENT_FRAG_HEAD,
  SERPENT_HAZE_FRAG,
  SERPENT_VERT_HEAD,
} from "./shaders/serpent";
import type { SerpentFrame } from "./types";

/** The kinds of obstacle, named as their meshes are in the model. (The gaps to jump are still to come.) */
export type ObstacleKind = "rib_ring";

/** One obstacle: what it is, and where it stands (metres from the tail). */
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
 * Where the obstacles stand: from OBSTACLE_FIRST to just before the head, the gaps closing from OBSTACLE_GAP_START
 * to OBSTACLE_GAP_END, each a little uneven.
 */
export function layOut(): Obstacle[] {
  const list: Obstacle[] = [];
  const end = RUN_LENGTH - OBSTACLE_END_CLEAR;
  let at = OBSTACLE_FIRST;
  for (let i = 0; at < end; i++) {
    list.push({ kind: "rib_ring", at });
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
  private meshes: { mesh: InstancedMesh; at: number[] }[] = [];

  /** `uniforms` are the body's (Serpent): the same haze, fade and mask. */
  constructor(
    private uniforms: Record<string, { value: unknown }>,
    place: (s: number, out: SerpentFrame) => void,
  ) {
    this.ready = this.load(place);
  }

  private async load(place: (s: number, out: SerpentFrame) => void) {
    const gltf = await new GLTFLoader().loadAsync(OBSTACLES_FILE);
    const parts: Mesh[] = [];
    gltf.scene.traverse((o) => {
      if ((o as Mesh).isMesh) parts.push(o as Mesh);
    });
    for (const part of parts) {
      const at = this.list.filter((o) => o.kind === part.name).map((o) => o.at);
      if (at.length === 0) continue;
      const material = (part.material as MeshStandardMaterial).clone();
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
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.meshes.push({ mesh, at });
      this.object.add(mesh);
    }
  }

  /** The body's haze and fade, for instances placed by their own matrices. */
  private haze(material: MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${SERPENT_VERT_HEAD}`)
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

  /** Each frame: draw the obstacles up to `until` metres along (the end of the drawn body). */
  update(until: number) {
    for (const { mesh, at } of this.meshes) {
      let n = 0;
      while (n < at.length && at[n] <= until) n++;
      mesh.count = n;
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
