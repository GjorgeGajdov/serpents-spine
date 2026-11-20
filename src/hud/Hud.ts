import { Group, OrthographicCamera, Scene, type WebGLRenderer } from "three";
import {
  DESIGN_H,
  DESIGN_W,
  HUD_FONT_WEIGHTS,
  TOUCH_TARGET_PX,
} from "../constants";
import { Layer } from "./Layer";
import { Needle } from "./Needle";
import { Shade } from "./Shade";
import { BUTTONS_BOX, paintButtonsShade } from "./art/buttonsShade";
import { GLASSES_BOX, GLASSES_HIT, paintGlasses } from "./art/glasses";
import {
  KEYS,
  type KeyName,
  TOUCH_HINTS_SCALE,
  keyBox,
  paintBottomLeft,
  paintKeyDown,
} from "./art/hints";
import { MUTE_BOX, MUTE_HIT, paintMute } from "./art/mute";
import {
  CARD_BOX,
  LINK_HIT,
  paintFell,
  paintLink,
  paintPause,
} from "./art/pause";
import {
  DISTANCE_BOX,
  SPEED_BOX,
  paintDistance,
  paintSpeed,
} from "./art/readouts";
import { paintTop } from "./art/top";
import { cornerScale, growCorner } from "./layout";
import { toScreen, viewFor } from "./layout";
import type { Anchor, Box, HudTexts, Painter, View } from "./types";

/** Scratch for working out where the sound button is on the screen. */
const corner = { x: 0, y: 0 };

/** The fonts the artwork is lettered in, as the browser is asked for them. */
const FONTS = HUD_FONT_WEIGHTS.map((w) => `${w} 20px "Chakra Petch"`);

/**
 * The game's HUD, drawn by three.js as a second pass over the world (its own scene and orthographic camera, in
 * screen pixels). There is no mask: the balance dial (top middle), speed (top left), distance (top right) and the
 * key hints (bottom left) float over the world, with the sound button in the bottom-right corner; a soft shade darkens the top of the screen behind the first three.
 * While the run is paused, a card in the middle of the screen says so.
 *
 * How it is built, and why:
 * - The artwork is painted into textures at the screen's exact pixel size (`art/`), and each texture is one quad
 *   (`Layer`). That gives per-pixel control of every line and glow for a few draw calls, and nothing is repainted
 *   per frame.
 * - What changes is its own small layer: the speed and the distance (repainted only when the number shown
 *   changes), a lit overlay per key cap, and the needle (`Needle`, one quad turned about the dial's centre).
 * - One scale fits the design to the screen (`layout.ts`); the top is centred and the key hints hug their corner.
 *
 * Draw order: the artwork (0), the values (1), lit keys (2), the needle (3).
 */
export class Hud {
  private scene = new Scene();
  private camera = new OrthographicCamera(0, 1, 0, -1, -1, 1);
  /** Everything hangs off this, flipped so children are placed in screen pixels with y running down. */
  private root = new Group();
  private view: View = viewFor(1, 1, 1);

  private layers: Layer[] = [];
  private speed: Layer;
  private distance: Layer;
  private keys = new Map<KeyName, Layer>();
  /** Whether it is a touch screen, and how much larger the bottom-right buttons are drawn then (see `cornerScale`). */
  private touch: boolean;
  private cornerS = 1;
  /** The sound button, as it looks with the sound on and muted (one shown at a time). */
  private soundOn: Layer;
  private soundOff: Layer;
  /** The sunglasses button, as it looks with them on and off (one shown at a time). */
  private glassesOn: Layer;
  private glassesOff: Layer;
  /** The pause's vignette over the world, drawn first (not on the weakest devices). */
  private shade: Shade | null = null;
  /** The pause card, shown only while the run is paused; and the card after a fall. */
  private pauseCard: Layer;
  private fellCard: Layer;
  /** The link as it looks with the pointer over it (a glow), shown on top of a card then. */
  private linkLit: Layer;
  /** How far the player got, in whole percent, for the card after a fall. */
  private reached = 0;
  /** The run ended against a ring (the card's title says so). */
  private knocked = false;
  /** The run ended at the head (the card says thanks). */
  private ended = false;
  private needle = new Needle();

  private shownSpeed = -1;
  private speedMax = 1;
  private shownPercent = -1;
  private visible = false;
  private disposed = false;

  /** Resolves once the HUD has been painted with its real fonts. */
  readonly ready: Promise<void>;

  /** `touch`: the game is played on a touch screen, so the hints show gestures rather than keys. */
  constructor(texts: HudTexts, touch = false, vignette = false) {
    this.touch = touch;
    this.root.scale.y = -1;
    this.scene.add(this.root);

    const add = (layer: Layer) => {
      this.layers.push(layer);
      this.root.add(layer.mesh);
      return layer;
    };

    // The artwork: the top (dial and read-outs' labels), and the key hints in the bottom-left corner.
    add(
      new Layer(
        "top",
        [0, 0, DESIGN_W, 170],
        (c, x0) => paintTop(c, texts, x0),
        0,
        true,
      ),
    );
    add(
      new Layer(
        "bl",
        // Larger on a touch screen (see TOUCH_HINTS_SCALE), so its area is too.
        touch
          ? [
              0,
              DESIGN_H - 260 * TOUCH_HINTS_SCALE,
              560 * TOUCH_HINTS_SCALE,
              DESIGN_H,
            ]
          : [0, DESIGN_H - 260, 560, DESIGN_H],
        (c) => paintBottomLeft(c, texts, touch),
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

    // A lit overlay for each key cap, shown while its key is held (a touch screen shows gestures, not caps).
    for (const name of touch ? [] : (Object.keys(KEYS) as KeyName[])) {
      const layer = add(
        new Layer("bl", keyBox(name), (c) => paintKeyDown(c, name), 2),
      );
      layer.mesh.visible = false;
      this.keys.set(name, layer);
    }

    // The sound button, bottom right.
    // One soft shade behind both buttons in the bottom-right corner.
    add(
      new Layer(
        "br",
        () => growCorner(BUTTONS_BOX, this.cornerS),
        this.grown((c) => paintButtonsShade(c, touch)),
        0,
      ),
    );
    this.soundOn = add(
      new Layer(
        "br",
        () => growCorner(MUTE_BOX, this.cornerS),
        this.grown((c) => paintMute(c, false, touch)),
        0,
      ),
    );
    this.soundOff = add(
      new Layer(
        "br",
        () => growCorner(MUTE_BOX, this.cornerS),
        this.grown((c) => paintMute(c, true, touch)),
        0,
      ),
    );
    this.soundOff.mesh.visible = false;
    this.glassesOn = add(
      new Layer(
        "br",
        () => growCorner(GLASSES_BOX, this.cornerS),
        this.grown((c) => paintGlasses(c, true, touch)),
        0,
      ),
    );
    this.glassesOff = add(
      new Layer(
        "br",
        () => growCorner(GLASSES_BOX, this.cornerS),
        this.grown((c) => paintGlasses(c, false, touch)),
        0,
      ),
    );
    this.glassesOn.mesh.visible = false;
    if (vignette) {
      this.shade = new Shade();
      this.scene.add(this.shade.mesh);
    }

    // The pause card, in the middle of the screen.
    this.pauseCard = add(
      new Layer("centre", CARD_BOX, (c) => paintPause(c, texts, touch), 0),
    );
    this.pauseCard.mesh.visible = false;
    this.fellCard = add(
      new Layer(
        "centre",
        CARD_BOX,
        (c) =>
          paintFell(c, texts, this.reached, touch, this.knocked, this.ended),
        0,
      ),
    );
    this.fellCard.mesh.visible = false;
    this.linkLit = add(
      new Layer("centre", CARD_BOX, (c) => paintLink(c, texts.link, true), 1),
    );
    this.linkLit.mesh.visible = false;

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
    this.view = viewFor(w, h, dpr);
    this.camera.right = w;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
    this.shade?.resize(w, h);
    this.layout();
  }

  /** A painter for the bottom-right corner, drawn `cornerS` times larger about the corner. */
  private grown(paint: Painter): Painter {
    return (ctx, x0) => {
      const s = this.cornerS;
      if (s === 1) {
        paint(ctx, x0);
        return;
      }
      ctx.save();
      ctx.translate(DESIGN_W, DESIGN_H);
      ctx.scale(s, s);
      ctx.translate(-DESIGN_W, -DESIGN_H);
      paint(ctx, x0);
      ctx.restore();
    };
  }

  private layout() {
    this.cornerS = cornerScale(
      this.view,
      this.touch,
      MUTE_HIT[2] - MUTE_HIT[0],
    );
    for (const layer of this.layers) layer.layout(this.view);
    this.needle.layout(this.view);
  }

  setVisible(v: boolean) {
    this.visible = v;
  }

  /** Show the sound button as muted or not. */
  setMuted(muted: boolean) {
    this.soundOn.mesh.visible = !muted;
    this.soundOff.mesh.visible = muted;
  }

  /** Show the sunglasses button as on or off. */
  setGlasses(on: boolean) {
    this.glassesOn.mesh.visible = on;
    this.glassesOff.mesh.visible = !on;
  }

  /** Draw the shade once behind the loading screen, to compile its shader. */
  warm(on: boolean) {
    this.shade?.warm(on);
  }

  /** How dark the vignette is over the world, 0 to 1 (shown while paused). */
  setShade(amount: number) {
    this.shade?.set(amount);
  }

  /** Show or hide the pause card. */
  setPaused(paused: boolean) {
    this.pauseCard.mesh.visible = paused;
  }

  /** Show the card after a fall (with how far the player got, 0 to 1), or hide it. */
  setFell(show: boolean, reached = 0, knocked = false, ended = false) {
    if (show) {
      this.reached = Math.round(reached * 100);
      this.knocked = knocked;
      this.ended = ended;
      this.fellCard.repaint();
    }
    this.fellCard.mesh.visible = show;
  }

  /** Light the link while the pointer is over it (only while a card shows). */
  setLinkHover(on: boolean) {
    this.linkLit.mesh.visible =
      on && (this.pauseCard.mesh.visible || this.fellCard.mesh.visible);
  }

  /**
   * Whether a point of the screen (CSS pixels from its top-left corner) is inside `hit`, an area of the design under
   * `anchor`. On a touch screen the area is never smaller than TOUCH_TARGET_PX across, so a fingertip can find it.
   */
  private inside(anchor: Anchor, hit: Box, x: number, y: number): boolean {
    toScreen(this.view, anchor, hit[0], hit[1], corner);
    let left = corner.x;
    let top = corner.y;
    toScreen(this.view, anchor, hit[2], hit[3], corner);
    let right = corner.x;
    let bottom = corner.y;
    if (this.touch) {
      const grow = (lo: number, hi: number) =>
        Math.max(0, (TOUCH_TARGET_PX - (hi - lo)) / 2);
      const gx = grow(left, right);
      const gy = grow(top, bottom);
      left -= gx;
      right += gx;
      top -= gy;
      bottom += gy;
    }
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  /** Whether a point of the screen (CSS pixels from its top-left corner) is on the link of a card showing. */
  overLink(x: number, y: number): boolean {
    if (!this.visible) return false;
    if (!this.pauseCard.mesh.visible && !this.fellCard.mesh.visible)
      return false;
    return this.inside("centre", LINK_HIT, x, y);
  }

  /** Whether a point of the screen (CSS pixels from its top-left corner) is on the sound button. */
  overMute(x: number, y: number): boolean {
    if (!this.visible) return false;
    return this.inside("br", growCorner(MUTE_HIT, this.cornerS), x, y);
  }

  /** Whether a point of the screen (CSS pixels from its top-left corner) is on the sunglasses button. */
  overGlasses(x: number, y: number): boolean {
    if (!this.visible) return false;
    return this.inside("br", growCorner(GLASSES_HIT, this.cornerS), x, y);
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
    this.shade?.dispose();
  }
}
