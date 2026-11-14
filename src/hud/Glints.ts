import {
  type CanvasTexture,
  type Group,
  Mesh,
  type ShaderMaterial,
} from "three";
import { GLINT_PATHS, paintGlintSprite } from "./art/lights";
import { GLINT_FRAG, canvasTexture, hudMaterial, quad } from "./gl";
import { bend, bendScale } from "./layout";
import type { GlintSpec, View } from "./types";

const point = { x: 0, y: 0 };

const WARM: GlintSpec["color"] = [1.0, 0.76, 0.42];
const AMBER: GlintSpec["color"] = [1.0, 0.72, 0.46];

/** Every moving light on the HUD. */
const GLINTS: readonly GlintSpec[] = [
  // The flare on the right lip, and the glint on the gold edge above it.
  {
    anchor: "br",
    edge: GLINT_PATHS.lipRight,
    near: [1477, 868],
    width: 190,
    height: 96,
    color: [1.0, 0.5, 0.22],
    power: 0.75,
    wander: 0.025,
    lean: 0.06,
    speed: 0.23,
  },
  {
    anchor: "br",
    edge: GLINT_PATHS.goldRight,
    near: [1557, 760],
    width: 96,
    height: 44,
    color: WARM,
    power: 0.6,
    wander: 0.03,
    lean: 0.07,
    speed: 0.31,
  },
  // Its twin on the left corner's gold edge.
  {
    anchor: "bl",
    edge: GLINT_PATHS.goldLeft,
    near: [115, 760],
    width: 96,
    height: 44,
    color: WARM,
    power: 0.5,
    wander: 0.03,
    lean: -0.07,
    speed: 0.27,
  },
  // One along the lower edge of each wing.
  {
    anchor: "top",
    edge: GLINT_PATHS.wingRight,
    near: [1442, 113],
    width: 70,
    height: 22,
    color: AMBER,
    power: 0.55,
    wander: 0.05,
    lean: 0.1,
    speed: 0.33,
  },
  {
    anchor: "top",
    edge: GLINT_PATHS.wingLeft,
    near: [230, 113],
    width: 70,
    height: 22,
    color: AMBER,
    power: 0.55,
    wander: 0.05,
    lean: -0.1,
    speed: 0.29,
  },
];

/** A glint ready to move: its spec, its mesh, and its edge as flat arrays so nothing is allocated per frame. */
interface Glint {
  spec: GlintSpec;
  mesh: Mesh;
  material: ShaderMaterial;
  /** The edge as x, y pairs, and the running length up to each point. */
  path: Float32Array;
  lengths: Float32Array;
  /** Resting place along the edge, 0 to 1. */
  home: number;
  phase: number;
}

/**
 * The lights that pass along the glass: additive sprites that drift along the mask's own edges, breathe, and
 * shift with the player's balance. They all share one small texture and one shader.
 */
export class Glints {
  private texture: CanvasTexture;
  private glints: Glint[] = [];

  constructor(root: Group) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 128;
    const ctx = sprite.getContext("2d");
    if (ctx) paintGlintSprite(ctx, 128);
    this.texture = canvasTexture(sprite);

    GLINTS.forEach((spec, index) => {
      const pts = spec.edge;
      const path = new Float32Array(pts.length * 2);
      const lengths = new Float32Array(pts.length);
      let total = 0;
      let best = 0;
      let bestD = Number.POSITIVE_INFINITY;
      pts.forEach((p, i) => {
        path[i * 2] = p[0];
        path[i * 2 + 1] = p[1];
        if (i > 0)
          total += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
        lengths[i] = total;
        const d = Math.hypot(p[0] - spec.near[0], p[1] - spec.near[1]);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      const material = hudMaterial(GLINT_FRAG, {
        map: { value: this.texture },
        color: { value: spec.color },
        power: { value: spec.power },
      });
      const mesh = new Mesh(quad(-0.5, -0.5, 0.5, 0.5), material);
      mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      root.add(mesh);
      this.glints.push({
        spec,
        mesh,
        material,
        path,
        lengths,
        home: lengths[best] / total,
        phase: index * 1.7,
      });
    });
  }

  /** Move every light. `t` is the time in seconds, `balance` -1 to 1. */
  update(v: View, balance: number, t: number) {
    const css = v.k / v.dpr;
    for (const g of this.glints) {
      const s = g.spec;
      const at =
        g.home + Math.sin(t * s.speed + g.phase) * s.wander + balance * s.lean;
      const total = g.lengths[g.lengths.length - 1];
      const want = Math.min(0.999, Math.max(0.001, at)) * total;
      let i = 1;
      while (i < g.lengths.length - 1 && g.lengths[i] < want) i++;
      const f = (want - g.lengths[i - 1]) / (g.lengths[i] - g.lengths[i - 1]);
      const ax = g.path[i * 2 - 2];
      const ay = g.path[i * 2 - 1];
      const bx = g.path[i * 2];
      const by = g.path[i * 2 + 1];
      const x = ax + (bx - ax) * f;
      const y = ay + (by - ay) * f;
      // Follow the mask's bend: placed where its edge really is, and sized as the mask is there.
      bend(v, s.anchor, x, y, point);
      g.mesh.position.set(point.x, point.y, 0);
      // Along the edge it sits on.
      g.mesh.rotation.z = Math.atan2(by - ay, bx - ax);
      const size = css * bendScale(v, s.anchor, x);
      g.mesh.scale.set(s.width * size, s.height * size, 1);
      g.material.uniforms.power.value =
        s.power * (0.78 + 0.22 * Math.sin(t * s.speed * 2.3 + g.phase * 2));
    }
  }

  dispose() {
    for (const g of this.glints) {
      g.material.dispose();
      g.mesh.geometry.dispose();
    }
    this.texture.dispose();
  }
}
