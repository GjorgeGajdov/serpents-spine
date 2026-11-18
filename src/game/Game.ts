import {
  ACESFilmicToneMapping,
  NoToneMapping,
  PerspectiveCamera,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from "three";
import { Sound } from "../audio/Sound";
import { bootDone, bootProgress } from "../boot";
import {
  BREATH_FAST,
  BREATH_HELD,
  BREATH_VOLUME,
  EXPOSURE,
  EXPOSURE_END,
  FOOTSTEP_PITCH_SPREAD,
  FOOTSTEP_VOLUME,
  FOOTSTEP_VOLUME_SPREAD,
  JUMP_EFFORT_SPREAD,
  JUMP_EFFORT_VOLUME,
  MUTE_KEY,
  MUTE_STORAGE,
  OBSTACLE_GAP_LENGTH,
  PAUSE_DIM,
  PAUSE_KEY,
  RESUME_KEYS,
  SERPENT_HEAD_GAP,
  SERPENT_LOOK_FROM,
  SLIDE_FAST,
  SLIDE_SPREAD,
  SLIDE_VOLUME,
  SPEED_RUN,
  TOUCH_PIXEL_RATIO,
  WALL_HIT_LAND_VOLUME,
  WALL_HIT_LOWPASS,
  WALL_HIT_PITCH,
  WALL_HIT_RING_VOLUME,
  WALL_HIT_SPREAD,
  WALL_HIT_THUMP_VOLUME,
  WALL_HIT_VOLUME,
  WIND_EASE,
  WIND_FALL,
  WIND_FAST,
  WIND_VOLUME,
} from "../constants";
import type { DevTools } from "../debug/DevTools";
import { REFERENCE_URL, debugOptions } from "../debug/options";
import type { DevTarget } from "../debug/types";
import { Hud } from "../hud/Hud";
import type { HudTexts } from "../hud/types";
import { t } from "../i18n";
import { watchRotation } from "../rotate";
import { Sky } from "../sky/Sky";
import { Hands } from "./Hands";
import { Head } from "./Head";
import { Input } from "./Input";
import { Runner } from "./Runner";
import { Touch, isTouchScreen } from "./Touch";
import { World } from "./World";
import { run } from "./run";

/** Scratch, so nothing is allocated per frame. */
const lookDir = new Vector3();

/** Whether the player muted the sound on an earlier visit. */
function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE) === "1";
  } catch {
    return false;
  }
}

/** The HUD's words, in the player's language. */
function hudTexts(): HudTexts {
  return {
    speed: t("hud.speed"),
    distance: t("hud.distance"),
    balance: t("hud.balance"),
    accelerate: t("control.accelerate"),
    balanceKeys: t("control.balance"),
    slide: t("control.slide"),
    jump: t("control.jump"),
    pause: t("control.pause"),
    paused: t("pause.title"),
    resume: t("pause.resume"),
  };
}

/**
 * The game: it owns the renderer and the frame loop, and ties the parts together.
 *
 * Each frame: the runner moves along the serpent's back (`Runner`, `World`), the head turns with the cursor
 * (`Head`), the world is drawn under its sky (`Sky`), and the HUD is drawn over it (`Hud`). The page opens on the
 * loading screen, which stays up while the HUD's fonts and the serpent load and the far sky is baked, then goes
 * straight into the run; there is no title or menu. Esc pauses the run (and so does leaving the window); Esc or
 * Enter carries on.
 */
export class Game {
  /** The game's own tunable numbers, named for their constants (the dev tools change them while it runs). */
  readonly settings = { EXPOSURE, EXPOSURE_END };
  private renderer = new WebGLRenderer({ antialias: true });
  /** Far enough to see the serpent's body stretch away ahead of the player. */
  private camera = new PerspectiveCamera(70, 1, 0.1, 2000);
  private sky = new Sky();
  private world = new World(this.sky);
  private runner = new Runner();
  /** Whether the game is played on a touch screen (a phone or a tablet): tilt and swipes, see Touch. */
  private touchScreen = isTouchScreen();
  private hud = new Hud(hudTexts(), this.touchScreen);
  private head = new Head();
  private hands = new Hands();
  private sound = new Sound();
  /** The runner's footfalls and jumps already heard (see Runner.footfalls and Runner.jumps). */
  private heardSteps = 0;
  private heardJumps = 0;
  private heardSlides = 0;
  /** How settled the runner is, standing still: 0 running, easing to 1 over a few seconds (the breath calms). */
  private rest = 0;
  private heardWallHits = 0;
  private heardCrashLands = 0;
  private input = new Input((key, down) => {
    this.hud.setKey(key, down);
    if (!down) return;
    if (key === MUTE_KEY) this.setMuted(!this.muted);
    else if (this.paused && RESUME_KEYS.includes(key)) this.setPaused(false);
    else if (key === PAUSE_KEY) this.setPaused(true);
  }, this.renderer.domElement);
  /** Whether the run is paused: everything stands still until the player carries on. */
  private paused = false;
  /** The touch screen's gestures, and whether it is held upright (the game is played sideways). */
  private touch: Touch | null = null;
  private upright = false;
  private unwatchRotation: (() => void) | null = null;
  /** The game's own time in seconds: it runs while the game does, and stands still while paused. */
  private clock = 0;
  /** Whether the sound is muted (the player's choice, kept in the browser). */
  private muted = false;
  /** The cursor over the game when it is not on the sound button: hidden in a built game (it turns the head). */
  private cursor = __DEBUG__ ? "" : "none";
  private raf = 0;
  private last = 0;
  /** Dev only: the run is held still (see debug/options.ts). */
  private held = false;
  /** Dev only: degrees the camera is turned right and up (see debug/options.ts). */
  private look: { yaw: number; pitch: number } | null = null;
  private hudReady = false;
  private worldReady = false;
  private started = false;
  /** The drawing buffer's height in pixels, for the sky's sense of how much a pixel covers. */
  private heightPx = 1;
  /** Dev only: the tuning panel (see debug/DevTools.ts). */
  private devTools: DevTools | null = null;
  /** Dev only: the design is shown instead of the world, so nothing is tone mapped. */
  private showingDesign = false;

  constructor(private host: HTMLElement) {
    // The runner meets the rings where the obstacles stand.
    this.runner.rings = this.world.serpent.obstacles.list
      .filter((o) => o.kind === "ring")
      .map((o) => o.at);
    this.runner.gaps = this.world.serpent.obstacles.gaps;
    this.runner.gapLength = OBSTACLE_GAP_LENGTH;
    // The HUD is a second pass over the same frame, so the frame is cleared by hand.
    this.renderer.autoClear = false;
    // Turn, then look up or down, then lean: the order a head moves in.
    this.camera.rotation.order = "YXZ";
    // The world and the sky are drawn in units of light and tone mapped like a camera; the HUD's shaders opt out.
    this.renderer.toneMapping = ACESFilmicToneMapping;
    // A phone draws fewer pixels than a desktop, to keep its frame rate.
    this.renderer.setPixelRatio(
      Math.min(
        window.devicePixelRatio,
        this.touchScreen ? TOUCH_PIXEL_RATIO : 2,
      ),
    );
    host.appendChild(this.renderer.domElement);
    // The cursor turns the head, so it is not drawn over the game. Dev builds keep it, for the dev tools.
    this.renderer.domElement.style.cursor = this.cursor;
    // The sound button: a click on it mutes or unmutes, and the cursor shows as a hand over it.
    this.renderer.domElement.addEventListener(
      "pointerdown",
      this.onPointerDown,
    );
    this.renderer.domElement.addEventListener(
      "pointermove",
      this.onPointerMove,
    );
    this.setMuted(readMuted());
    if (this.touchScreen) {
      // No scrolling or zooming the page: the screen is the game's.
      this.renderer.domElement.style.touchAction = "none";
      this.touch = new Touch(this.input, this.renderer.domElement, {
        tap: () => {
          if (this.paused && !this.upright) this.setPaused(false);
        },
        pause: () => this.setPaused(true),
      });
      // Held upright, the game asks to be turned, and waits.
      this.unwatchRotation = watchRotation((upright) => {
        this.upright = upright;
      });
    }
    window.addEventListener("resize", this.resize);
    // Leaving the window (another tab or app) pauses the run, so it never runs on unseen.
    window.addEventListener("blur", this.onBlur);
    if (__DEBUG__) {
      this.applyDebugOptions();
      // Loaded on its own, and only in dev builds: production builds leave it out entirely.
      import("../debug/DevTools").then(({ DevTools }) => {
        this.devTools = new DevTools(this.devTarget(), () => {
          this.devTools = null;
        });
      });
    }
    this.resize();
    this.raf = requestAnimationFrame(this.frame);

    // Loading: the HUD needs its fonts before it can be painted for real, the serpent's model must arrive, and the
    // far sky is baked a strip a frame (see load). Once all are done, the loading screen fades and the run starts.
    this.hud.ready.then(() => {
      this.hudReady = true;
    });
    // The hands ride with the camera, so the camera is part of the world.
    this.world.scene.add(this.camera);
    this.camera.add(this.hands.object);
    Promise.all([this.world.ready, this.hands.ready]).then(() => {
      this.worldReady = true;
    });
  }

  /** While loading, each frame: bake the next piece of the sky, and start the run once everything is ready. */
  private load() {
    if (!this.sky.baked) {
      this.sky.bake(this.renderer);
      bootProgress(0.3 + 0.6 * this.sky.progress);
      if (__DEBUG__ && this.sky.baked)
        console.info(`Sky baked by ${Math.round(performance.now())} ms`);
      return;
    }
    if (!this.hudReady || !this.worldReady) return;
    this.started = true;
    // One frame with everything in place, so the run never appears half drawn.
    requestAnimationFrame(() =>
      bootDone(() => {
        run.screen = "playing";
      }),
    );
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
    this.look = options.look;
    if (options.from !== null) {
      run.distance = options.from;
      this.runner.travelled = options.from * this.runner.settings.RUN_LENGTH;
    }
    if (options.reference) {
      new TextureLoader().load(REFERENCE_URL, (picture) => {
        picture.colorSpace = SRGBColorSpace;
        // The design is shown as painted: no sky, and no tone mapping to shift its colours.
        this.sky.object.visible = false;
        this.showingDesign = true;
        this.renderer.toneMapping = NoToneMapping;
        this.world.showPicture(picture);
      });
    }
  }

  /** Dev only: what the dev tools can reach. */
  private devTarget(): DevTarget {
    const game = this;
    return {
      renderer: this.renderer,
      settings: {
        game: this.settings,
        run: this.runner.settings,
        head: this.head.settings,
        hands: this.hands.settings,
        serpent: this.world.serpent.settings,
        sky: this.sky.settings,
      },
      apply: (group) => {
        if (group === "sky") this.sky.apply();
      },
      rebakeSky: () => this.sky.rebake(),
      get held() {
        return game.held;
      },
      set held(held: boolean) {
        game.held = held;
      },
      get distance() {
        return run.distance;
      },
      set distance(distance: number) {
        run.distance = distance;
        game.runner.travelled = distance * game.runner.settings.RUN_LENGTH;
      },
      get pixelRatio() {
        return game.renderer.getPixelRatio();
      },
      set pixelRatio(ratio: number) {
        game.renderer.setPixelRatio(ratio);
        game.resize();
      },
    };
  }

  private resize = () => {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.heightPx = h * this.renderer.getPixelRatio();
    this.sky.setSize(w * this.renderer.getPixelRatio(), this.heightPx);
    this.hud.resize(w, h, this.renderer.getPixelRatio());
  };

  private frame = (now: number) => {
    // A paused run stands still; a held one (dev) stands still in time as well.
    const realDt = Math.min((now - this.last) / 1000, 0.1);
    const frameDt = this.paused ? 0 : realDt;
    this.clock += frameDt;
    const dt = this.held ? 0 : frameDt;
    const time = this.held ? 0 : this.clock;
    this.last = now;
    const playing = run.screen === "playing";
    // A touch screen held upright waits, paused, until it is turned sideways and tapped.
    if (this.upright && playing && !this.paused) this.setPaused(true);
    this.touch?.update(now);
    const running = playing && !this.paused;
    if (!this.started) this.load();
    // While playing, the sky keeps baking what it needs as the sun sinks, a thin piece a frame.
    else this.sky.bake(this.renderer);
    if (!this.showingDesign) {
      // The eye adapts as the light fades: the exposure rises toward dusk.
      const { EXPOSURE: start, EXPOSURE_END: end } = this.settings;
      // A fall darkens the view before the player is put back.
      this.renderer.toneMappingExposure =
        (start + (end - start) * this.sky.dusk) *
        (1 - this.runner.darkness) *
        (this.paused ? PAUSE_DIM : 1);
    }

    this.runner.update(dt, this.input, running && !this.held);
    this.runner.applyTo(this.camera, this.world.serpent);
    this.lookAtHead();
    this.footsteps();
    this.wallHit();
    this.slide();
    this.wind(running);
    this.breath(running, dt);
    // The head turns on the frame's real time, so it can look round while a dev option holds the run still.
    this.head.update(frameDt, this.input.pointer);
    this.head.applyTo(this.camera);
    this.hands.update(this.runner.handsState, this.clock);
    if (__DEBUG__ && this.look) {
      this.camera.rotation.y -= (this.look.yaw * Math.PI) / 180;
      this.camera.rotation.x += (this.look.pitch * Math.PI) / 180;
    }
    this.world.update(
      this.runner.travelled,
      this.runner.settings.RUN_LENGTH + SERPENT_HEAD_GAP,
      this.camera.position,
    );
    this.sky.update(this.camera, this.heightPx, time, run.distance);

    this.renderer.clear();
    this.renderer.render(this.world.scene, this.camera);
    this.sky.drawShafts(this.renderer, this.world.scene, this.camera, (on) => {
      this.world.mask(on);
      this.hands.setMask(on);
    });
    this.hud.setVisible(playing);
    this.hud.update(
      run.distance,
      run.speed,
      this.runner.settings.SPEED_FAST,
      run.balance,
    );
    this.hud.render(this.renderer);
    if (__DEBUG__) this.devTools?.frame(now);
    this.raf = requestAnimationFrame(this.frame);
  };

  /** Pause the run or carry it on. Only a run in play can be paused. */
  private setPaused(paused: boolean) {
    if (paused && run.screen !== "playing") return;
    this.paused = paused;
    this.hud.setPaused(paused);
  }

  private onBlur = () => this.setPaused(true);

  /**
   * Over the last stretch of the run, the view turns up toward the serpent's eyes, until at the end it looks into
   * them (the cursor can still look round from there).
   */
  private lookAtHead() {
    const toEnd = this.runner.settings.RUN_LENGTH - this.runner.travelled;
    const t = Math.min(1, Math.max(0, 1 - toEnd / SERPENT_LOOK_FROM));
    const w = t * t * (3 - 2 * t);
    if (w <= 0 || this.runner.handsState.falling >= 0) return;
    const to = lookDir.subVectors(
      this.world.serpent.gaze,
      this.camera.position,
    );
    const yaw = Math.atan2(-to.x, -to.z);
    const pitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    // The shorter way round.
    let turn = yaw - this.camera.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.camera.rotation.y += turn * w;
    this.camera.rotation.x += (pitch - this.camera.rotation.x) * w;
  }

  /** Mute or unmute the sound, show it on the button, and remember it for next time. */
  private setMuted(muted: boolean) {
    this.muted = muted;
    this.sound.setMuted(muted);
    this.hud.setMuted(muted);
    try {
      localStorage.setItem(MUTE_STORAGE, muted ? "1" : "0");
    } catch {
      // Storage can be blocked (a private window): the choice just lasts for this visit.
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.hud.overMute(e.offsetX, e.offsetY)) this.setMuted(!this.muted);
  };

  private onPointerMove = (e: PointerEvent) => {
    const over = this.hud.overMute(e.offsetX, e.offsetY);
    this.renderer.domElement.style.cursor = over ? "pointer" : this.cursor;
  };

  /**
   * The runner's breath: panting under the run, harder the faster they go; held in a jump (with the effort of it as
   * they push off); silent in a fall or a tumble.
   */
  private breath(playing: boolean, dt: number) {
    if (this.runner.jumps !== this.heardJumps) {
      this.heardJumps = this.runner.jumps;
      const wander = 1 + (Math.random() * 2 - 1) * JUMP_EFFORT_SPREAD;
      this.sound.play("jump-effort", {
        volume: JUMP_EFFORT_VOLUME,
        rate: wander,
      });
    }
    const pace = Math.min(
      1,
      this.runner.speed / this.runner.settings.SPEED_FAST,
    );
    const airborne = this.runner.handsState.falling >= 0;
    const held = this.runner.height > 0.05 ? BREATH_HELD : 1;
    // Standing still (at the head), the panting calms over a few seconds, quieter and slower.
    const still = this.runner.speed < 0.05 ? 1 : 0;
    this.rest += (still - this.rest) * (1 - Math.exp(-dt / 2.5));
    const calm = 1 - 0.75 * this.rest;
    const volume =
      playing && !airborne
        ? (BREATH_VOLUME + BREATH_FAST * pace) * held * calm
        : 0;
    this.sound.setLoop(
      "breath",
      volume,
      (0.97 + 0.08 * pace) * (1 - 0.12 * this.rest),
      WIND_EASE,
    );
  }

  /**
   * The wind, high in the sky: always there once the run is on, louder and a little higher the faster the run, and
   * rushing up in a fall or a tumble.
   */
  private wind(playing: boolean) {
    const pace = Math.min(
      1,
      this.runner.speed / this.runner.settings.SPEED_FAST,
    );
    const tumbling = this.runner.handsState.falling >= 0;
    const volume = !playing
      ? 0
      : tumbling
        ? WIND_FALL
        : WIND_VOLUME + WIND_FAST * pace;
    this.sound.setLoop(
      "wind",
      volume,
      0.92 + 0.16 * (tumbling ? 1 : pace),
      WIND_EASE,
    );
  }

  /** A slide's scrape over the stone as it starts: louder and a little higher the faster the run. */
  private slide() {
    if (this.runner.slides === this.heardSlides) return;
    this.heardSlides = this.runner.slides;
    const pace = Math.min(
      1,
      this.runner.speed / this.runner.settings.SPEED_FAST,
    );
    const wander = 1 + (Math.random() * 2 - 1) * SLIDE_SPREAD;
    this.sound.play("slide", {
      volume: SLIDE_VOLUME + SLIDE_FAST * pace,
      rate: (0.95 + 0.1 * pace) * wander,
    });
  }

  /**
   * A heavy blow: into a gap's far face (louder the faster they hit it), or into a ring, which is heavier and cleaner:
   * the recording with its hiss cut, and a thump made in the browser under it. Then, as they fall, a softer thump when
   * their back lands on the road.
   */
  private wallHit() {
    if (this.runner.crashLands !== this.heardCrashLands) {
      this.heardCrashLands = this.runner.crashLands;
      this.sound.thump(WALL_HIT_LAND_VOLUME, 70, 30, 0.25, 0.5);
    }
    if (this.runner.wallHits === this.heardWallHits) return;
    this.heardWallHits = this.runner.wallHits;
    const wander = 1 + (Math.random() * 2 - 1) * WALL_HIT_SPREAD;
    if (this.runner.wallHitHeavy) {
      this.sound.play("wall-hit", {
        volume: WALL_HIT_RING_VOLUME,
        rate: WALL_HIT_PITCH * wander,
        lowpass: WALL_HIT_LOWPASS,
      });
      this.sound.thump(WALL_HIT_THUMP_VOLUME);
      return;
    }
    this.sound.play("wall-hit", {
      volume: WALL_HIT_VOLUME * (0.55 + 0.45 * this.runner.wallHitStrength),
      rate: WALL_HIT_PITCH * wander,
    });
  }

  /** A step for each footfall since the last frame: louder and a little higher flat out, a landing heavier. */
  private footsteps() {
    const steps = this.runner.footfalls;
    if (steps === this.heardSteps) return;
    this.heardSteps = steps;
    const pace = Math.min(
      1,
      this.runner.speed / this.runner.settings.SPEED_FAST,
    );
    const landed = this.runner.landed;
    const wander = (spread: number) => 1 + (Math.random() * 2 - 1) * spread;
    this.sound.play("footstep", {
      volume:
        FOOTSTEP_VOLUME *
        (0.75 + 0.35 * pace) *
        (landed ? 1.5 : 1) *
        wander(FOOTSTEP_VOLUME_SPREAD),
      rate: (landed ? 0.85 : 0.95 + 0.1 * pace) * wander(FOOTSTEP_PITCH_SPREAD),
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.sound.dispose();
    this.renderer.domElement.removeEventListener(
      "pointerdown",
      this.onPointerDown,
    );
    this.renderer.domElement.removeEventListener(
      "pointermove",
      this.onPointerMove,
    );
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("blur", this.onBlur);
    this.touch?.dispose();
    this.unwatchRotation?.();
    this.input.dispose();
    this.world.dispose();
    this.hands.dispose();
    this.sky.dispose();
    this.hud.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
