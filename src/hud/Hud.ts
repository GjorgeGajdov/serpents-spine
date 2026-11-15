import { Group, OrthographicCamera, Scene, type WebGLRenderer } from "three";
import { DESIGN_H, DESIGN_W, HUD_CURVE, HUD_FONT_WEIGHTS } from "../constants";
import { Layer } from "./Layer";
import { Needle } from "./Needle";
import {
  KEYS,
  type KeyName,
  keyBox,
  paintBottomLeft,
  paintKeyDown,
} from "./art/hints";
import {
  DISTANCE_BOX,
  SPEED_BOX,
  paintDistance,
  paintSpeed,
} from "./art/readouts";
import { paintTop } from "./art/top";
import { viewFor } from "./layout";
import type { HudTexts, View } from "./types";

/** The fonts the artwork is lettered in, as the browser is asked for them. */
const FONTS = HUD_FONT_WEIGHTS.map((w) => `${w} 20px "Chakra Petch"`);

/**
 * The game's HUD, drawn by three.js as a second pass over the world (its own scene and orthographic camera, in
 * screen pixels). There is no mask: the balance dial (top middle), speed (top left), distance (top right) and the
 * key hints (bottom left) float over the world, each with a soft shade behind it.
 *
 * How it is built, and why:
 * - The artwork is painted into textures at the screen's exact pixel size (`art/`), and each texture is one quad
 *   (`Layer`). That gives per-pixel control of every line and glow for a few draw calls, and nothing is repainted
 *   per frame.
 * - What changes is its own small layer: the speed and the distance (repainted only when the number shown
 *   changes), a lit overlay per key cap, and the needle (`Needle`, one quad turned about the dial's centre).
 * - The whole HUD is bent as if on a curved screen round the player (`layout.ts`): the sides grow toward the
 *   eye, as game HUDs that curve do. Every piece is placed through the same bend, so they stay together.
 *
 * Draw order: the artwork (0), the values (1), lit keys (2), the needle (3).
 */
export class Hud {
  /**
   * The HUD's tunable numbers, named for their constants (the dev tools change them while the game runs; call
   * `apply` after a change).
   */
  readonly settings = { HUD_CURVE };
  private scene = new Scene();
  private camera = new OrthographicCamera(0, 1, 0, -1, -1, 1);
  /** Everything hangs off this, flipped so children are placed in screen pixels with y running down. */
  private root = new Group();
  private view: View = viewFor(1, 1, 1, HUD_CURVE);

  private layers: Layer[] = [];
  private speed: Layer;
  private distance: Layer;
  private keys = new Map<KeyName, Layer>();
  private needle = new Needle();

  private shownSpeed = -1;
  private speedMax = 1;
  private shownPercent = -1;
  private visible = false;
  private disposed = false;

  /** Resolves once the HUD has been painted with its real fonts. */
  readonly ready: Promise<void>;

  constructor(texts: HudTexts) {
    this.root.scale.y = -1;
    this.scene.add(this.root);

    const add = (layer: Layer) => {
      this.layers.push(layer);
      this.root.add(layer.mesh);
      return layer;
    };

    // The artwork: the top (dial and read-outs' labels), and the key hints in the bottom-left corner.
    add(new Layer("top", [0, 0, DESIGN_W, 170], (c) => paintTop(c, texts), 0));
    add(
      new Layer(
        "bl",
        [0, DESIGN_H - 260, 560, DESIGN_H],
        (c) => paintBottomLeft(c, texts),
        0,
      ),
    );

    // The values.
    this.distance = add(
      new Layer(
        "top",
        DISTANCE_BOX,
        (c) => paintDistance(c, Math.max(0, this.shownPercent)),
        1,
      ),
    );
    this.speed = add(
      new Layer(
        "top",
        SPEED_BOX,
        (c) => {
          const v = Math.max(0, this.shownSpeed);
          paintSpeed(c, v, v / this.speedMax);
        },
        1,
      ),
    );

    // A lit overlay for each key cap, shown while its key is held.
    for (const name of Object.keys(KEYS) as KeyName[]) {
      const layer = add(
        new Layer("bl", keyBox(name), (c) => paintKeyDown(c, name), 2),
      );
      layer.mesh.visible = false;
      this.keys.set(name, layer);
    }

    this.root.add(this.needle.pivot);

    // The first paint may happen before the fonts arrive: paint again when they do. A font that fails to load
    // must not hold the game on the loading screen, so a failure also counts: the fallback font is used.
    this.ready = Promise.allSettled(
      FONTS.map((f) => document.fonts.load(f)),
    ).then(() => {
      if (!this.disposed) this.layout();
    });
  }

  /** Fit the HUD to a screen of `w` x `h` CSS pixels at `dpr` device pixels each. */
  resize(w: number, h: number, dpr: number) {
    this.view = viewFor(w, h, dpr, this.settings.HUD_CURVE);
    this.camera.right = w;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
    this.layout();
  }

  /** Put `settings` to work: the HUD is laid out again with the new bend (its artwork is repainted). */
  apply() {
    const { w, h, dpr } = this.view;
    this.resize(w, h, dpr);
  }

  private layout() {
    for (const layer of this.layers) layer.layout(this.view);
    this.needle.layout(this.view);
  }

  setVisible(v: boolean) {
    this.visible = v;
  }

  /** Light a key cap while its key is held. Keys the HUD does not show are ignored. */
  setKey(key: string, down: boolean) {
    const layer = this.keys.get(key as KeyName);
    if (layer) layer.mesh.visible = down;
  }

  /**
   * Once a frame: repaint a value only if the number shown changed, and turn the needle.
   * `distance` is 0 to 1, `speed` and `speedMax` in metres a second, `balance` -1 to 1.
   */
  update(distance: number, speed: number, speedMax: number, balance: number) {
    if (!this.visible) return;
    const percent = Math.round(distance * 100);
    if (percent !== this.shownPercent) {
      this.shownPercent = percent;
      this.distance.repaint();
    }
    const shown = Math.round(speed);
    if (shown !== this.shownSpeed) {
      this.shownSpeed = shown;
      this.speedMax = speedMax;
      this.speed.repaint();
    }
    this.needle.turn(balance);
  }

  /** Draw the HUD over whatever the renderer has drawn this frame. */
  render(renderer: WebGLRenderer) {
    if (!this.visible) return;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    for (const layer of this.layers) layer.dispose();
    this.needle.dispose();
  }
}
