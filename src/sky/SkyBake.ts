import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  ShaderMaterial,
  Vector3,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from "three";
import {
  SEA_DEPTH,
  SKY_AIR_SIZE,
  SKY_ALTITUDE_KM,
  SKY_BAKE_SIZE,
} from "../constants";
import { SUN_IRRADIANCE } from "./air";
import { AIR_FRAG, BAKE_VERT, CLOUD_FRAG } from "./shaders/bake";

/** A cube map of linear light, read with filtering. */
function cubeTarget(size: number) {
  return new WebGLCubeRenderTarget(size, {
    type: HalfFloatType,
    magFilter: LinearFilter,
    minFilter: LinearFilter,
    generateMipmaps: false,
    depthBuffer: false,
  });
}

/** One bake of the clouds, for one sun: worked through a few rows of pixels at a time. */
class CloudJob {
  readonly target = cubeTarget(SKY_BAKE_SIZE);
  /** The sun this bake is lit by. */
  readonly sunDir = new Vector3();
  /** Rows done, counting through all six faces. */
  row = 6 * SKY_BAKE_SIZE;
  /** Set when the job has been finished at least once, so its picture can be shown. */
  ready = false;

  get done(): boolean {
    return this.row >= 6 * SKY_BAKE_SIZE;
  }

  restart(sunDir: Vector3) {
    this.sunDir.copy(sunDir);
    this.row = 0;
  }
}

/**
 * Bakes the far sky into cube maps a piece at a time, so no frame holds the GPU for long:
 * - The air, for the sun where it is now. It is small and smooth, and is baked again a face a frame whenever the
 *   sun has moved, so the sky's colour follows the setting sun.
 * - The clouds, twice: lit by the sun at the start of the run, and lit by the sun at its end. The sky shows a
 *   blend of the two. The start is baked behind the loading screen; the end is baked in thin slices while the
 *   game runs, long before the sun has sunk far enough to need it.
 */
export class SkyBake {
  readonly air = cubeTarget(SKY_AIR_SIZE);
  readonly start = new CloudJob();
  readonly end = new CloudJob();
  private airMaterial: ShaderMaterial;
  private cloudMaterial: ShaderMaterial;
  private mesh: Mesh;
  private camera = new Camera();
  /** The next air face to bake; 6 when the air is up to date. */
  private airFace = 0;
  /** Counts finished bakes of the air, so what is made from it (the light it casts) knows when to follow. */
  airVersion = 0;

  /** `sunDir` is the sun where it is now (shared, so the air follows it). */
  constructor(sunDir: Vector3) {
    const triangle = new BufferGeometry();
    triangle.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    );
    const material = (
      fragmentShader: string,
      size: number,
      sun: Vector3,
    ): ShaderMaterial =>
      new ShaderMaterial({
        vertexShader: BAKE_VERT,
        fragmentShader,
        uniforms: {
          face: { value: 0 },
          size: { value: size },
          sunDir: { value: sun },
          sunE: { value: SUN_IRRADIANCE },
          altitude: { value: SKY_ALTITUDE_KM },
          seaTop: { value: -SEA_DEPTH / 1000 },
        },
        depthTest: false,
        depthWrite: false,
      });
    this.airMaterial = material(AIR_FRAG, SKY_AIR_SIZE, sunDir);
    this.cloudMaterial = material(CLOUD_FRAG, SKY_BAKE_SIZE, new Vector3());
    this.mesh = new Mesh(triangle, this.airMaterial);
    this.mesh.frustumCulled = false;
  }

  /** Bake the air again, for the sun where it is now. */
  restartAir() {
    this.airFace = 0;
  }

  /** The depth of the sea of clouds the towers stand on, in metres. Restart the bakes after changing it. */
  setSeaDepth(depth: number) {
    this.airMaterial.uniforms.seaTop.value = -depth / 1000;
    this.cloudMaterial.uniforms.seaTop.value = -depth / 1000;
  }

  /** The air and the start's clouds are ready: the sky can be shown. */
  get ready(): boolean {
    return this.airFace >= 6 && this.start.ready;
  }

  /** How much of what is needed to show the sky is done, 0 to 1 (for the loading bar). */
  get progress(): number {
    const clouds = this.start.ready ? 1 : this.start.row / (6 * SKY_BAKE_SIZE);
    return (Math.min(this.airFace, 6) / 6) * 0.1 + clouds * 0.9;
  }

  /** Nothing is left to bake. */
  get idle(): boolean {
    return this.airFace >= 6 && this.start.done && this.end.done;
  }

  /**
   * Bake the next pieces: an air face if the air is behind, and `rows` rows of clouds (the start's before the
   * end's). The renderer is left drawing to the screen again.
   */
  step(renderer: WebGLRenderer, rows: number) {
    if (this.airFace < 6) {
      this.mesh.material = this.airMaterial;
      this.airMaterial.uniforms.face.value = this.airFace;
      renderer.setRenderTarget(this.air, this.airFace);
      renderer.render(this.mesh, this.camera);
      this.airFace++;
      if (this.airFace === 6) this.airVersion++;
    }
    const job = !this.start.done
      ? this.start
      : !this.end.done
        ? this.end
        : null;
    if (job) {
      const face = Math.floor(job.row / SKY_BAKE_SIZE);
      const y = job.row % SKY_BAKE_SIZE;
      const h = Math.min(rows, SKY_BAKE_SIZE - y);
      this.mesh.material = this.cloudMaterial;
      this.cloudMaterial.uniforms.face.value = face;
      this.cloudMaterial.uniforms.sunDir.value = job.sunDir;
      job.target.scissor.set(0, y, SKY_BAKE_SIZE, h);
      job.target.scissorTest = true;
      renderer.setRenderTarget(job.target, face);
      renderer.render(this.mesh, this.camera);
      job.row += h;
      if (job.done) job.ready = true;
    }
    renderer.setRenderTarget(null);
  }

  dispose() {
    this.air.dispose();
    this.start.target.dispose();
    this.end.target.dispose();
    this.airMaterial.dispose();
    this.cloudMaterial.dispose();
    this.mesh.geometry.dispose();
  }
}
