import {
  Color,
  Mesh,
  MeshNormalMaterial,
  PerspectiveCamera,
  Scene,
  TorusKnotGeometry,
  WebGLRenderer,
} from "three";

/** Placeholder scene: proves the three.js + React + Vite pipeline works. */
export class Game {
  private renderer = new WebGLRenderer({ antialias: true });
  private scene = new Scene();
  private camera = new PerspectiveCamera(60, 1, 0.1, 1000);
  private knot = new Mesh(
    new TorusKnotGeometry(1, 0.3, 128, 16),
    new MeshNormalMaterial(),
  );
  private raf = 0;

  constructor(private host: HTMLElement) {
    this.scene.background = new Color(0x0b0b14);
    this.scene.add(this.knot);
    this.camera.position.z = 4;
    host.appendChild(this.renderer.domElement);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    window.addEventListener("resize", this.resize);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  private resize = () => {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private frame = (t: number) => {
    this.knot.rotation.set(t * 0.0004, t * 0.0007, 0);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    this.knot.geometry.dispose();
    this.knot.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
