import {
  Group,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  SERPENT_AHEAD,
  SERPENT_BANK,
  SERPENT_BANK_MAX,
  SERPENT_BEHIND,
  SERPENT_CALM,
  SERPENT_FILE,
  SERPENT_FLY,
  SERPENT_HAZE,
  SERPENT_RISE,
  SERPENT_RISE2,
  SERPENT_RISE2_SPEED,
  SERPENT_RISE2_WAVE,
  SERPENT_RISE_SPEED,
  SERPENT_RISE_WAVE,
  SERPENT_SWAY,
  SERPENT_SWAY_SPEED,
  SERPENT_SWAY_WAVE,
  SERPENT_WIGGLE,
  SERPENT_WIGGLE_SPEED,
  SERPENT_WIGGLE_WAVE,
  SERPENT_WILD,
} from "../constants";
import { SerpentHead } from "./SerpentHead";
import {
  SERPENT_FRAG_HEAD,
  SERPENT_FRAME,
  SERPENT_HAZE_FRAG,
  SERPENT_PLACE,
  SERPENT_VERT_HEAD,
} from "./shaders/serpent";
import type { SerpentFrame } from "./types";

/** The most segments that can be drawn at once (64 km of body: far more than is ever on screen). */
const CAPACITY = 256;
/** Scratch values, so nothing is allocated per frame. */
const ahead = new Vector3();
const behind = new Vector3();
const flatRight = new Vector3();

/**
 * The serpent: one segment from Blender (tools/blender/serpent.py), repeated along a winding path that rises and
 * dives, in one draw per material, bent to the path on the GPU (shaders/serpent.ts). Only the stretch round the
 * player is drawn; its far end fades into the haze.
 *
 * `place` tells where the path is at a distance along it, so the camera can ride the serpent's back.
 * Its tunable numbers are in `settings`, read every frame.
 */
export class Serpent {
  readonly settings = {
    SERPENT_CALM,
    SERPENT_WILD,
    SERPENT_FLY,
    SERPENT_SWAY_SPEED,
    SERPENT_WIGGLE_SPEED,
    SERPENT_RISE2,
    SERPENT_RISE2_WAVE,
    SERPENT_RISE2_SPEED,
    SERPENT_SWAY,
    SERPENT_SWAY_WAVE,
    SERPENT_WIGGLE,
    SERPENT_WIGGLE_WAVE,
    SERPENT_RISE,
    SERPENT_RISE_WAVE,
    SERPENT_RISE_SPEED,
    SERPENT_BANK,
    SERPENT_BANK_MAX,
    SERPENT_AHEAD,
    SERPENT_BEHIND,
    SERPENT_HAZE,
  };
  readonly object = new Group();
  /** Resolves once the segment is loaded. */
  readonly ready: Promise<void>;
  /** The segment's length and the body's radius, in metres (from the model). */
  length = 8;
  radius = 5.5;
  private meshes: InstancedMesh[] = [];
  private head: SerpentHead;
  private placeAt = (s: number, out: SerpentFrame) => this.place(s, out);
  private time = 0;
  /** How strongly it moves now: SERPENT_CALM at the tail, SERPENT_WILD at the head. */
  private motion = SERPENT_CALM;
  private uniforms = {
    serpentFirst: { value: 0 },
    serpentLength: { value: 8 },
    serpentTime: { value: 0 },
    serpentSway: { value: new Vector4() },
    serpentRise: { value: new Vector3() },
    serpentRise2: { value: new Vector3() },
    serpentSlither: { value: new Vector2() },
    serpentMotion: { value: 1 },
    serpentAir: { value: null as Texture | null },
    serpentPlayer: { value: 0 },
    serpentFade: { value: new Vector2() },
    serpentHaze: { value: SERPENT_HAZE },
    serpentMask: { value: 0 },
    serpentBank: { value: new Vector2() },
    serpentHeadAt: { value: 0 },
  };

  /** `air` is the sky's baked air, the colour the body fades to with distance. */
  constructor(air: Texture) {
    this.uniforms.serpentAir.value = air;
    this.head = new SerpentHead(this.uniforms);
    this.object.add(this.head.object);
    this.ready = Promise.all([this.load(), this.head.ready]).then(() => {});
  }

  private async load() {
    const gltf = await new GLTFLoader().loadAsync(SERPENT_FILE);
    const parts: Mesh[] = [];
    gltf.scene.traverse((o) => {
      if ((o as Mesh).isMesh) parts.push(o as Mesh);
    });
    const identity = new Matrix4();
    for (const part of parts) {
      const extras = part.userData as { length?: number; radius?: number };
      if (extras.length) this.length = extras.length;
      if (extras.radius) this.radius = extras.radius;
      const material = (part.material as MeshStandardMaterial).clone();
      // The roughness image is grey: it is not a metalness map too.
      material.metalnessMap = null;
      this.bend(material);
      const mesh = new InstancedMesh(part.geometry, material, CAPACITY);
      for (let i = 0; i < CAPACITY; i++) mesh.setMatrixAt(i, identity);
      // Where each segment is, is worked out in the shader, so three.js cannot know.
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.object.add(mesh);
    }
    this.uniforms.serpentLength.value = this.length;
  }

  /** Teach the model's material to follow the path, and to fade into the haze. */
  private bend(material: MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${SERPENT_VERT_HEAD}`)
        .replace("#include <beginnormal_vertex>", SERPENT_FRAME)
        .replace("#include <begin_vertex>", SERPENT_PLACE);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${SERPENT_FRAG_HEAD}`)
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>\n${SERPENT_HAZE_FRAG}`,
        );
    };
    material.customProgramCacheKey = () => "serpent";
  }

  /**
   * The path's centre line at `s` metres along it: written into `out`. The same path as serpentPath in the
   * shader, which must stay in step with it.
   */
  private path(s: number, out: Vector3): Vector3 {
    const k = this.settings;
    const t = this.time;
    const m = this.motion;
    const sway = (2 * Math.PI) / k.SERPENT_SWAY_WAVE;
    const wiggle = (2 * Math.PI) / k.SERPENT_WIGGLE_WAVE;
    const rise = (2 * Math.PI) / k.SERPENT_RISE_WAVE;
    const rise2 = (2 * Math.PI) / k.SERPENT_RISE2_WAVE;
    return out.set(
      m *
        (k.SERPENT_SWAY *
          Math.sin(s * sway + t * k.SERPENT_SWAY_SPEED * sway + 1.3) +
          k.SERPENT_WIGGLE *
            Math.sin(s * wiggle + t * k.SERPENT_WIGGLE_SPEED * wiggle + 0.4)),
      m *
        (k.SERPENT_RISE * Math.sin(s * rise + t * k.SERPENT_RISE_SPEED * rise) +
          k.SERPENT_RISE2 *
            Math.sin(s * rise2 + t * k.SERPENT_RISE2_SPEED * rise2 + 2.0)),
      -s,
    );
  }

  /** Where the serpent's back is at `s` metres along it: its centre line, and its forward, up and right. */
  place(s: number, out: SerpentFrame) {
    this.path(s, out.centre);
    this.path(s + 0.5, ahead);
    this.path(s - 0.5, behind);
    out.forward.subVectors(ahead, behind).normalize();
    out.right.set(-out.forward.z, 0, out.forward.x).normalize();
    out.up.crossVectors(out.right, out.forward);
    // Lean into the turn, as the shader does (serpentBend there).
    const k = this.settings;
    const a = (2 * Math.PI) / k.SERPENT_SWAY_WAVE;
    const b = (2 * Math.PI) / k.SERPENT_WIGGLE_WAVE;
    const t = this.time;
    const bend =
      -this.motion *
      (k.SERPENT_SWAY *
        a *
        a *
        Math.sin(s * a + t * k.SERPENT_SWAY_SPEED * a + 1.3) +
        k.SERPENT_WIGGLE *
          b *
          b *
          Math.sin(s * b + t * k.SERPENT_WIGGLE_SPEED * b + 0.4));
    const roll = Math.max(
      -k.SERPENT_BANK_MAX,
      Math.min(k.SERPENT_BANK_MAX, k.SERPENT_BANK * bend),
    );
    out.roll = roll;
    const c = Math.cos(roll);
    const sn = Math.sin(roll);
    flatRight.copy(out.right);
    out.right.multiplyScalar(c).addScaledVector(out.up, -sn);
    out.up.multiplyScalar(c).addScaledVector(flatRight, sn);
  }

  /**
   * Each frame: draw the stretch round the player, `player` metres along, up to the head at `headAt` metres;
   * `seconds` moves the waves.
   */
  update(
    player: number,
    seconds: number,
    wantHeadAt: number,
    progress: number,
  ) {
    // Calm at first, wilder toward the head; most of it in the second half of the run.
    const p = Math.min(1, Math.max(0, progress));
    const grow = p * p * (3 - 2 * p);
    this.motion =
      this.settings.SERPENT_CALM +
      (this.settings.SERPENT_WILD - this.settings.SERPENT_CALM) * grow * grow;
    // The head joins the body where a segment ends, so there is no gap between them.
    const headAt = Math.floor(wantHeadAt / this.length) * this.length;
    const k = this.settings;
    const u = this.uniforms;
    this.time = seconds;
    const first = Math.floor((player - k.SERPENT_BEHIND) / this.length);
    const count = Math.min(
      CAPACITY,
      Math.ceil((k.SERPENT_BEHIND + k.SERPENT_AHEAD) / this.length) + 2,
    );
    // The body ends where the head begins.
    const toHead = Math.max(0, Math.floor(headAt / this.length) - first);
    for (const mesh of this.meshes) mesh.count = Math.min(count, toHead);
    this.head.update(headAt, seconds, this.placeAt);
    u.serpentHeadAt.value = headAt;
    u.serpentFirst.value = first;
    u.serpentTime.value = seconds;
    u.serpentPlayer.value = player;
    u.serpentHaze.value = k.SERPENT_HAZE;
    u.serpentFade.value.set(k.SERPENT_AHEAD * 0.75, k.SERPENT_AHEAD * 0.98);
    u.serpentSway.value.set(
      k.SERPENT_SWAY,
      (2 * Math.PI) / k.SERPENT_SWAY_WAVE,
      k.SERPENT_WIGGLE,
      (2 * Math.PI) / k.SERPENT_WIGGLE_WAVE,
    );
    const rise = (2 * Math.PI) / k.SERPENT_RISE_WAVE;
    u.serpentRise.value.set(k.SERPENT_RISE, rise, k.SERPENT_RISE_SPEED * rise);
    const rise2 = (2 * Math.PI) / k.SERPENT_RISE2_WAVE;
    u.serpentRise2.value.set(
      k.SERPENT_RISE2,
      rise2,
      k.SERPENT_RISE2_SPEED * rise2,
    );
    u.serpentSlither.value.set(
      (k.SERPENT_SWAY_SPEED * 2 * Math.PI) / k.SERPENT_SWAY_WAVE,
      (k.SERPENT_WIGGLE_SPEED * 2 * Math.PI) / k.SERPENT_WIGGLE_WAVE,
    );
    u.serpentMotion.value = this.motion;
    u.serpentBank.value.set(k.SERPENT_BANK, k.SERPENT_BANK_MAX);
  }

  /** For the sun's shafts: draw the body as plain black (it blocks the sun's light), or as itself. */
  setMask(on: boolean) {
    this.uniforms.serpentMask.value = on ? 1 : 0;
  }

  dispose() {
    this.head.dispose();
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
  }
}
