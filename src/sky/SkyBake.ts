import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  ShaderMaterial,
  type Vector3,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from "three";
import {
  SEA_DEPTH,
  SKY_AIR_SIZE,
  SKY_ALTITUDE_KM,
  SKY_BAKE_SIZE,
  SKY_BAKE_STRIPS,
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

/**
 * Bakes the far sky into two cube maps behind the loading screen: the air (small: it is smooth), then the clouds
 * (large), one face of the air or one strip of a cloud face per call, so no single frame holds the GPU for long.
 * Once done, the sky costs two texture lookups a pixel.
 */
export class SkyBake {
  readonly air = cubeTarget(SKY_AIR_SIZE);
  readonly clouds = cubeTarget(SKY_BAKE_SIZE);
  private airMaterial: ShaderMaterial;
  private cloudMaterial: ShaderMaterial;
  private mesh: Mesh;
  private camera = new Camera();
  private next = 0;
  private readonly total = 6 + 6 * SKY_BAKE_STRIPS;

  constructor(sunDir: Vector3) {
    const triangle = new BufferGeometry();
    triangle.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    );
    const material = (fragmentShader: string, size: number) =>
      new ShaderMaterial({
        vertexShader: BAKE_VERT,
        fragmentShader,
        uniforms: {
          face: { value: 0 },
          size: { value: size },
          sunDir: { value: sunDir },
          sunE: { value: SUN_IRRADIANCE },
          altitude: { value: SKY_ALTITUDE_KM },
          seaTop: { value: -SEA_DEPTH / 1000 },
        },
        depthTest: false,
        depthWrite: false,
      });
    this.airMaterial = material(AIR_FRAG, SKY_AIR_SIZE);
    this.cloudMaterial = material(CLOUD_FRAG, SKY_BAKE_SIZE);
    this.mesh = new Mesh(triangle, this.airMaterial);
    this.mesh.frustumCulled = false;
  }

  /**
   * Start the bake over, for a new sun (the sun's direction is shared, so it is already updated) or a new depth of
   * the sea of clouds, in metres. The old sky stays on show while the new one is baked over it.
   */
  restart(seaDepth: number) {
    this.next = 0;
    this.airMaterial.uniforms.seaTop.value = -seaDepth / 1000;
    this.cloudMaterial.uniforms.seaTop.value = -seaDepth / 1000;
  }

  /** How much of the bake is done, 0 to 1. */
  get progress(): number {
    return this.next / this.total;
  }

  get done(): boolean {
    return this.next >= this.total;
  }

  /** Bake the next piece. The renderer is left drawing to the screen again. */
  step(renderer: WebGLRenderer) {
    if (this.done) return;
    if (this.next < 6) {
      const face = this.next;
      this.mesh.material = this.airMaterial;
      this.airMaterial.uniforms.face.value = face;
      renderer.setRenderTarget(this.air, face);
    } else {
      const i = this.next - 6;
      const face = Math.floor(i / SKY_BAKE_STRIPS);
      const h = SKY_BAKE_SIZE / SKY_BAKE_STRIPS;
      this.mesh.material = this.cloudMaterial;
      this.cloudMaterial.uniforms.face.value = face;
      this.clouds.scissor.set(0, (i % SKY_BAKE_STRIPS) * h, SKY_BAKE_SIZE, h);
      this.clouds.scissorTest = true;
      renderer.setRenderTarget(this.clouds, face);
    }
    renderer.render(this.mesh, this.camera);
    renderer.setRenderTarget(null);
    this.next++;
  }

  dispose() {
    this.air.dispose();
    this.clouds.dispose();
    this.airMaterial.dispose();
    this.cloudMaterial.dispose();
    this.mesh.geometry.dispose();
  }
}
