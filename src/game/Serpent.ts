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
  GAP_SLOTS,
  OBSTACLE_GAP_LENGTH,
  SERPENT_AHEAD,
  SERPENT_ANISOTROPY,
  SERPENT_BEHIND,
  SERPENT_FILE,
  SERPENT_HAZE,
  SERPENT_NEAR,
  SERPENT_NEAR_FADE,
  SERPENT_RISE,
  SERPENT_RISE2,
  SERPENT_RISE2_WAVE,
  SERPENT_RISE_WAVE,
  SERPENT_SWAY,
  SERPENT_SWAY_WAVE,
  SERPENT_WIGGLE,
  SERPENT_WIGGLE_WAVE,
} from "../constants";
import { Obstacles } from "./Obstacles";
import { SerpentHead } from "./SerpentHead";
import {
  SERPENT_BODY_FRAG,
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

/**
 * The serpent: an ancient stone statue of a serpent-dragon, hanging in the sky by no means anyone can see. Its body
 * is the road the player runs along, to its head. It never moves.
 *
 * One segment from Blender (tools/blender/serpent.py), repeated along a winding path that rises and dips, in one
 * draw per material, bent to the path on the GPU (shaders/serpent.ts). Only the stretch round the player is drawn;
 * its far end fades into the haze. The segment comes in two versions: near (each sett a block of its own),
 * drawn from just behind the player to SERPENT_NEAR ahead, and far (the road flat, the paving baked onto it), drawn
 * from there on. Each version is its own set of instances, starting at its own segment.
 *
 * `place` tells where the path is at a distance along it, so the camera can run along the serpent's back.
 * Its tunable numbers are in `settings`, read every frame (so the dev tools can reshape it).
 */
export class Serpent {
  readonly settings = {
    SERPENT_SWAY,
    SERPENT_SWAY_WAVE,
    SERPENT_WIGGLE,
    SERPENT_WIGGLE_WAVE,
    SERPENT_RISE,
    SERPENT_RISE_WAVE,
    SERPENT_RISE2,
    SERPENT_RISE2_WAVE,
    SERPENT_AHEAD,
    SERPENT_NEAR,
    SERPENT_NEAR_FADE,
    SERPENT_BEHIND,
    SERPENT_HAZE,
  };
  readonly object = new Group();
  /** Resolves once the segment is loaded. */
  readonly ready: Promise<void>;
  /** The segment's length and the body's radius, in metres (from the model). */
  length = 8;
  radius = 5.5;
  /** The near and far versions' meshes, and the segment each version starts at (a uniform of its own). */
  private near: InstancedMesh[] = [];
  private far: InstancedMesh[] = [];
  private nearFirst = { value: 0 };
  private farFirst = { value: 0 };
  /** The band each version is handed over in (see SERPENT_BODY_FRAG): from, to (metres ahead), and which it is. */
  private nearHandOver = { value: new Vector3(0, 0, 0) };
  private farHandOver = { value: new Vector3(0, 0, 1) };
  private head: SerpentHead;
  /** The obstacles on its back (spine ridges and rib rings). */
  readonly obstacles: Obstacles;
  private placeAt = (s: number, out: SerpentFrame) => this.place(s, out);
  /** Shared by every part of the body and the head. */
  private uniforms = {
    serpentLength: { value: 8 },
    serpentSway: { value: new Vector4() },
    serpentRise: { value: new Vector4() },
    serpentAir: { value: null as Texture | null },
    serpentPlayer: { value: 0 },
    serpentFade: { value: new Vector2() },
    serpentHaze: { value: SERPENT_HAZE },
    serpentMask: { value: 0 },
    serpentHeadAt: { value: 0 },
    /** Where the gaps in the drawn stretch start (unused slots far behind), and their length. */
    serpentGaps: { value: new Array<number>(GAP_SLOTS).fill(-1e6) },
    serpentGapLength: { value: OBSTACLE_GAP_LENGTH },
  };

  /** `air` is the sky's baked air, the colour the body fades to with distance. */
  constructor(air: Texture) {
    this.uniforms.serpentAir.value = air;
    this.head = new SerpentHead(this.uniforms);
    this.object.add(this.head.object);
    this.obstacles = new Obstacles(this.uniforms, this.placeAt);
    this.object.add(this.obstacles.object);
    this.ready = Promise.all([
      this.load(),
      this.head.ready,
      this.obstacles.ready,
    ]).then(() => {});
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
      for (const map of [
        material.map,
        material.normalMap,
        material.roughnessMap,
      ]) {
        if (map) map.anisotropy = SERPENT_ANISOTROPY;
      }
      const far = part.name.endsWith("_far");
      this.bend(
        material,
        far ? this.farFirst : this.nearFirst,
        far ? this.farHandOver : this.nearHandOver,
      );
      const mesh = new InstancedMesh(part.geometry, material, CAPACITY);
      for (let i = 0; i < CAPACITY; i++) mesh.setMatrixAt(i, identity);
      // Where each segment is, is worked out in the shader, so three.js cannot know.
      mesh.frustumCulled = false;
      (far ? this.far : this.near).push(mesh);
      this.object.add(mesh);
    }
    this.uniforms.serpentLength.value = this.length;
  }

  /**
   * Teach the model's material to follow the path, and to fade into the haze. `first` is the segment its version's
   * first instance stands for; `handOver` is its version's band of hand-over.
   */
  private bend(
    material: MeshStandardMaterial,
    first: { value: number },
    handOver: { value: Vector3 },
  ) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms, {
        serpentFirst: first,
        serpentHandOver: handOver,
      });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${SERPENT_VERT_HEAD}`)
        .replace("#include <beginnormal_vertex>", SERPENT_FRAME)
        .replace("#include <begin_vertex>", SERPENT_PLACE);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${SERPENT_FRAG_HEAD}`)
        .replace("void main() {", SERPENT_BODY_FRAG(GAP_SLOTS))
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
    const sway = (2 * Math.PI) / k.SERPENT_SWAY_WAVE;
    const wiggle = (2 * Math.PI) / k.SERPENT_WIGGLE_WAVE;
    const rise = (2 * Math.PI) / k.SERPENT_RISE_WAVE;
    const rise2 = (2 * Math.PI) / k.SERPENT_RISE2_WAVE;
    return out.set(
      k.SERPENT_SWAY * Math.sin(s * sway + 1.3) +
        k.SERPENT_WIGGLE * Math.sin(s * wiggle + 0.4),
      k.SERPENT_RISE * Math.sin(s * rise) +
        k.SERPENT_RISE2 * Math.sin(s * rise2 + 2.0),
      -s,
    );
  }

  /** Where the serpent's back is at `s` metres along it: its centre line, and its forward, up and right. */
  place(s: number, out: SerpentFrame) {
    this.path(s, out.centre);
    this.path(s + 0.5, ahead);
    this.path(s - 0.5, behind);
    out.forward.subVectors(ahead, behind).normalize();
    // Level across, as in the shader.
    out.right.set(-out.forward.z, 0, out.forward.x).normalize();
    out.up.crossVectors(out.right, out.forward);
  }

  /** Each frame: draw the stretch round the player, `player` metres along, up to the head at `wantHeadAt` metres. */
  update(player: number, wantHeadAt: number) {
    // The head joins the body where a segment ends, so there is no gap between them.
    const headAt = Math.floor(wantHeadAt / this.length) * this.length;
    const k = this.settings;
    const u = this.uniforms;
    // Segments by number: the near ones from just behind the player, the far ones after them, all ending where the
    // head begins.
    const first = Math.floor((player - k.SERPENT_BEHIND) / this.length);
    const end = Math.min(
      first +
        Math.min(
          CAPACITY,
          Math.ceil((k.SERPENT_BEHIND + k.SERPENT_AHEAD) / this.length) + 2,
        ),
      Math.floor(headAt / this.length),
    );
    // The near version runs to SERPENT_NEAR ahead, the far one from the start of the hand-over band before it: both
    // are drawn over the band, each dissolving into the other there.
    const fade = Math.max(0.001, Math.min(k.SERPENT_NEAR, k.SERPENT_NEAR_FADE));
    const from = k.SERPENT_NEAR - fade;
    const split = Math.min(
      end,
      Math.max(first, Math.ceil((player + k.SERPENT_NEAR) / this.length)),
    );
    const farStart = Math.min(
      end,
      Math.max(first, Math.floor((player + from) / this.length)),
    );
    this.nearFirst.value = first;
    this.farFirst.value = farStart;
    this.nearHandOver.value.set(from, k.SERPENT_NEAR, 0);
    this.farHandOver.value.set(from, k.SERPENT_NEAR, 1);
    for (const mesh of this.near) mesh.count = Math.max(0, split - first);
    for (const mesh of this.far)
      mesh.count = Math.min(CAPACITY, Math.max(0, end - farStart));
    this.head.update(headAt, this.placeAt);
    // The gaps from just behind the player on, for the shader to cut.
    const gaps = this.obstacles.gaps;
    const slots = u.serpentGaps.value;
    let g = 0;
    while (
      g < gaps.length &&
      gaps[g] + OBSTACLE_GAP_LENGTH < player - k.SERPENT_BEHIND
    )
      g++;
    for (let i = 0; i < GAP_SLOTS; i++, g++)
      slots[i] = g < gaps.length ? gaps[g] : -1e6;
    this.obstacles.update(Math.min(headAt, player + k.SERPENT_AHEAD * 0.98));
    u.serpentHeadAt.value = headAt;
    u.serpentPlayer.value = player;
    u.serpentHaze.value = k.SERPENT_HAZE;
    u.serpentFade.value.set(k.SERPENT_AHEAD * 0.75, k.SERPENT_AHEAD * 0.98);
    u.serpentSway.value.set(
      k.SERPENT_SWAY,
      (2 * Math.PI) / k.SERPENT_SWAY_WAVE,
      k.SERPENT_WIGGLE,
      (2 * Math.PI) / k.SERPENT_WIGGLE_WAVE,
    );
    u.serpentRise.value.set(
      k.SERPENT_RISE,
      (2 * Math.PI) / k.SERPENT_RISE_WAVE,
      k.SERPENT_RISE2,
      (2 * Math.PI) / k.SERPENT_RISE2_WAVE,
    );
  }

  /** For the sun's shafts: draw the body as plain black (it blocks the sun's light), or as itself. */
  setMask(on: boolean) {
    this.uniforms.serpentMask.value = on ? 1 : 0;
  }

  dispose() {
    this.head.dispose();
    this.obstacles.dispose();
    for (const mesh of [...this.near, ...this.far]) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
  }
}
