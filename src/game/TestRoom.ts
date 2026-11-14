import {
  BoxGeometry,
  CanvasTexture,
  Color,
  Fog,
  GridHelper,
  InstancedMesh,
  type Material,
  MeshBasicMaterial,
  Object3D,
  SRGBColorSpace,
  Scene,
  type Texture,
} from "three";
import {
  FOG_FAR,
  FOG_NEAR,
  GRID_CELL,
  GRID_DIVISIONS,
  GRID_SIZE,
  PYLON_GAP,
  PYLON_HEIGHT,
  PYLON_OFFSET,
  PYLON_PAIRS,
  PYLON_WIDTH,
} from "../constants";

/** A sunrise sky as a small vertical gradient: enough behind the glass to judge the HUD against. */
function skyTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, "#3f5596");
    g.addColorStop(0.22, "#6f7fbe");
    g.addColorStop(0.42, "#a99ccc");
    g.addColorStop(0.56, "#e0b0c4");
    g.addColorStop(0.66, "#f8cfa6");
    g.addColorStop(0.72, "#c9a0b4");
    g.addColorStop(1, "#3a3050");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 512);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * The world, for now: a test room. A grid floor under a sunrise sky that scrolls past as the player runs, with
 * pylons on both sides for a sense of speed. The serpent replaces it.
 *
 * Nothing is created per frame: the grid hops along with the camera and the pylons are one instanced mesh whose
 * instances are moved ahead as they fall behind.
 */
export class TestRoom {
  readonly scene = new Scene();
  private sky: Texture = skyTexture();
  private grid = new GridHelper(GRID_SIZE, GRID_DIVISIONS, 0x8a7a9a, 0x5a5078);
  private pylons = new InstancedMesh(
    new BoxGeometry(PYLON_WIDTH, PYLON_HEIGHT, PYLON_WIDTH),
    new MeshBasicMaterial({ color: 0x8f7d68 }),
    PYLON_PAIRS * 2,
  );
  private scratch = new Object3D();

  constructor() {
    this.scene.background = this.sky;
    this.scene.fog = new Fog(new Color(0xc9a0b4), FOG_NEAR, FOG_FAR);
    this.scene.add(this.grid, this.pylons);
  }

  /** Keep the room around the camera, which is at `z` along the run (it runs toward negative z). */
  update(z: number) {
    // The grid hops one cell at a time, so its lines look fixed in the world.
    this.grid.position.z = Math.round(z / GRID_CELL) * GRID_CELL;
    // Pylons are recycled: always the nearest ones ahead of and just behind the camera.
    const first = Math.ceil(z / PYLON_GAP) * PYLON_GAP + PYLON_GAP;
    const o = this.scratch;
    for (let i = 0; i < PYLON_PAIRS; i++) {
      const pz = first - i * PYLON_GAP;
      o.position.set(-PYLON_OFFSET, PYLON_HEIGHT / 2, pz);
      o.updateMatrix();
      this.pylons.setMatrixAt(i * 2, o.matrix);
      o.position.set(PYLON_OFFSET, PYLON_HEIGHT / 2, pz);
      o.updateMatrix();
      this.pylons.setMatrixAt(i * 2 + 1, o.matrix);
    }
    this.pylons.instanceMatrix.needsUpdate = true;
  }

  /** Dev only: show a picture in place of the room, to compare the HUD against a design. */
  showPicture(picture: Texture) {
    this.scene.background = picture;
    this.scene.fog = null;
    this.grid.visible = false;
    this.pylons.visible = false;
  }

  dispose() {
    this.pylons.geometry.dispose();
    (this.pylons.material as Material).dispose();
    this.grid.geometry.dispose();
    (this.grid.material as Material).dispose();
    this.sky.dispose();
  }
}
