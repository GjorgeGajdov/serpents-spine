import {
  BufferAttribute,
  BufferGeometry,
  type CanvasTexture,
  Mesh,
  type ShaderMaterial,
} from "three";
import { FADE_FRAG, LAYER_FRAG, canvasTexture, hudMaterial } from "./gl";
import { anchorX, toScreen } from "./layout";
import type { Anchor, Box, Painter, View } from "./types";

const point = { x: 0, y: 0 };

/**
 * One painted texture on a strip of the HUD.
 *
 * `box` is its area of the design; `wide` stretches it to the full width of the screen instead. The texture is
 * painted when the layer is laid out, and again whenever `repaint` is called, never per frame, at the screen's own
 * resolution; its mesh is one quad placed on the screen (`layout.ts`).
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
  /** The area of the design it covers now (a layer may size itself to the screen: see `boxOf`). */
  private box: Box;

  constructor(
    private anchor: Anchor,
    private boxOf: Box | ((v: View) => Box),
    private paint: Painter,
    order: number,
    private wide = false,
    /** It can be faded (see `fade`). */
    fading = false,
  ) {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    this.ctx = ctx;
    this.box = typeof boxOf === "function" ? [0, 0, 1, 1] : boxOf;
    this.texture = canvasTexture(this.canvas);
    this.material = fading
      ? hudMaterial(FADE_FRAG, {
          map: { value: this.texture },
          fade: { value: 1 },
        })
      : hudMaterial(LAYER_FRAG, { map: { value: this.texture } });
    this.mesh = new Mesh(new BufferGeometry(), this.material);
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
  }

  layout(v: View) {
    const { canvas } = this;
    this.box = typeof this.boxOf === "function" ? this.boxOf(v) : this.boxOf;
    this.screenLeft = -anchorX(v, this.anchor);
    this.left = this.wide ? this.screenLeft : this.box[0];
    this.top = this.box[1];
    const right = this.wide ? this.screenLeft + v.wd : this.box[2];
    this.scale = v.k;
    canvas.width = Math.max(1, Math.ceil((right - this.left) * this.scale));
    canvas.height = Math.max(
      1,
      Math.ceil((this.box[3] - this.top) * this.scale),
    );
    // A resized canvas needs a fresh GPU texture.
    this.texture.dispose();

    // The mesh covers exactly what the canvas holds: one quad, its corners placed on the screen.
    const width = canvas.width / this.scale;
    const height = canvas.height / this.scale;
    const positions = new Float32Array(12);
    const corners = [
      [this.left, this.top],
      [this.left + width, this.top],
      [this.left, this.top + height],
      [this.left + width, this.top + height],
    ];
    corners.forEach(([x, y], i) => {
      toScreen(v, this.anchor, x, y, point);
      positions.set([point.x, point.y, 0], i * 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    // The texture's top row is v = 1.
    geometry.setAttribute(
      "uv",
      new BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2),
    );
    geometry.setIndex([0, 2, 3, 0, 3, 1]);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;

    this.repaint();
  }

  /** How much of the layer shows, 0 to 1 (only for a layer made `fading`). */
  fade(amount: number) {
    this.material.uniforms.fade.value = amount;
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
