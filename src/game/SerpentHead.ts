import {
  Group,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  SERPENT_ANISOTROPY,
  SERPENT_HEAD_FAR,
  SERPENT_HEAD_FILE,
} from "../constants";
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
};

/**
 * The serpent's head, built in Blender (tools/blender/serpent_head.py): a Chinese dragon carved in stone, its neck
 * rearing from the end of the body and turned round, so the head looks back down the road at the runner. It shares
 * the body's haze, so it comes out of the distance as the player nears it.
 *
 * The model has the head twice, near ("head") and light ("head_far", drawn past SERPENT_HEAD_FAR); two amber eyes
 * ("eye_r", "eye_l") whose glow the game sets; and "gaze", a point between the eyes, for the view at the end.
 */
export class SerpentHead {
  readonly object = new Group();
  readonly ready: Promise<void>;
  /** Where the eyes are, in the world (updated each frame). */
  readonly gaze = new Vector3();
  private materials: MeshStandardMaterial[] = [];
  private eyes: MeshStandardMaterial[] = [];
  private near: Object3D | null = null;
  private far: Object3D | null = null;
  private gazeNode: Object3D | null = null;

  /** `uniforms` are the body's (Serpent): the same haze, fade and mask. */
  constructor(private uniforms: Record<string, { value: unknown }>) {
    this.object.matrixAutoUpdate = false;
    this.ready = this.load();
  }

  private async load() {
    const gltf = await new GLTFLoader().loadAsync(SERPENT_HEAD_FILE);
    // One material can be shared by several meshes (the near and far head): give each its haze once.
    const done = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    gltf.scene.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      const mesh = o as Mesh;
      const original = mesh.material as MeshStandardMaterial;
      let material = done.get(original);
      if (!material) {
        material = original.clone();
        // The roughness image is grey: it is not a metalness map too.
        material.metalnessMap = null;
        for (const map of [
          material.map,
          material.normalMap,
          material.roughnessMap,
        ]) {
          if (map) map.anisotropy = SERPENT_ANISOTROPY;
        }
        this.haze(material);
        done.set(original, material);
        this.materials.push(material);
        if (material.emissiveMap) this.eyes.push(material);
      }
      mesh.material = material;
    });
    this.near = gltf.scene.getObjectByName("head") ?? null;
    this.far = gltf.scene.getObjectByName("head_far") ?? null;
    this.gazeNode = gltf.scene.getObjectByName("gaze") ?? null;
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
   * Each frame: stand the head at `at` metres along the serpent (`place` says where that is), facing on; draw the
   * near or the light version for a camera at `eye`; and light the eyes by `glow`. (The body never moves, but the
   * dev tools can reshape it, so the head follows.)
   */
  update(
    at: number,
    place: (s: number, out: SerpentFrame) => void,
    eye: Vector3,
    glow: number,
  ) {
    place(at, frame);
    // The model's +x is the serpent's right, +y its up, and -z the way the body runs.
    back.copy(frame.forward).negate();
    basis.makeBasis(frame.right, frame.up, back);
    basis.setPosition(frame.centre);
    this.object.matrix.copy(basis);
    this.object.matrixWorldNeedsUpdate = true;
    const far = eye.distanceTo(frame.centre) > SERPENT_HEAD_FAR;
    if (this.near && this.far) {
      this.near.visible = !far;
      this.far.visible = far;
    }
    for (const m of this.eyes) m.emissiveIntensity = glow;
    if (this.gazeNode)
      this.gaze.copy(this.gazeNode.position).applyMatrix4(basis);
    else this.gaze.copy(frame.centre);
  }

  dispose() {
    for (const m of this.materials) m.dispose();
  }
}
