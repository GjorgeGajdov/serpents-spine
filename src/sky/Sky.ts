import {
  BackSide,
  type DataTexture,
  Group,
  MathUtils,
  Mesh,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";
import {
  CLOUD_DRIFT,
  SEA_BANK_SIZE,
  SEA_BILLOW_SIZE,
  SEA_DEPTH,
  SEA_HAZE,
  SEA_REACH,
  SEA_SHADE_LIGHT,
  SEA_SKY_LIGHT,
  SEA_STEPS,
  SEA_SUN_LIGHT,
  SEA_THICKNESS,
  SEA_WIND_X,
  SEA_WIND_Z,
  SKY_ALTITUDE_KM,
  SUN_AZIMUTH,
  SUN_ELEVATION,
} from "../constants";
import { SkyBake } from "./SkyBake";
import { SunShafts } from "./SunShafts";
import { Wisps } from "./Wisps";
import { sunlightAt } from "./air";
import { seaNoiseTexture } from "./seaNoise";
import { DOME_FRAG, DOME_VERT } from "./shaders/dome";

/** The dome's radius, in metres: well inside the camera's far plane. */
const DOME_RADIUS = 300;
/** Past this distance along a ray, the sea is all haze and is not marched. */
const SEA_FAR = 60000;

/** GLSL for a number, always with a decimal point. */
const glsl = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

/**
 * The sky: a dawn over a sea of clouds. Add `object` to the scene; call `bake` each frame until `baked`, then
 * `update` each frame.
 *
 * - The far sky is baked once (SkyBake): the air, and the clouds with the sun's shafts through them. The clouds
 *   are turned slowly round the player as they are drawn, so they drift while the air and the sun stay put.
 * - The sun's disc and glare are drawn live, so they stay sharp.
 * - The sea of clouds is marched live in the dome's shader, in world space, so it passes beneath the player as
 *   they run and drifts in the wind.
 * - Wisps of cloud stream past close by (Wisps).
 * - The sun's shafts are added over the finished world (SunShafts): call `drawShafts` after drawing it.
 */
export class Sky {
  readonly object = new Group();
  /** Toward the sun, in world space. */
  readonly sunDir = new Vector3();
  private bakeJob: SkyBake;
  private noise: DataTexture = seaNoiseTexture();
  private dome: Mesh;
  private material: ShaderMaterial;
  private wisps: Wisps;
  private shafts: SunShafts;
  private wind = new Vector2();
  private cloudTurn = new Vector2(1, 0);
  private seconds = 0;

  constructor() {
    const az = MathUtils.degToRad(SUN_AZIMUTH);
    const el = MathUtils.degToRad(SUN_ELEVATION);
    // The run goes toward -z; the sun is to the left of it (-x).
    this.sunDir.set(
      -Math.sin(az) * Math.cos(el),
      Math.sin(el),
      -Math.cos(az) * Math.cos(el),
    );
    this.bakeJob = new SkyBake(this.sunDir);

    this.material = new ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      defines: {
        SEA_TOP: glsl(-SEA_DEPTH),
        SEA_THICKNESS: glsl(SEA_THICKNESS),
        SEA_BANK: glsl(SEA_BANK_SIZE),
        SEA_BILLOW: glsl(SEA_BILLOW_SIZE),
        SEA_STEPS: SEA_STEPS,
        SEA_REACH: glsl(SEA_REACH),
        SEA_FAR: glsl(SEA_FAR),
        SEA_HAZE: glsl(SEA_HAZE),
      },
      uniforms: {
        airMap: { value: this.bakeJob.air.texture },
        cloudMap: { value: this.bakeJob.clouds.texture },
        seaNoise: { value: this.noise },
        sunDir: { value: this.sunDir },
        sunRadiance: {
          value: sunlightAt(SKY_ALTITUDE_KM, this.sunDir, new Vector3()),
        },
        cloudTurn: { value: this.cloudTurn },
        wind: { value: this.wind },
        pixelAngle: { value: 0.001 },
        sunLight: { value: new Vector3(...SEA_SUN_LIGHT) },
        skyLight: { value: new Vector3(...SEA_SKY_LIGHT) },
        shadeLight: { value: new Vector3(...SEA_SHADE_LIGHT) },
      },
      side: BackSide,
      depthTest: false,
      depthWrite: false,
    });
    this.dome = new Mesh(
      new SphereGeometry(DOME_RADIUS, 48, 24),
      this.material,
    );
    // Always drawn, and drawn first: everything else is in front of the sky.
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;

    this.wisps = new Wisps(this.noise, this.sunDir);
    this.object.add(this.dome, this.wisps.object);
    this.shafts = new SunShafts(
      this.bakeJob.clouds.texture,
      this.cloudTurn,
      this.sunDir,
    );
  }

  /** Size the sky's screen passes for a drawing buffer of `width` x `height` pixels. */
  setSize(width: number, height: number) {
    this.shafts.setSize(width, height);
  }

  /** After the world (with this sky in it) is drawn: add the sun's shafts over it. */
  drawShafts(renderer: WebGLRenderer, world: Scene, camera: PerspectiveCamera) {
    if (!this.object.visible) return;
    this.shafts.render(renderer, world, this.object, camera, this.seconds);
  }

  /** How much of the bake is done, 0 to 1. */
  get progress(): number {
    return this.bakeJob.progress;
  }

  get baked(): boolean {
    return this.bakeJob.done;
  }

  /** Bake the next piece of the far sky. Cheap to call once it is done. */
  bake(renderer: WebGLRenderer) {
    this.bakeJob.step(renderer);
  }

  /**
   * Each frame: the wind moves the sea and the wisps, the far clouds turn, and the shader learns how much of the
   * world a pixel covers. `seconds` is the clock.
   */
  update(camera: PerspectiveCamera, heightPx: number, seconds: number) {
    this.seconds = seconds;
    this.wind.set(SEA_WIND_X * seconds, SEA_WIND_Z * seconds);
    const turn = MathUtils.degToRad(CLOUD_DRIFT * seconds);
    this.cloudTurn.set(Math.cos(turn), Math.sin(turn));
    this.wisps.update(seconds);
    const fov = MathUtils.degToRad(camera.fov);
    this.material.uniforms.pixelAngle.value =
      (2 * Math.tan(fov / 2)) / Math.max(1, heightPx);
  }

  dispose() {
    this.bakeJob.dispose();
    this.wisps.dispose();
    this.shafts.dispose();
    this.noise.dispose();
    this.material.dispose();
    this.dome.geometry.dispose();
  }
}
