import {
  Group,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SERPENT_HEAD_FILE } from "../constants";
import {
  HEAD_PLACE,
  SERPENT_FRAG_HEAD,
  SERPENT_HAZE_FRAG,
  SERPENT_VERT_HEAD,
} from "./shaders/serpent";
import type { SerpentFrame } from "./types";

/** Scratch values, so nothing is allocated per frame. */
const basis = new Matrix4();
const back = new Vector3();
const frame: SerpentFrame = {
  centre: new Vector3(),
  forward: new Vector3(),
  up: new Vector3(),
  right: new Vector3(),
  roll: 0,
};

/**
 * The serpent's head, built in Blender (tools/blender/serpent_head.py): a Chinese dragon's head at the end of the
 * body, its neck where the last segment ends, facing the way the serpent flies. Its jaw is hinged, and breathes
 * slowly open and shut. It shares the body's haze, so it comes out of the distance as the player nears it.
 */
export class SerpentHead {
  readonly object = new Group();
  readonly ready: Promise<void>;
  private jaw: Object3D | null = null;
  private materials: MeshStandardMaterial[] = [];

  /** `uniforms` are the body's (Serpent): the same haze, fade and mask. */
  constructor(private uniforms: Record<string, { value: unknown }>) {
    this.object.matrixAutoUpdate = false;
    this.ready = this.load();
  }

  private async load() {
    const gltf = await new GLTFLoader().loadAsync(SERPENT_HEAD_FILE);
    gltf.scene.traverse((o) => {
      if ((o as Mesh).isMesh) {
        const mesh = o as Mesh;
        const material = (mesh.material as MeshStandardMaterial).clone();
        material.metalnessMap = null;
        this.haze(material);
        mesh.material = material;
        this.materials.push(material);
      }
    });
    this.jaw = gltf.scene.getObjectByName("jaw") ?? null;
    this.object.add(gltf.scene);
  }

  /** The body's haze and fade, for a model that is placed rather than bent. */
  private haze(material: MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\n${SERPENT_VERT_HEAD}\nuniform float serpentHeadAt;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\n${HEAD_PLACE}`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${SERPENT_FRAG_HEAD}`)
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>\n${SERPENT_HAZE_FRAG}`,
        );
    };
    material.customProgramCacheKey = () => "serpent-head";
  }

  /**
   * Each frame: stand the head at `at` metres along the serpent (`place` says where that is), facing on; the
   * jaw breathes with `seconds`.
   */
  update(
    at: number,
    seconds: number,
    place: (s: number, out: SerpentFrame) => void,
  ) {
    place(at, frame);
    // The model's +x is the serpent's right, +y its up, and -z the way it flies.
    back.copy(frame.forward).negate();
    basis.makeBasis(frame.right, frame.up, back);
    basis.setPosition(frame.centre);
    this.object.matrix.copy(basis);
    this.object.matrixWorldNeedsUpdate = true;
    if (this.jaw)
      this.jaw.rotation.x = -(
        0.1 +
        0.08 * (0.5 + 0.5 * Math.sin(seconds * 0.7))
      );
  }

  dispose() {
    for (const m of this.materials) m.dispose();
  }
}
