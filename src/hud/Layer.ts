import {
  type BufferGeometry,
  type CanvasTexture,
  Mesh,
  type ShaderMaterial,
} from "three";
import { LAYER_FRAG, canvasTexture, hudMaterial } from "./gl";
import { originX, originY } from "./layout";
import type { Anchor, Box, Painter, View } from "./types";

/**
 * One painted texture on one quad, placed on whole device pixels so its texels land one to one.
 *
 * `box` is its area of the design; `wide` stretches it to the full width of the screen instead. It is painted when
 * it is laid out, and again whenever `repaint` is called, never per frame.
 */
export class Layer {
  readonly canvas = document.createElement("canvas");
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
  readonly material: ShaderMaterial;
  readonly mesh: Mesh;
  private k = 1;
  private tx = 0;
  private ty = 0;

  constructor(
    private anchor: Anchor,
    private box: Box,
    private paint: Painter,
    geometry: BufferGeometry,
    order: number,
    private wide = false,
  ) {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    this.ctx = ctx;
    this.texture = canvasTexture(this.canvas);
    this.material = hudMaterial(LAYER_FRAG, { map: { value: this.texture } });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
  }

  layout(v: View) {
    const ox = originX(v, this.anchor);
    const oy = originY(v, this.anchor);
    const x0 = this.wide ? 0 : Math.floor(ox + this.box[0] * v.k);
    const x1 = this.wide
      ? Math.ceil(v.w * v.dpr)
      : Math.ceil(ox + this.box[2] * v.k);
    const y0 = Math.floor(oy + this.box[1] * v.k);
    const y1 = Math.ceil(oy + this.box[3] * v.k);
    this.canvas.width = Math.max(1, x1 - x0);
    this.canvas.height = Math.max(1, y1 - y0);
    this.k = v.k;
    this.tx = ox - x0;
    this.ty = oy - y0;
    // A resized canvas needs a fresh GPU texture.
    this.texture.dispose();
    this.mesh.position.set(x0 / v.dpr, y0 / v.dpr, 0);
    this.mesh.scale.set(
      this.canvas.width / v.dpr,
      this.canvas.height / v.dpr,
      1,
    );
    this.repaint();
  }

  repaint() {
    const { ctx, canvas, k } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, this.tx, this.ty);
    this.paint(ctx, -this.tx / k);
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
    this.material.dispose();
  }
}
