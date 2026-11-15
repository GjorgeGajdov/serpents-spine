import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Fog,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Scene,
  type Texture,
} from "three";
import {
  FOG_COLOR,
  FOG_FAR,
  FOG_NEAR,
  GRID_CELL,
  PYLON_GAP,
  PYLON_HEIGHT,
  PYLON_OFFSET,
  PYLON_PAIRS,
  PYLON_WIDTH,
  WALK_LENGTH,
  WALK_WIDTH,
} from "../constants";

/** The room's colours: the walkway's deck and lines, and the posts. */
const DECK = 0x6a5f7c;
const LINES = 0x9a86b0;
const POSTS = 0x8f7d68;

/** The walkway's grid: lines along it and across it, centred on the origin. */
function walkwayLines(): BufferGeometry {
  const points: number[] = [];
  const half = WALK_WIDTH / 2;
  const len = WALK_LENGTH / 2;
  for (let x = -half; x <= half + 1e-6; x += GRID_CELL)
    points.push(x, 0, -len, x, 0, len);
  for (let z = -len; z <= len + 1e-6; z += GRID_CELL)
    points.push(-half, 0, z, half, 0, z);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  return geometry;
}

/**
 * The world, for now: a test room. A narrow walkway hung over the sea of clouds, with posts along both edges for a
 * sense of speed. The serpent replaces it. The sky is not part of it (see sky/Sky.ts).
 *
 * Nothing is created per frame: the walkway hops along with the camera and the posts are one instanced mesh whose
 * instances are moved ahead as they fall behind.
 */
export class TestRoom {
  readonly scene = new Scene();
  private walkway = new Group();
  private deck = new Mesh(
    new PlaneGeometry(WALK_WIDTH, WALK_LENGTH),
    new MeshBasicMaterial({ color: DECK }),
  );
  private lines = new LineSegments(
    walkwayLines(),
    new LineBasicMaterial({ color: LINES }),
  );
  private pylons = new InstancedMesh(
    new BoxGeometry(PYLON_WIDTH, PYLON_HEIGHT, PYLON_WIDTH),
    new MeshBasicMaterial({ color: POSTS }),
    PYLON_PAIRS * 2,
  );
  private scratch = new Object3D();

  constructor() {
    this.scene.fog = new Fog(new Color(FOG_COLOR), FOG_NEAR, FOG_FAR);
    this.deck.rotation.x = -Math.PI / 2;
    this.lines.position.y = 0.005;
    this.walkway.add(this.deck, this.lines);
    this.scene.add(this.walkway, this.pylons);
  }

  /**
   * The room is not lit, so it is dimmed by hand as the light fades: `dusk` from 0 (the start's light) to 1 (dusk,
   * when the camera's exposure is up and an unlit room would glow).
   */
  setDusk(dusk: number) {
    const keep = 1 - 0.68 * dusk;
    this.deck.material.color.setHex(DECK).multiplyScalar(keep);
    this.lines.material.color.setHex(LINES).multiplyScalar(keep);
    this.pylons.material.color.setHex(POSTS).multiplyScalar(keep);
  }

  /** Keep the room around the camera, which is at `z` along the run (it runs toward negative z). */
  update(z: number) {
    // The walkway hops one cell at a time, so its lines look fixed in the world.
    this.walkway.position.z = Math.round(z / GRID_CELL) * GRID_CELL;
    // Posts are recycled: always the nearest ones ahead of and just behind the camera.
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
    this.walkway.visible = false;
    this.pylons.visible = false;
  }

  dispose() {
    this.pylons.geometry.dispose();
    this.pylons.material.dispose();
    this.deck.geometry.dispose();
    this.deck.material.dispose();
    this.lines.geometry.dispose();
    this.lines.material.dispose();
  }
}
