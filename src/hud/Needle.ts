import { type CanvasTexture, Group, Mesh, type ShaderMaterial } from "three";
import {
  DESIGN_W,
  DIAL_CX,
  DIAL_CY,
  DIAL_HALF,
  NEEDLE_MARGIN,
} from "../constants";
import { NEEDLE_BOX, paintNeedle } from "./art/dial";
import { FADE_FRAG, canvasTexture, hudMaterial, quad } from "./gl";
import { toScreen } from "./layout";
import type { View } from "./types";

const point = { x: 0, y: 0 };

/**
 * The balance dial's needle: one painted quad hanging from a pivot at the dial's centre, turned each frame.
 *
 * It is painted at twice the screen's resolution, because turning it resamples the texture anyway.
 */
export class Needle {
  /** Add this to the HUD's root. */
  readonly pivot = new Group();
  private canvas = document.createElement("canvas");
  private texture: CanvasTexture = canvasTexture(this.canvas);
  private material: ShaderMaterial = hudMaterial(FADE_FRAG, {
    map: { value: this.texture },
    fade: { value: 1 },
  });
  private mesh = new Mesh(quad(), this.material);

  constructor() {
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
    this.pivot.add(this.mesh);
  }

  /** `s`: how much larger the top is drawn, about its middle (see `topScales`). */
  layout(v: View, s = 1) {
    const [x0, y0, x1, y1] = NEEDLE_BOX;
    const { canvas } = this;
    const scale = v.k * 2 * s;
    canvas.width = Math.ceil((x1 - x0) * scale);
    canvas.height = Math.ceil((y1 - y0) * scale);
    // A resized canvas needs a fresh GPU texture.
    this.texture.dispose();
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
      paintNeedle(ctx);
    }
    this.texture.needsUpdate = true;

    // The pivot sits at the dial's centre; the quad is placed relative to it, in screen pixels.
    const middle = DESIGN_W / 2;
    toScreen(v, "top", middle + (DIAL_CX - middle) * s, DIAL_CY * s, point);
    this.pivot.position.set(point.x, point.y, 0);
    const size = (v.k / v.dpr) * s;
    this.mesh.position.set((x0 - DIAL_CX) * size, (y0 - DIAL_CY) * size, 0);
    this.mesh.scale.set((x1 - x0) * size, (y1 - y0) * size, 1);
  }

  /** How much of the needle shows, 0 to 1. */
  fade(amount: number) {
    this.material.uniforms.fade.value = amount;
  }

  /** Point at `balance` (-1 to 1). The HUD's root is flipped, so a positive turn is clockwise on screen. */
  turn(balance: number) {
    this.pivot.rotation.z =
      (balance * (DIAL_HALF - NEEDLE_MARGIN) * Math.PI) / 180;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.texture.dispose();
    this.material.dispose();
  }
}
