import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Camera,
  type CubeTexture,
  CustomBlending,
  LinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { SHAFT_STRENGTH, SHAFT_TINT } from "../constants";
import {
  BLUR_FRAG,
  COMPOSITE_FRAG,
  FLAT_VERT,
  MASK_FRAG,
  SHAFT_VERT,
} from "./shaders/shafts";

/** The shafts are worked out at this fraction of the screen's size: they are soft, so it does not show. */
const SCALE = 0.25;

/** Scratch values, so nothing is allocated per frame. */
const toSun = new Vector3();
const forward = new Vector3();

/**
 * The sun's shafts: beams of light from the sun through the gaps in the clouds and past anything solid in front of
 * it, added over the finished world (see shaders/shafts.ts for the three passes). Cheap: two small passes at a
 * quarter of the screen's size and one texture lookup a pixel to add them.
 */
export class SunShafts {
  /** How bright the beams are added, and their colour (linear r, g, b). */
  strength = SHAFT_STRENGTH;
  readonly tint = new Vector3(...SHAFT_TINT);
  private mask = new WebGLRenderTarget(1, 1, {
    magFilter: LinearFilter,
    minFilter: LinearFilter,
  });
  private blurred = new WebGLRenderTarget(1, 1, {
    magFilter: LinearFilter,
    minFilter: LinearFilter,
    depthBuffer: false,
  });
  private triangle = new BufferGeometry();
  private maskPass: Mesh;
  private blurPass: Mesh;
  private compositePass: Mesh;
  private compositeMaterial: ShaderMaterial;
  private flat = new Camera();
  private sunUv = new Vector2();

  /** cloudMap, cloudTurn and sunDir are the sky's own, shared. */
  constructor(
    cloudMap: Texture,
    cloudTurn: Vector2,
    private sunDir: Vector3,
  ) {
    this.triangle.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    );
    const pass = (material: ShaderMaterial) => {
      const mesh = new Mesh(this.triangle, material);
      mesh.frustumCulled = false;
      return mesh;
    };
    this.maskPass = pass(
      new ShaderMaterial({
        vertexShader: SHAFT_VERT,
        fragmentShader: MASK_FRAG,
        uniforms: {
          viewToWorld: { value: new Matrix4() },
          clipToView: { value: new Matrix4() },
          cloudMap: { value: cloudMap as CubeTexture },
          cloudTurn: { value: cloudTurn },
          sunDir: { value: sunDir },
          time: { value: 0 },
        },
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.blurPass = pass(
      new ShaderMaterial({
        vertexShader: FLAT_VERT,
        fragmentShader: BLUR_FRAG,
        uniforms: {
          mask: { value: this.mask.texture },
          sunUv: { value: this.sunUv },
        },
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.compositeMaterial = new ShaderMaterial({
      vertexShader: FLAT_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        shafts: { value: this.blurred.texture },
        tint: { value: this.tint },
        strength: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      // Added on top of the frame.
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
    });
    this.compositePass = pass(this.compositeMaterial);
  }

  /** Size the passes for a drawing buffer of `width` x `height` pixels. */
  setSize(width: number, height: number) {
    const w = Math.max(1, Math.round(width * SCALE));
    const h = Math.max(1, Math.round(height * SCALE));
    this.mask.setSize(w, h);
    this.blurred.setSize(w, h);
  }

  /**
   * Add the shafts over the frame just drawn. `world` is drawn again into the mask, with `blackOut(true)` first:
   * everything in it must then draw itself plain black, so solid things block the sun's light (`blackOut(false)`
   * puts it back). `sky` is hidden for that, as the mask draws the sky itself. With `light`, the mask leaves out the
   * near body, the head and the hands (the cheaper shafts of a weaker device).
   */
  render(
    renderer: WebGLRenderer,
    world: Scene,
    sky: { visible: boolean },
    camera: PerspectiveCamera,
    seconds: number,
    light: boolean,
    blackOut: (on: boolean, light: boolean) => void,
  ) {
    // Where the sun is on screen, and how much of it faces the camera: the shafts fade as it leaves the view.
    camera.getWorldDirection(forward);
    const facing = forward.dot(this.sunDir);
    toSun.copy(this.sunDir).multiplyScalar(1000).add(camera.position);
    toSun.project(camera);
    const off = Math.max(Math.abs(toSun.x), Math.abs(toSun.y));
    const strength =
      smooth(0.1, 0.45, facing) * (1 - smooth(1.1, 1.8, off)) * this.strength;
    this.compositeMaterial.uniforms.strength.value = strength;
    if (strength <= 0.001) return;
    this.sunUv.set(toSun.x * 0.5 + 0.5, toSun.y * 0.5 + 0.5);

    const mask = this.maskPass.material as ShaderMaterial;
    mask.uniforms.viewToWorld.value = camera.matrixWorld;
    mask.uniforms.clipToView.value = camera.projectionMatrixInverse;
    mask.uniforms.time.value = seconds;

    // 1. The mask: the sun's glow through the clouds, then the world over it in black.
    renderer.setRenderTarget(this.mask);
    renderer.clear();
    renderer.render(this.maskPass, this.flat);
    const skyShown = sky.visible;
    sky.visible = false;
    blackOut(true, light);
    renderer.render(world, camera);
    blackOut(false, light);
    sky.visible = skyShown;

    // 2. Smear it into beams toward the sun.
    renderer.setRenderTarget(this.blurred);
    renderer.render(this.blurPass, this.flat);

    // 3. Add the beams to the frame.
    renderer.setRenderTarget(null);
    renderer.render(this.compositePass, this.flat);
  }

  dispose() {
    this.mask.dispose();
    this.blurred.dispose();
    this.triangle.dispose();
    (this.maskPass.material as ShaderMaterial).dispose();
    (this.blurPass.material as ShaderMaterial).dispose();
    this.compositeMaterial.dispose();
  }
}

/** 0 below a, 1 above b, smooth between. */
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
