import { Group, OrthographicCamera, Scene, type WebGLRenderer } from "three";
import {
  DESIGN_H,
  DESIGN_W,
  DIAL_WIDTH,
  HUD_FONT_WEIGHTS,
  TOUCH_TARGET_PX,
} from "../constants";
import { Layer } from "./Layer";
import { Needle } from "./Needle";
import { Shade } from "./Shade";
import { BUTTONS_BOX, paintButtonsShade } from "./art/buttonsShade";
import { GLASSES_BOX, GLASSES_HIT, paintGlasses } from "./art/glasses";
import { paintGuide } from "./art/guide";
import {
  HINTS_BOX,
  HINTS_EDGE_X,
  HINTS_EDGE_Y,
  HINTS_ROWS,
  HINTS_TEXT,
  KEYS,
  type KeyName,
  keyBox,
  paintBottomLeft,
  paintKeyDown,
} from "./art/hints";
import { BUTTON_EDGE, MUTE_BOX, MUTE_HIT, paintMute } from "./art/mute";
import {
  CARD_BOX,
  CARD_SMALLEST_TEXT,
  CONTINUE_HIT,
  LINK_HIT,
  LINK_HIT_LOW,
  START_HIT,
  paintFell,
  paintLink,
  paintPause,
} from "./art/pause";
import {
  DISTANCE_BOX,
  DISTANCE_BOX_COMPACT,
  READOUT_INSET_SIDE,
  READOUT_INSET_TOP,
  SPEED_BOX,
  SPEED_BOX_COMPACT,
  TOP_DIGIT,
  paintDistance,
  paintSpeed,
  readoutLabel,
} from "./art/readouts";
import { paintTop } from "./art/top";
import {
  type TopScales,
  cardScale,
  cornerScale,
  cornerShift,
  growAbout,
  growCorner,
  hintsScale,
  topScales,
} from "./layout";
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
  /** How far the bottom corners' drawings are moved from their corners, in design pixels (see `cornerShift`). */
  private cornerD = { x: 0, y: 0 };
  private hintsD = { x: 0, y: 0 };
  /** How much larger the pause card is drawn on a touch screen (see `cardScale`). */
  private cardS = 1;
  /** How much larger the top and the hints are drawn on a touch screen (see `topScales`, `hintsScale`). */
  private top: TopScales = {
    readout: 1,
    dial: 1,
    label: 12.5,
    margin: 0,
    inset: 0,
  };
  private hintsS = 1;
  /** The hints' layer, and whether its balance row shows the tilt (else holding an edge: the device reports no tilt). */
  private hints: Layer;
  private tiltHint = true;
  /** The pause card is showing before the run has begun (it says "Ready" and "Start"). */
  private firstPause = false;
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
  /** The guide at the start of a run on a touch screen (touch screens only), and whether it shows the tilt's zones. */
  private guide: Layer | null = null;
  private guideTilt = true;
  /** How far the player got, in whole percent, for the card after a fall. */
  private reached = 0;
  /** The run ended against a ring (the card's title says so). */
  private knocked = false;
  /** The run ended at the head (the card says thanks). */
  private ended = false;
  /** The card after a fall also offers a start from the tail, and so its link is lower (see CONTINUE_AFTER). */
  private second = false;
  private needle = new Needle();
  /** The play's own pieces (all but the cards), and how far they are hidden, 0 to 1 (see `setCinema`). */
  private playLayers: Layer[] = [];
  private cinema = 0;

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
        () => growAbout([0, 0, DESIGN_W, 170], this.top.dial, DESIGN_W / 2, 0),
        this.scaled(
          () => this.top.dial,
          DESIGN_W / 2,
          0,
          (c, x0) => paintTop(c, texts, x0, this.top.label),
        ),
        0,
        true,
        true,
      ),
    );
    this.hints = add(
      new Layer(
        "bl",
        () =>
          growAbout(
            HINTS_BOX,
            this.hintsS,
            0,
            DESIGN_H,
            this.hintsD.x,
            this.hintsD.y,
          ),
        this.scaled(
          () => this.hintsS,
          0,
          DESIGN_H,
          (c) => paintBottomLeft(c, texts, touch, this.tiltHint),
          () => this.hintsD,
        ),
        0,
        false,
        true,
      ),
    );

    // The values.
    this.distance = add(
      new Layer(
        touch ? "tr" : "top",
        () => this.readoutBox("right"),
        this.readout("right", (c) => {
          readoutLabel(c, "right", texts.distance, touch);
          paintDistance(c, Math.max(0, this.shownPercent), touch);
        }),
        1,
        false,
        true,
      ),
    );
    this.speed = add(
      new Layer(
        touch ? "tl" : "top",
        () => this.readoutBox("left"),
        this.readout("left", (c) => {
          readoutLabel(c, "left", texts.speed, touch);
          const v = Math.max(0, this.shownSpeed);
          paintSpeed(c, v, v / this.speedMax, touch);
        }),
        1,
        false,
        true,
      ),
    );

    // A lit overlay for each key cap, shown while its key is held (a touch screen shows gestures, not caps).
    for (const name of touch ? [] : (Object.keys(KEYS) as KeyName[])) {
      const layer = add(
        new Layer(
          "bl",
          keyBox(name),
          (c) => paintKeyDown(c, name),
          2,
          false,
          true,
        ),
      );
      layer.mesh.visible = false;
      this.keys.set(name, layer);
    }

    // The sound button, bottom right.
    // One soft shade behind both buttons in the bottom-right corner.
    add(
      new Layer(
        "br",
        () =>
          growCorner(BUTTONS_BOX, this.cornerS, this.cornerD.x, this.cornerD.y),
        this.grown((c) => paintButtonsShade(c, touch)),
        0,
        false,
        true,
      ),
    );
    this.soundOn = add(
      new Layer(
        "br",
        () =>
          growCorner(MUTE_BOX, this.cornerS, this.cornerD.x, this.cornerD.y),
        this.grown((c) => paintMute(c, false, touch)),
        0,
        false,
        true,
      ),
    );
    this.soundOff = add(
      new Layer(
        "br",
        () =>
          growCorner(MUTE_BOX, this.cornerS, this.cornerD.x, this.cornerD.y),
        this.grown((c) => paintMute(c, true, touch)),
        0,
        false,
        true,
      ),
    );
    this.soundOff.mesh.visible = false;
    this.glassesOn = add(
      new Layer(
        "br",
        () =>
          growCorner(GLASSES_BOX, this.cornerS, this.cornerD.x, this.cornerD.y),
        this.grown((c) => paintGlasses(c, true, touch)),
        0,
        false,
        true,
      ),
    );
    this.glassesOff = add(
      new Layer(
        "br",
        () =>
          growCorner(GLASSES_BOX, this.cornerS, this.cornerD.x, this.cornerD.y),
        this.grown((c) => paintGlasses(c, false, touch)),
        0,
        false,
        true,
      ),
    );
    this.glassesOn.mesh.visible = false;
    if (vignette) {
      this.shade = new Shade();
      this.scene.add(this.shade.mesh);
    }

    // The pieces of the play itself (all but the cards): they fade out in the ending (see `setCinema`).
    this.playLayers = [...this.layers];

    // The pause card, in the middle of the screen.
    this.pauseCard = add(
      new Layer(
        "centre",
        () => this.cardBox(),
        this.scaled(
          () => this.cardS,
          DESIGN_W / 2,
          DESIGN_H / 2,
          (c) => paintPause(c, texts, touch, this.firstPause),
        ),
        0,
      ),
    );
    this.pauseCard.mesh.visible = false;
    this.fellCard = add(
      new Layer(
        "centre",
        () => this.cardBox(),
        this.scaled(
          () => this.cardS,
          DESIGN_W / 2,
          DESIGN_H / 2,
          (c) =>
            paintFell(
              c,
              texts,
              this.reached,
              touch,
              this.knocked,
              this.ended,
              this.second,
            ),
        ),
        0,
      ),
    );
    this.fellCard.mesh.visible = false;
    this.linkLit = add(
      new Layer(
        "centre",
        () => this.cardBox(),
        this.scaled(
          () => this.cardS,
          DESIGN_W / 2,
          DESIGN_H / 2,
          (c) => paintLink(c, texts.link, true, this.second),
        ),
        1,
      ),
    );
    this.linkLit.mesh.visible = false;
    if (touch) {
      this.guide = add(
        new Layer(
          "centre",
          // The whole screen's height, whatever its shape (in the centre anchor's design pixels).
          (v) => {
            const top = -(v.hd - DESIGN_H) / 2;
            return [0, top, DESIGN_W, top + v.hd];
          },
          (c, x0) =>
            paintGuide(
              c,
              texts,
              x0,
              -(this.view.hd - DESIGN_H) / 2,
              (this.view.hd + DESIGN_H) / 2,
              CARD_SMALLEST_TEXT * this.cardS,
              this.guideTilt,
            ),
          1,
          true,
          true,
        ),
      );
      this.guide.mesh.visible = false;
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
    this.view = viewFor(w, h, dpr);
    this.camera.right = w;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
    this.shade?.resize(w, h);
    this.layout();
  }

  /** A painter drawn `scale()` times larger about the point (`cx`, `cy`) of the design. */
  private scaled(
    scale: () => number,
    cx: number,
    cy: number,
    paint: Painter,
    shift?: () => { x: number; y: number },
  ): Painter {
    return (ctx, x0) => {
      const s = scale();
      const d = shift?.() ?? { x: 0, y: 0 };
      if (s === 1 && d.x === 0 && d.y === 0) {
        paint(ctx, x0);
        return;
      }
      ctx.save();
      ctx.translate(cx + d.x, cy + d.y);
      ctx.scale(s, s);
      ctx.translate(-cx, -cy);
      paint(ctx, x0);
      ctx.restore();
    };
  }

  /** A painter for the bottom-right corner, drawn `cornerS` times larger about the corner and moved by `cornerD`. */
  private grown(paint: Painter): Painter {
    return this.scaled(
      () => this.cornerS,
      DESIGN_W,
      DESIGN_H,
      paint,
      () => this.cornerD,
    );
  }

  /** Where a read-out is drawn in the design: its full area, or on a touch screen the narrower one without a bar. */
  private designedBox(side: "left" | "right"): Box {
    if (this.touch) {
      return side === "left" ? SPEED_BOX_COMPACT : DISTANCE_BOX_COMPACT;
    }
    return side === "left" ? SPEED_BOX : DISTANCE_BOX;
  }

  /**
   * A read-out's area: as designed, or on a touch screen larger and at its own corner of the screen (its layer is
   * anchored to that corner then, so these are that corner's own pixels).
   */
  private readoutBox(side: "left" | "right"): Box {
    const box = this.designedBox(side);
    if (!this.touch) return box;
    const { readout: s, margin, inset } = this.top;
    const w = (box[2] - box[0]) * s;
    const h = (box[3] - box[1]) * s;
    return side === "left"
      ? [margin, inset, margin + w, inset + h]
      : [DESIGN_W - margin - w, inset, DESIGN_W - margin, inset + h];
  }

  /** A painter for a read-out: its drawing carried, larger, from where it was designed to where `readoutBox` puts it. */
  private readout(side: "left" | "right", paint: Painter): Painter {
    return (ctx, x0) => {
      if (!this.touch) {
        paint(ctx, x0);
        return;
      }
      const from = this.designedBox(side);
      const to = this.readoutBox(side);
      ctx.save();
      ctx.translate(side === "left" ? to[0] : to[2], to[1]);
      ctx.scale(this.top.readout, this.top.readout);
      ctx.translate(side === "left" ? -from[0] : -from[2], -from[1]);
      paint(ctx, x0);
      ctx.restore();
    };
  }

  /** The area of the pause card, grown with it. */
  private cardBox(): Box {
    return growAbout(CARD_BOX, this.cardS, DESIGN_W / 2, DESIGN_H / 2);
  }

  private layout() {
    this.cornerS = cornerScale(
      this.view,
      this.touch,
      MUTE_HIT[2] - MUTE_HIT[0],
    );
    this.cardS = cardScale(this.view, this.touch, CARD_BOX, CARD_SMALLEST_TEXT);
    this.top = topScales(
      this.view,
      this.touch,
      this.designedBox("left")[2] - this.designedBox("left")[0],
      TOP_DIGIT,
      DIAL_WIDTH,
      READOUT_INSET_SIDE,
      READOUT_INSET_TOP,
    );
    this.hintsS = hintsScale(this.view, this.touch, HINTS_ROWS, HINTS_TEXT);
    // Every corner's drawing keeps the same distance from the screen's edges: the buttons and the hints are moved to it.
    const b = cornerShift(
      this.view,
      this.touch,
      this.cornerS,
      BUTTON_EDGE,
      BUTTON_EDGE,
    );
    this.cornerD = { x: -b.x, y: -b.y };
    const h = cornerShift(
      this.view,
      this.touch,
      this.hintsS,
      HINTS_EDGE_X,
      HINTS_EDGE_Y,
    );
    this.hintsD = { x: h.x, y: -h.y };
    for (const layer of this.layers) layer.layout(this.view);
    this.needle.layout(this.view, this.top.dial);
  }

  setVisible(v: boolean) {
    this.visible = v;
  }

  /**
   * Hide the play's own pieces (the dial and needle, the read-outs, the hints, the buttons), `amount` 0 (shown) to 1 (gone): the ending
   * is a cinema. The cards are not touched. A hidden button cannot be tapped.
   */
  setCinema(amount: number) {
    if (amount === this.cinema) return;
    this.cinema = amount;
    for (const layer of this.playLayers) layer.fade(1 - amount);
    this.needle.fade(1 - amount);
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

  /** Show the balance hint as tilting the phone (`true`) or, where the device reports no tilt, holding an edge. */
  setTiltHint(tilt: boolean) {
    if (tilt === this.tiltHint) return;
    this.tiltHint = tilt;
    this.hints.repaint();
  }

  /** Show or hide the pause card; `first` while the run has not begun yet (the card then says "Ready"). */
  setPaused(paused: boolean, first = false) {
    if (first !== this.firstPause) {
      this.firstPause = first;
      this.pauseCard.repaint();
    }
    this.pauseCard.mesh.visible = paused;
  }

  /** Show the card after a fall (with how far the player got, 0 to 1), or hide it. */
  setFell(
    show: boolean,
    reached = 0,
    knocked = false,
    ended = false,
    second = false,
  ) {
    if (show) {
      this.reached = Math.round(reached * 100);
      this.knocked = knocked;
      this.ended = ended;
      this.second = second && !ended;
      this.fellCard.repaint();
      this.linkLit.repaint();
    } else if (this.second) {
      // The link goes back where the other card has it.
      this.second = false;
      this.fellCard.repaint();
      this.linkLit.repaint();
    }
    this.fellCard.mesh.visible = show;
  }

  /**
   * The guide at the start of a run: how much of it shows (0 hides it), and whether the tilt balances (so the outer sides
   * are for resting thumbs) or the sides balance. A touch screen only.
   */
  setGuide(amount: number, tilt: boolean) {
    const layer = this.guide;
    if (!layer) return;
    layer.mesh.visible = amount > 0;
    if (amount <= 0) return;
    if (tilt !== this.guideTilt) {
      this.guideTilt = tilt;
      layer.repaint();
    }
    layer.fade(amount);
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
    const low = this.second && this.fellCard.mesh.visible;
    return this.inside(
      "centre",
      growAbout(
        low ? LINK_HIT_LOW : LINK_HIT,
        this.cardS,
        DESIGN_W / 2,
        DESIGN_H / 2,
      ),
      x,
      y,
    );
  }

  /** Whether a point of the screen (CSS pixels from its top-left corner) is on "Continue from here" of the card after a fall. */
  overContinue(x: number, y: number): boolean {
    if (!this.visible || !this.second || !this.fellCard.mesh.visible)
      return false;
    return this.inside(
      "centre",
      growAbout(CONTINUE_HIT, this.cardS, DESIGN_W / 2, DESIGN_H / 2),
      x,
      y,
    );
  }

  /** Whether a point of the screen (CSS pixels from its top-left corner) is on "From the start" of the card after a fall. */
  overStart(x: number, y: number): boolean {
    if (!this.visible || !this.second || !this.fellCard.mesh.visible)
      return false;
    return this.inside(
      "centre",
      growAbout(START_HIT, this.cardS, DESIGN_W / 2, DESIGN_H / 2),
      x,
      y,
    );
  }

  /** Whether a point of the screen (CSS pixels from its top-left corner) is on the sound button. */
  overMute(x: number, y: number): boolean {
    if (!this.visible || this.cinema > 0.5) return false;
    return this.inside(
      "br",
      growCorner(MUTE_HIT, this.cornerS, this.cornerD.x, this.cornerD.y),
      x,
      y,
    );
  }

  /** Whether a point of the screen (CSS pixels from its top-left corner) is on the sunglasses button. */
  overGlasses(x: number, y: number): boolean {
    if (!this.visible || this.cinema > 0.5) return false;
    return this.inside(
      "br",
      growCorner(GLASSES_HIT, this.cornerS, this.cornerD.x, this.cornerD.y),
      x,
      y,
    );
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
