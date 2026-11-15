import {
  BufferAttribute,
  BufferGeometry,
  type CanvasTexture,
  Mesh,
  type ShaderMaterial,
} from "three";
import { LAYER_FRAG, canvasTexture, hudMaterial } from "./gl";
import { anchorX, bend, bendMax } from "./layout";
import type { Anchor, Box, Painter, View } from "./types";

/** A layer is cut into columns about this wide (design pixels), so it can follow the mask's bend. */
const COLUMN = 24;

const point = { x: 0, y: 0 };

/**
 * One painted texture on a strip of the mask.
 *
 * `box` is its area of the design; `wide` stretches it to the full width of the screen instead. The texture is
 * painted when the layer is laid out, and again whenever `repaint` is called, never per frame. Its mesh is a row
 * of columns bent to the mask's curve (`layout.ts`); the bend only changes with x, so one row is enough. It is
 * painted at the size of the mask's largest part, so it stays sharp where the bend enlarges it.
 */
export class Layer {
  readonly canvas = document.createElement("canvas");
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
  readonly material: ShaderMaterial;
  readonly mesh: Mesh;
  /** Canvas pixels per design pixel, and the design position of the canvas's top-left corner. */
  private scale = 1;
  private left = 0;
  private top = 0;
  /** The screen's left edge, in this layer's design pixels. */
  private screenLeft = 0;

  constructor(
    private anchor: Anchor,
    private box: Box,
    private paint: Painter,
    order: number,
    private wide = false,
  ) {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    this.ctx = ctx;
    this.texture = canvasTexture(this.canvas);
    this.material = hudMaterial(LAYER_FRAG, { map: { value: this.texture } });
    this.mesh = new Mesh(new BufferGeometry(), this.material);
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
  }

  layout(v: View) {
    const { canvas } = this;
    this.screenLeft = -anchorX(v, this.anchor);
    this.left = this.wide ? this.screenLeft : this.box[0];
    this.top = this.box[1];
    const right = this.wide ? this.screenLeft + v.wd : this.box[2];
    this.scale = v.k * bendMax(v);
    canvas.width = Math.max(1, Math.ceil((right - this.left) * this.scale));
    canvas.height = Math.max(
      1,
      Math.ceil((this.box[3] - this.top) * this.scale),
    );
    // A resized canvas needs a fresh GPU texture.
    this.texture.dispose();

    // The mesh covers exactly what the canvas holds, cut into columns and bent.
    const width = canvas.width / this.scale;
    const height = canvas.height / this.scale;
    const columns = Math.max(1, Math.ceil(width / COLUMN));
    const positions = new Float32Array((columns + 1) * 2 * 3);
    const uvs = new Float32Array((columns + 1) * 2 * 2);
    const index: number[] = [];
    for (let i = 0; i <= columns; i++) {
      const f = i / columns;
      const x = this.left + width * f;
      bend(v, this.anchor, x, this.top, point);
      positions.set([point.x, point.y, 0], i * 6);
      bend(v, this.anchor, x, this.top + height, point);
      positions.set([point.x, point.y, 0], i * 6 + 3);
      // The texture's top row is v = 1.
      uvs.set([f, 1, f, 0], i * 4);
      if (i < columns) {
        const a = i * 2;
        index.push(a, a + 2, a + 3, a, a + 3, a + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;

    this.repaint();
  }

  repaint() {
    const { ctx, canvas, scale } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -this.left * scale, -this.top * scale);
    this.paint(ctx, this.screenLeft);
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.texture.dispose();
    this.material.dispose();
  }
}
