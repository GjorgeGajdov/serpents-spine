import { type BufferGeometry, Group } from "three";
import { DIAL_CX, DIAL_CY, DIAL_HALF, NEEDLE_MARGIN } from "../constants";
import { Layer } from "./Layer";
import { NEEDLE_BOX, paintNeedle } from "./art/dial";
import { originX, originY } from "./layout";
import type { View } from "./types";

/**
 * The balance dial's needle: one painted quad hanging from a pivot at the dial's centre, turned each frame.
 *
 * It is painted at twice the screen's resolution, because turning it resamples the texture anyway.
 */
export class Needle {
  /** Add this to the HUD's root. */
  readonly pivot = new Group();
  private layer: Layer;

  constructor(unit: BufferGeometry) {
    this.layer = new Layer("top", NEEDLE_BOX, (c) => paintNeedle(c), unit, 3);
    this.pivot.add(this.layer.mesh);
  }

  layout(v: View) {
    const css = v.k / v.dpr;
    const [x0, y0, x1, y1] = NEEDLE_BOX;
    const n = this.layer;
    // Its own painting, not Layer.layout: twice the resolution, with the box's corner at the canvas's corner.
    const k2 = v.k * 2;
    n.canvas.width = Math.ceil((x1 - x0) * k2);
    n.canvas.height = Math.ceil((y1 - y0) * k2);
    n.texture.dispose();
    n.ctx.setTransform(k2, 0, 0, k2, -x0 * k2, -y0 * k2);
    n.ctx.clearRect(x0, y0, x1 - x0, y1 - y0);
    paintNeedle(n.ctx);
    n.texture.needsUpdate = true;
    // The pivot sits at the dial's centre; the quad is placed relative to it, in screen pixels.
    this.pivot.position.set(
      (originX(v, "top") + DIAL_CX * v.k) / v.dpr,
      (originY(v, "top") + DIAL_CY * v.k) / v.dpr,
      0,
    );
    n.mesh.position.set((x0 - DIAL_CX) * css, (y0 - DIAL_CY) * css, 0);
    n.mesh.scale.set((x1 - x0) * css, (y1 - y0) * css, 1);
  }

  /** Point at `balance` (-1 to 1). The HUD's root is flipped, so a positive turn is clockwise on screen. */
  turn(balance: number) {
    this.pivot.rotation.z =
      (balance * (DIAL_HALF - NEEDLE_MARGIN) * Math.PI) / 180;
  }

  dispose() {
    this.layer.dispose();
  }
}
