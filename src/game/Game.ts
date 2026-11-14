import {
  PerspectiveCamera,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
} from "three";
import { bootDone, bootProgress } from "../boot";
import { SPEED_FAST, SPEED_RUN } from "../constants";
import { REFERENCE_URL, debugOptions } from "../debug/options";
import { Hud } from "../hud/Hud";
import type { HudTexts } from "../hud/types";
import { t } from "../i18n";
import { Input } from "./Input";
import { Runner } from "./Runner";
import { TestRoom } from "./TestRoom";
import { run } from "./run";

/** The HUD's words, in the player's language. */
function hudTexts(): HudTexts {
  return {
    speed: t("hud.speed"),
    distance: t("hud.distance"),
    balance: t("hud.balance"),
    accelerate: t("control.accelerate"),
    balanceKeys: t("control.balance"),
    slow: t("control.slow"),
    jump: t("control.jump"),
    grab: t("control.grab"),
  };
}

/**
 * The game: it owns the renderer and the frame loop, and ties the parts together.
 *
 * Each frame: the runner moves (`Runner`), the world follows the camera (`TestRoom`), the world is drawn, and the
 * HUD is drawn over it (`Hud`). The page opens on the loading screen and goes straight into the run once the HUD
 * is ready; there is no title or menu.
 */
export class Game {
  private renderer = new WebGLRenderer({ antialias: true });
  private camera = new PerspectiveCamera(70, 1, 0.1, 400);
  private room = new TestRoom();
  private runner = new Runner();
  private hud = new Hud(hudTexts());
  private input = new Input((key, down) => this.hud.setKey(key, down));
  private raf = 0;
  private last = 0;
  /** Dev only: the run is held still (see debug/options.ts). */
  private held = false;

  constructor(private host: HTMLElement) {
    // The HUD is a second pass over the same frame, so the frame is cleared by hand.
    this.renderer.autoClear = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(this.renderer.domElement);
    window.addEventListener("resize", this.resize);
    if (__DEBUG__) this.applyDebugOptions();
    this.resize();
    this.raf = requestAnimationFrame(this.frame);

    // Loading: the HUD needs its fonts before it can be painted for real. Once it is, the loading screen fades
    // and the run starts.
    this.hud.ready.then(() => {
      bootProgress(0.8);
      // One frame with everything in place, so the run never appears half drawn.
      requestAnimationFrame(() =>
        bootDone(() => {
          run.screen = "playing";
        }),
      );
    });
  }

  private applyDebugOptions() {
    if (!__DEBUG__) return;
    const options = debugOptions(SPEED_RUN);
    if (options.hold) {
      this.held = true;
      run.distance = options.hold.distance;
      run.speed = options.hold.speed;
      run.balance = options.hold.balance;
    }
    if (options.reference) {
      new TextureLoader().load(REFERENCE_URL, (picture) => {
        picture.colorSpace = SRGBColorSpace;
        this.room.showPicture(picture);
      });
    }
  }

  private resize = () => {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.hud.resize(w, h, this.renderer.getPixelRatio());
  };

  private frame = (now: number) => {
    // A held run stands still in time as well.
    const dt = this.held ? 0 : Math.min((now - this.last) / 1000, 0.1);
    const time = this.held ? 0 : now;
    this.last = now;
    const playing = run.screen === "playing";

    this.runner.update(dt, time, this.input, playing && !this.held);
    this.runner.applyTo(this.camera);
    this.room.update(this.camera.position.z);

    this.renderer.clear();
    this.renderer.render(this.room.scene, this.camera);
    this.hud.setVisible(playing);
    this.hud.update(run.distance, run.speed, SPEED_FAST, run.balance, time);
    this.hud.render(this.renderer);
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    this.input.dispose();
    this.room.dispose();
    this.hud.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
