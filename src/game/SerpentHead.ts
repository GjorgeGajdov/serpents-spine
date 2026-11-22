import {
  AdditiveBlending,
  Box3,
  type Camera,
  CanvasTexture,
  Color,
  Group,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type Scene,
  Sprite,
  SpriteMaterial,
  type Texture,
  type Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";
import {
  ENDING_EYES_RED,
  ENDING_HALO,
  ENDING_HALO_STRENGTH,
  SERPENT_HEAD_FAR,
  SERPENT_HEAD_FILE,
  SERPENT_HEAD_LITE_FILE,
} from "../constants";
import { quality } from "../quality";
import { loadModel, modelFor } from "./loadModel";
import {
  HEAD_PLACE,
  SERPENT_FRAG_HEAD,
  SERPENT_HAZE_FRAG,
  SERPENT_VERT_HEAD,
} from "./shaders/serpent";
import { shrinkTextures } from "./shrinkTextures";
import type { SerpentFrame } from "./types";

/** Scratch values, so nothing is allocated per frame. */
const basis = new Matrix4();
const back = new Vector3();
const eyeAt = new Vector3();
/** How far the head reaches from the place it stands at, in metres: it is drawn until all of it has dissolved. */
const HEAD_REACH = 70;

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
 *
 * It is the biggest file, and only wanted at the very end of the run, so it is not part of the loading screen: `begin`
 * fetches it once the run has started, `prepare` (a little each frame) compiles its shaders and uploads its pictures
 * so nothing stalls when it first comes into view, and it is drawn only once `shown`.
 */
export class SerpentHead {
  readonly object = new Group();
  /** The model is in the scene (not yet drawn: see `shown`). */
  loaded = false;
  /** Fetching it failed: the game goes on without a head. */
  failed = false;
  /** Prepared, and so drawn. */
  shown = false;
  private loading: Promise<void> | null = null;
  /** Its pictures still to be uploaded to the graphics card, a few at a time (see prepare). */
  private pictures: Texture[] = [];
  private compiling = false;
  private compiled = false;
  /** Where the eyes are, in the world (updated each frame). */
  readonly gaze = new Vector3();
  private materials: MeshStandardMaterial[] = [];
  private eyes: MeshStandardMaterial[] = [];
  /** The eyes' own emissive colour, and the red they go to in the ending. */
  private eyeBase = new Color();
  private eyeRed = new Color(...ENDING_EYES_RED);
  /** Wholly dissolved into the haze (not drawn), and left out of the sun's shafts (the weaker devices' mask). */
  private gone = false;
  private masked = false;
  /** Drawn in full for a moment behind the loading screen, so its pictures upload and its shaders compile before the run. */
  private warming = false;
  private near: Object3D | null = null;
  private far: Object3D | null = null;
  private gazeNode: Object3D | null = null;
  /** A soft red halo over each eye (drawn only in the ending's flare), and where each eye is in the head's own space. */
  private halos: Sprite[] = [];
  private haloAt: Vector3[] = [];

  /** `uniforms` are the body's (Serpent): the same haze, fade and mask. */
  constructor(private uniforms: Record<string, { value: unknown }>) {
    this.object.matrixAutoUpdate = false;
  }

  /** Start fetching the model (once; later calls do nothing). It does not move the loading screen's bar. */
  begin(): void {
    if (this.loading) return;
    this.loading = this.load().catch((error) => {
      this.failed = true;
      console.warn("The serpent's head did not load", error);
    });
  }

  /**
   * Call each frame until it returns true: once the model is in, start compiling its shaders against the real scene
   * (without drawing it) and upload one of its pictures a frame, so no single frame carries the lot.
   */
  prepare(renderer: WebGLRenderer, camera: Camera, scene: Scene): boolean {
    if (this.shown) return true;
    if (!this.loaded) return false;
    if (!this.compiling) {
      this.compiling = true;
      const done = () => {
        this.compiled = true;
      };
      // The eyes' halos are hidden until the ending: shown for this one call so their shader is compiled now, not at the flare.
      for (const halo of this.halos) halo.visible = true;
      renderer.compileAsync(this.object, camera, scene).then(done, done);
    }
    const next = this.pictures.shift();
    if (next) renderer.initTexture(next);
    if (this.compiled && this.pictures.length === 0) this.shown = true;
    return this.shown;
  }

  private async load() {
    const gltf = await loadModel(
      quality.profile.liteHead
        ? modelFor(SERPENT_HEAD_LITE_FILE)
        : SERPENT_HEAD_FILE,
      false,
    );
    await shrinkTextures(gltf.scene, quality.profile.textureScale.head);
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
        for (const map of [material.map, material.normalMap]) {
          if (map) map.anisotropy = quality.profile.anisotropy;
        }
        this.haze(material);
        done.set(original, material);
        this.materials.push(material);
        if (material.emissiveMap) {
          if (this.eyes.length === 0) this.eyeBase.copy(material.emissive);
          this.eyes.push(material);
        }
      }
      mesh.material = material;
    });
    this.near = gltf.scene.getObjectByName("head") ?? null;
    this.far = gltf.scene.getObjectByName("head_far") ?? null;
    this.gazeNode = gltf.scene.getObjectByName("gaze") ?? null;
    // Every picture the head's materials use, once each (the near and far head share them).
    const pictures = new Set<Texture>();
    for (const material of this.materials)
      for (const value of Object.values(material))
        if ((value as Texture | null)?.isTexture)
          pictures.add(value as Texture);
    this.pictures = [...pictures];
    this.object.add(gltf.scene);
    this.addHalos(gltf.scene);
    this.loaded = true;
  }

  /**
   * A soft red halo over each eye, as a sprite: the eyes' own light is a small point that is lost on a screen, a halo round it
   * is seen at once. The sprites are made once, hidden until the flare, and drawn over the head without depth.
   */
  private addHalos(root: Object3D) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,170,150,1)");
    g.addColorStop(0.12, "rgba(255,60,40,0.95)");
    g.addColorStop(0.35, "rgba(230,20,10,0.45)");
    g.addColorStop(0.65, "rgba(190,0,0,0.14)");
    g.addColorStop(1, "rgba(150,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const material = new SpriteMaterial({
      map: new CanvasTexture(canvas),
      blending: AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    root.updateMatrixWorld(true);
    // The eyes are placed in the head's own space, whatever the head's place is just now.
    const inverse = new Matrix4().copy(this.object.matrixWorld).invert();
    for (const name of ["eye_r", "eye_l"]) {
      const node = root.getObjectByName(name);
      if (!node) continue;
      const centre = new Box3()
        .setFromObject(node)
        .getCenter(new Vector3())
        .applyMatrix4(inverse);
      const sprite = new Sprite(material);
      sprite.position.copy(centre);
      sprite.renderOrder = 10;
      sprite.visible = false;
      sprite.frustumCulled = false;
      this.object.add(sprite);
      this.halos.push(sprite);
      this.haloAt.push(centre);
    }
    // Its picture is uploaded with the head's, a little at a time before the run, not at the flare.
    const map = this.halos[0]?.material.map;
    if (map) this.pictures.push(map);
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
   * near or the light version for a camera at `eye`; and light the eyes by `glow`, turned `red` (0 to 1) of the way to red. (The body never moves, but the
   * dev tools can reshape it, so the head follows.)
   */
  update(
    at: number,
    place: (s: number, out: SerpentFrame) => void,
    eye: Vector3,
    glow: number,
    red = 0,
    halo = 0,
  ) {
    place(at, frame);
    // The model's +x is the serpent's right, +y its up, and -z the way the body runs.
    back.copy(frame.forward).negate();
    basis.makeBasis(frame.right, frame.up, back);
    basis.setPosition(frame.centre);
    this.object.matrix.copy(basis);
    this.object.matrixWorldNeedsUpdate = true;
    const distance = eye.distanceTo(frame.centre);
    const far = distance > SERPENT_HEAD_FAR;
    // Past the body's far fade the head is wholly dissolved into the haze: draw nothing (the head is some 60 m long).
    const fadeEnd = (this.uniforms.serpentFade.value as Vector2).y;
    this.gone = distance - HEAD_REACH > fadeEnd;
    this.object.visible = this.shown
      ? this.warming || (!this.gone && !this.masked)
      : this.warming;
    if (this.near && this.far) {
      this.near.visible = this.warming || !far;
      this.far.visible = this.warming || far;
    }
    for (const m of this.eyes) {
      m.emissiveIntensity = glow;
      m.emissive.copy(this.eyeBase).lerp(this.eyeRed, red);
    }
    // The halos grow with the distance, so they are the same size on the screen however far the runner stands.
    const lit = Math.min(1, halo * ENDING_HALO_STRENGTH);
    for (let i = 0; i < this.halos.length; i++) {
      const sprite = this.halos[i];
      sprite.visible = lit > 0.01 && this.object.visible;
      if (!sprite.visible) continue;
      eyeAt.copy(this.haloAt[i]).applyMatrix4(basis);
      const width = eye.distanceTo(eyeAt) * ENDING_HALO;
      sprite.scale.set(width, width, 1);
      sprite.material.opacity = lit;
    }
    if (this.gazeNode)
      this.gaze.copy(this.gazeNode.position).applyMatrix4(basis);
    else this.gaze.copy(frame.centre);
  }

  /**
   * Draw the head, near and far, wherever it is and the camera looks, for a few frames while loading: its pictures are
   * large, and uploaded the first time they are drawn, which would stall the run when the head first came into view.
   */
  setWarm(on: boolean) {
    this.warming = on;
    this.object.traverse((o) => {
      o.frustumCulled = !on;
    });
    if (on) {
      if (this.near) this.near.visible = true;
      if (this.far) this.far.visible = true;
      this.object.visible = true;
    }
  }

  /** Leave the head out of the shafts' mask, or put it back. */
  setMasked(masked: boolean) {
    this.masked = masked;
    this.object.visible = this.shown && !this.gone && !masked;
  }

  dispose() {
    for (const m of this.materials) m.dispose();
    this.halos[0]?.material.map?.dispose();
    this.halos[0]?.material.dispose();
  }
}
