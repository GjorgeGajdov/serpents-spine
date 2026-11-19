import {
  type Camera,
  Group,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Scene,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from "three";
import {
  ENDING_EYES_FLARE,
  GAP_SLOTS,
  OBSTACLE_BEHIND,
  OBSTACLE_GAP_LENGTH,
  OBSTACLE_REACH,
  RUN_LENGTH,
  SERPENT_AHEAD,
  SERPENT_BEHIND,
  SERPENT_CALM,
  SERPENT_CURVE_CLIMB,
  SERPENT_CURVE_RADIUS,
  SERPENT_CURVE_TURN,
  SERPENT_EYES_GLOW,
  SERPENT_EYES_GLOW_END,
  SERPENT_EYES_NEAR,
  SERPENT_FILE,
  SERPENT_FINAL_STRAIGHT,
  SERPENT_HAZE,
  SERPENT_HEAD_GAP,
  SERPENT_NEAR,
  SERPENT_NEAR_FADE,
  SERPENT_RISE,
  SERPENT_RISE2,
  SERPENT_RISE2_WAVE,
  SERPENT_RISE_WAVE,
  SERPENT_SEGMENT,
  SERPENT_SWAY,
  SERPENT_SWAY_WAVE,
  SERPENT_WIGGLE,
  SERPENT_WIGGLE_WAVE,
} from "../constants";
import type { Level } from "../constants";
import { quality } from "../quality";
import { Obstacles } from "./Obstacles";
import { SerpentHead } from "./SerpentHead";
import { loadModel } from "./loadModel";
import {
  SERPENT_BODY_FRAG,
  SERPENT_FRAG_HEAD,
  SERPENT_FRAME,
  SERPENT_HAZE_FRAG,
  SERPENT_PLACE,
  SERPENT_VERT_HEAD,
} from "./shaders/serpent";
import { shrinkTextures } from "./shrinkTextures";
import type { SerpentFrame } from "./types";

/** The most segments that can be drawn at once (64 km of body: far more than is ever on screen). */
const CAPACITY = 256;
/** Scratch values, so nothing is allocated per frame. */
const ahead = new Vector3();
const behind = new Vector3();
const DEG = Math.PI / 180;

/** GLSL's smoothstep: 0 below a, 1 above b, eased between. */
function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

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
  /** The ending's flare of the head's eyes, 0 to 1 (set by the game): it adds ENDING_EYES_FLARE to their glow. */
  flare = 0;
  /** How red the eyes are, 0 (amber) to 1 (set by the game, in the ending). */
  red = 0;
  readonly settings = {
    SERPENT_SWAY,
    SERPENT_SWAY_WAVE,
    SERPENT_WIGGLE,
    SERPENT_WIGGLE_WAVE,
    SERPENT_RISE,
    SERPENT_RISE_WAVE,
    SERPENT_RISE2,
    SERPENT_RISE2_WAVE,
    SERPENT_CALM,
    SERPENT_CURVE_RADIUS,
    SERPENT_CURVE_TURN,
    SERPENT_CURVE_CLIMB,
    SERPENT_FINAL_STRAIGHT,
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
  /**
   * Where the head stands, in metres along: where a segment ends (so the head meets the body without a gap) at the
   * end of the run. The last curve is worked back from here.
   */
  private headAt =
    Math.floor((RUN_LENGTH + SERPENT_HEAD_GAP) / SERPENT_SEGMENT) *
    SERPENT_SEGMENT;
  /** The obstacles on its back (spine ridges and rib rings). */
  readonly obstacles: Obstacles;
  private placeAt = (s: number, out: SerpentFrame) => this.place(s, out);
  /** Shared by every part of the body and the head. */
  private uniforms = {
    serpentLength: { value: 8 },
    /** Metres the stones are slid back along the path: 0 in play (see `scroll`). */
    serpentScroll: { value: 0 },
    serpentSway: { value: new Vector4() },
    serpentRise: { value: new Vector4() },
    serpentEnd: { value: new Vector4() },
    serpentCalm: { value: SERPENT_CALM },
    serpentAir: { value: null as Texture | null },
    serpentPlayer: { value: 0 },
    serpentBehind: { value: OBSTACLE_BEHIND },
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
    // The head is not waited for: it is fetched after the run begins (see beginHead).
    this.ready = Promise.all([this.load(), this.obstacles.ready]).then(
      () => {},
    );
  }

  /**
   * Dev only: slide the stones back `metres` along the path, toward the player, while the path and everything else stay put
   * (a looping picture of a run: one segment's length is one whole loop, as the segment repeats).
   */
  scroll(metres: number) {
    this.uniforms.serpentScroll.value = metres;
  }

  /** Start fetching the head, the biggest file, in the background (call once the run has begun). */
  beginHead() {
    this.head.begin();
  }

  /**
   * Each frame once the run has begun: get the head ready to be drawn (see SerpentHead.prepare). True when it is drawn,
   * or never will be (it did not load), so nothing needs to wait for it any more.
   */
  prepareHead(renderer: WebGLRenderer, camera: Camera, scene: Scene): boolean {
    return this.head.prepare(renderer, camera, scene) || this.head.failed;
  }

  private async load() {
    const gltf = await loadModel(SERPENT_FILE);
    await shrinkTextures(gltf.scene, quality.profile.textureScale.body);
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
      // The roughness image is grey: it is not a metalness map too (and it is left unsharpened below: grey has no detail
      // to lose at a low angle).
      material.metalnessMap = null;
      for (const map of [material.map, material.normalMap]) {
        if (map) map.anisotropy = quality.profile.anisotropy;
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

  /** Where the last curve starts, in metres along: worked back from the head. */
  private curveStart(): number {
    const k = this.settings;
    return (
      this.headAt -
      k.SERPENT_FINAL_STRAIGHT -
      k.SERPENT_CURVE_RADIUS * k.SERPENT_CURVE_TURN * DEG
    );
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
    const start = this.curveStart();
    if (s <= start) {
      // The winding dies away before the last curve.
      const calm = 1 - smoothstep(start - k.SERPENT_CALM, start, s);
      return out.set(
        calm *
          (k.SERPENT_SWAY * Math.sin(s * sway + 1.3) +
            k.SERPENT_WIGGLE * Math.sin(s * wiggle + 0.4)),
        calm *
          (k.SERPENT_RISE * Math.sin(s * rise) +
            k.SERPENT_RISE2 * Math.sin(s * rise2 + 2.0)),
        -s,
      );
    }
    // The last curve, to the left, climbing; then straight on to the head.
    const radius = k.SERPENT_CURVE_RADIUS;
    const turn = k.SERPENT_CURVE_TURN * DEG;
    const arc = radius * turn;
    const u = s - start;
    const a = Math.min(u, arc) / radius;
    const on = Math.max(u - arc, 0);
    return out.set(
      radius * (Math.cos(a) - 1) - on * Math.sin(turn),
      k.SERPENT_CURVE_CLIMB * smoothstep(0, arc, u),
      -start - radius * Math.sin(a) - on * Math.cos(turn),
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

  /** Where the head's eyes look from, in the world (for the view at the end of the run). */
  get gaze(): Vector3 {
    return this.head.gaze;
  }

  /**
   * Each frame: draw the stretch round the player, `player` metres along, up to the head at `wantHeadAt` metres;
   * `eye` is where the camera is.
   */
  update(player: number, wantHeadAt: number, eye: Vector3) {
    // The head joins the body where a segment ends, so there is no gap between them. Rounded by the segment's
    // known length, not the loaded model's: the last curve is worked back from here, and the obstacles are placed
    // along it while the model may still be loading, so it must not move once they are.
    const headAt = Math.floor(wantHeadAt / SERPENT_SEGMENT) * SERPENT_SEGMENT;
    this.headAt = headAt;
    const k = this.settings;
    const u = this.uniforms;
    // Segments by number: the near ones from just behind the player, the far ones after them, all ending where the
    // head begins.
    const first = Math.floor((player - k.SERPENT_BEHIND) / this.length);
    const end = Math.min(
      first +
        Math.min(
          CAPACITY,
          Math.ceil((k.SERPENT_BEHIND + k.SERPENT_AHEAD * 0.98) / this.length) +
            1,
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
    // The eyes glow brighter as the runner nears the end of the run.
    const toEnd = headAt - SERPENT_HEAD_GAP - player;
    const glow =
      SERPENT_EYES_GLOW +
      (SERPENT_EYES_GLOW_END - SERPENT_EYES_GLOW) *
        smoothstep(SERPENT_EYES_NEAR, 0, toEnd);
    this.head.update(
      headAt,
      this.placeAt,
      eye,
      glow + ENDING_EYES_FLARE * this.flare,
      this.red,
    );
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
    // Obstacles from just behind the player (the shader cuts them past OBSTACLE_BEHIND; the extra metres are an
    // obstacle's own length) to the end of the drawn body.
    this.obstacles.update(
      player - OBSTACLE_BEHIND - OBSTACLE_REACH,
      Math.min(headAt, player + k.SERPENT_AHEAD * 0.98),
    );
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
    u.serpentEnd.value.set(
      this.curveStart(),
      k.SERPENT_CURVE_RADIUS,
      k.SERPENT_CURVE_TURN * DEG,
      k.SERPENT_CURVE_CLIMB,
    );
    u.serpentCalm.value = Math.max(1, k.SERPENT_CALM);
    u.serpentRise.value.set(
      k.SERPENT_RISE,
      (2 * Math.PI) / k.SERPENT_RISE_WAVE,
      k.SERPENT_RISE2,
      (2 * Math.PI) / k.SERPENT_RISE2_WAVE,
    );
  }

  /** Draw the head in full for a moment (see SerpentHead.setWarm). */
  warm(on: boolean) {
    this.head.setWarm(on);
  }

  /** Apply a quality level (see constants/quality.ts): how far ahead the body is drawn, and how far in full stone. */
  setLevel(level: Level) {
    this.settings.SERPENT_AHEAD = level.ahead;
    this.settings.SERPENT_NEAR = level.near;
  }

  /**
   * For the sun's shafts: draw the body as plain black (it blocks the sun's light), or as itself. With `light`, the
   * near stones and the head are left out of the mask altogether (the shafts of a weaker device): only the far body
   * and the obstacles block the beams, which at a quarter of the screen's size is hardly different.
   */
  setMask(on: boolean, light = false) {
    this.uniforms.serpentMask.value = on ? 1 : 0;
    const hide = on && light;
    for (const mesh of this.near) mesh.visible = !hide;
    this.head.setMasked(hide);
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
