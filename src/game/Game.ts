import {
  ACESFilmicToneMapping,
  PerspectiveCamera,
  Vector3,
  WebGLRenderer,
} from "three";
import { Sound } from "../audio/Sound";
import { bootDone, bootLine, bootStage } from "../boot";
import { askControls } from "../chooseControls";
import {
  BOOT_SLOW_MS,
  BREATH_FAST,
  BREATH_HELD,
  BREATH_VOLUME,
  CALIBRATION_NOTE_MS,
  CINEMA_FADE_IN,
  CINEMA_FADE_OUT,
  DEATH_HOLD,
  ENDING_BEAT_FAST,
  ENDING_BEAT_SLOW,
  ENDING_BEAT_VOLUME,
  ENDING_BOOM_VOLUME,
  ENDING_HUSH_FADE,
  ENDING_QUAKE,
  ENDING_RING_PITCH,
  ENDING_RING_VOLUME,
  ENDING_ROAR_LOW_PITCH,
  ENDING_ROAR_LOW_VOLUME,
  ENDING_ROAR_PITCH,
  ENDING_ROAR_VOLUME,
  ENDING_RUMBLE_VOLUME,
  ENDING_SUB_VOLUME,
  EXPOSURE,
  EXPOSURE_END,
  FAILED_FRAMES,
  FOOTSTEP_PITCH_SPREAD,
  FOOTSTEP_VOLUME,
  FOOTSTEP_VOLUME_SPREAD,
  FROM_START_KEY,
  GLASSES_BLINK,
  GLASSES_CLICK_VOLUME,
  GLASSES_DIM,
  GLASSES_KEY,
  GLASSES_OFF_DELAY,
  GLASSES_PUT_ON,
  GLASSES_SWISH_VOLUME,
  GLASSES_TAKE_OFF,
  GOVERNOR_PROBE_AFTER_FAILED,
  GUIDE_IN,
  GUIDE_OUT,
  GUIDE_SECONDS,
  GUIDE_STRENGTH,
  HEAD_FETCH_AT,
  HEAD_HOLD_BEFORE,
  JUMP_EFFORT_SPREAD,
  JUMP_EFFORT_VOLUME,
  LEVELS,
  MUSIC_ENDING_FILE,
  MUSIC_ENDING_FROM,
  MUSIC_ENDING_VOLUME,
  MUSIC_FADE_IN,
  MUSIC_FADE_OUT,
  MUSIC_PREFETCH_FROM,
  MUTE_KEY,
  MUTE_STORAGE,
  OBSTACLE_GAP_LENGTH,
  PAUSE_DIM,
  PAUSE_KEY,
  REPO_URL,
  RESUME_KEYS,
  RETRY_KEYS,
  SERPENT_HEAD_GAP,
  SERPENT_LOOK_FROM,
  SERPENT_SEGMENT,
  SLIDE_FAST,
  SLIDE_SPREAD,
  SLIDE_VOLUME,
  SPEED_RUN,
  TOUCH_BALANCE_EASE,
  TOUCH_BALANCE_PUSH,
  TOUCH_GAP_FORGIVE,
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
import { cursors } from "../cursor";
import type { DevTools } from "../debug/DevTools";
import { LOOP_PACE, LOOP_STRIDES } from "../debug/loop";
import { debugOptions } from "../debug/options";
import type { DevTarget } from "../debug/types";
import { showFailed } from "../failed";
import { Hud } from "../hud/Hud";
import type { HudTexts } from "../hud/types";
import { t } from "../i18n";
import {
  Calibrator,
  Governor,
  markRunning,
  quality,
  rememberLevel,
} from "../quality";
import { watchRotation } from "../rotate";
import { Sky } from "../sky/Sky";
import { Glasses, type GlassesCue } from "./Glasses";
import { Hands } from "./Hands";
import { Head } from "./Head";
import { Input } from "./Input";
import { Runner } from "./Runner";
import { Touch, isTouchScreen } from "./Touch";
import { World } from "./World";
import { makeKtx2Loader } from "./ktx";
import { run } from "./run";

/** How many frames the HUD and the head are warmed for behind the loading screen. */
const WARM_FRAMES = 3;
/** How many frames the "ready" line stays on the loading screen after the device is tuned (about half a second). */
const READY_HOLD_FRAMES = 30;

/** A pointer that is in the middle (the mouse look is off in the ending's quake). */
const NO_POINTER = { x: 0, y: 0, inside: false };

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
    ready: t("pause.ready"),
    start: t("pause.start"),
    link: t("pause.link"),
    fell: t("fell.title"),
    knocked: t("fell.knocked"),
    reached: t("fell.reached"),
    retry: t("fell.retry"),
    guideRest: t("guide.rest"),
    guideLean: t("guide.lean"),
    guideRun: t("guide.run"),
    carryOn: t("fell.carryOn"),
    fromStart: t("fell.fromStart"),
    thanks: t("end.title"),
    endInfo: t("end.info"),
    again: t("end.again"),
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
  // Chosen at the start from the device (quality/): edge smoothing cannot change later. The canvas is opaque (the sky
  // covers every pixel), and a computer with two graphics cards is asked for the stronger one.
  private renderer = new WebGLRenderer({
    antialias: quality.profile.antialias,
    alpha: false,
    powerPreference: "high-performance",
  });
  /** Far enough to see the serpent's body stretch away ahead of the player. */
  private camera = new PerspectiveCamera(70, 1, 0.1, 2000);
  private sky = new Sky();
  /** Reads the models' GPU-compressed pictures (see ktx.ts): made before any model is asked for. */
  readonly ktx2 = makeKtx2Loader(this.renderer);
  private world = new World(this.sky);
  private runner = new Runner();
  /** Whether the game is played on a touch screen (a phone or a tablet): tilt and swipes, see Touch. */
  private touchScreen = isTouchScreen();
  private hud = new Hud(hudTexts(), this.touchScreen, quality.name !== "low");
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
  /** The ending's music: off, playing, or held while the game is paused. */
  private musicState: "off" | "on" | "held" = "off";
  /** How much is drawn (see constants/quality.ts): the level the game is at, which the governor steps down if slow. */
  private level = quality.startLevel;
  private governor = new Governor(
    quality.startLevel,
    (level) => this.setLevel(level),
    quality.profile.governMs,
    quality.ceiling,
    (level) => rememberLevel(level),
  );
  /** Dev only: a pixel ratio set in the dev tools, which the level's pixel ceiling leaves alone. */
  private ratioOverride: number | null = null;
  /** The window changed size since the last frame: lay out again, once, in the next frame. */
  private resizePending = false;
  /** Something changed that a paused run must draw once more (the pause itself, a resize). */
  private dirty = true;
  /** Frames the HUD and the head are drawn behind the loading screen before the run (first draws are slow). */
  private warmFrames = 0;
  private warming = false;
  /** The serpent's head (fetched after the run begins) is in and prepared, or will never come: the runner may reach it. */
  private headReady = false;
  /** Measuring the device behind the loading screen (see Calibrator), and the frames the "ready" line is held for. */
  private calibrator: Calibrator | null = null;
  private calibrated = quality.calibrated;
  private readyHold = 0;
  private lastRatio = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private input = new Input((key, down) => {
    this.hud.setKey(key, down);
    this.dirty = true;
    if (!down) return;
    if (key === MUTE_KEY) this.setMuted(!this.muted);
    else if (key === GLASSES_KEY) this.toggleGlasses();
    else if (this.runner.over && RETRY_KEYS.includes(key))
      this.retry(this.runner.canContinue);
    else if (this.runner.over && key === FROM_START_KEY) this.retry(false);
    else if (this.paused && RESUME_KEYS.includes(key)) this.setPaused(false);
    else if (key === PAUSE_KEY && !this.runner.over) this.setPaused(true);
  }, this.renderer.domElement);
  /** Whether the run is paused: everything stands still until the player carries on. */
  private paused = false;
  /** The run has really been under way once (before that, a pause card says "Ready", not "Paused"). */
  private begun = false;
  /** The touch screen is asking how to balance (see chooseControls.ts): the run waits. */
  private choosing = false;
  /** Whether the balance hint shows the tilt (see the frame). */
  private shownTilt = true;
  /** The touch screen's gestures, and whether the game is asking to be turned sideways (and so waits). */
  private touch: Touch | null = null;
  private upright = false;
  private unwatchRotation: (() => void) | null = null;
  /** The game's own time in seconds: it runs while the game does, and stands still while paused. */
  private clock = 0;
  /** The sunglasses: on or off, the right arm's animation, and how dark the shade is (see Glasses). */
  private glasses = new Glasses((cue) => this.glassesCue(cue));
  /** Whether the player wants the sunglasses on (their choice, kept until the page is reloaded): the head takes them off, not this. */
  private wantGlasses = false;
  private shownGlasses = false;
  /** Seconds since the arrival at the head began (0 before it), for when the glasses come off. */
  private arrivedFor = 0;
  /** The ending's part last heard (see endingSounds), and when its next beat falls, in seconds into the quake. */
  private heardEndPhase = 0;
  private beatAt = 0;
  /** The ringing of the quake's peak has begun (once a quake). */
  private ringHeard = false;
  /** How far the HUD's play pieces are hidden in the ending, 0 to 1. */
  private cinema = 0;
  /** Dev only: the dev tools' scrub is holding the sunglasses' animation. */
  private scrubbing = false;
  /** Whether the sound is muted (the player's choice, kept in the browser). */
  private muted = false;
  /** The cursor over the game when it is not on the sound button: hidden in a built game (it turns the head). */
  private cursor = __DEBUG__ ? "" : "none";
  /** Where the pointer is over the game (CSS pixels), for the cursor on the cards; off the screen at first. */
  private pointerX = -1;
  private pointerY = -1;
  /** The card after a fall is showing, and when it appeared (the game's clock, seconds): keys are ignored just after. */
  private overShown = false;
  private overSince = 0;
  /** A tap just opened the link: the tap that follows it (to carry on) is not one. */
  private linkTapped = false;
  private linkHover = false;
  private raf = 0;
  private last = 0;
  /** Dev only: the run is held still (see debug/options.ts). */
  private held = false;
  /** Dev only: degrees the camera is turned right and up (see debug/options.ts). */
  private look: { yaw: number; pitch: number } | null = null;
  /** Dev only: the HUD is hidden (see debug/options.ts). */
  private hideHud = false;
  private hudReady = false;
  private worldReady = false;
  private started = false;
  /** The drawing buffer's height in pixels, for the sky's sense of how much a pixel covers. */
  private heightPx = 1;
  /** Dev only: the tuning panel (see debug/DevTools.ts). */
  private devTools: DevTools | null = null;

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
    // How much is drawn: the level's limits (pixels, sea steps, shafts, draw distance); resize() works the pixels out.
    this.applyLevel();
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
    this.glasses.snap(this.wantGlasses);
    this.shownGlasses = this.wantGlasses;
    this.hud.setGlasses(this.wantGlasses);
    if (this.touchScreen) {
      // No scrolling or zooming the page: the screen is the game's.
      this.renderer.domElement.style.touchAction = "none";
      // Gentler balance on a touch screen (a thumb on glass is less exact than a key).
      this.runner.easeBalance(TOUCH_BALANCE_EASE, TOUCH_BALANCE_PUSH);
      this.runner.easeGaps(TOUCH_GAP_FORGIVE);
      this.touch = new Touch(this.input, this.renderer.domElement, {
        tap: () => {
          if (this.linkTapped) {
            this.linkTapped = false;
            return;
          }
          // With two buttons showing, only a button carries on (a tap beside them does nothing).
          if (this.runner.over) {
            if (!this.runner.canContinue) this.retry(false);
          } else if (this.paused && !this.upright) this.setPaused(false);
        },
      });
      // Held upright, the game asks to be turned, and waits (unless the page has turned itself sideways, see rotate.ts).
      this.unwatchRotation = watchRotation((asking) => {
        this.upright = asking;
        this.onResize();
      });
    }
    window.addEventListener("resize", this.onResize);
    // A phone can report its size late or wrongly just after it turns, so the size is also taken again as soon as the
    // game's own area changes, when the visible part of the page does, and a moment after a turn.
    window.addEventListener("orientationchange", this.onTurn);
    window.addEventListener("pageshow", this.onResize);
    window.visualViewport?.addEventListener("resize", this.onResize);
    this.watchSize = new ResizeObserver(this.onResize);
    this.watchSize.observe(this.host);
    // Leaving the window (another tab or app) pauses the run, so it never runs on unseen.
    window.addEventListener("blur", this.onBlur);
    // Mobile browsers do not always report a blur when the player switches app: a hidden page pauses, and is silent.
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onBlur);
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
    Promise.all([this.world.ready, this.hands.ready]).then(
      () => {
        this.worldReady = true;
        this.sound.start();
      },
      // A model that could not be downloaded, even after trying again: say so, and offer to start again.
      (error) => showFailed(error),
    );
    // A fast load goes by without the line changing; a slow one says what it is waiting for.
    setTimeout(() => {
      if (!this.worldReady) bootLine(t("boot.fetching"), false);
    }, BOOT_SLOW_MS);
  }

  /** While loading, each frame: bake the next piece of the sky, and start the run once everything is ready. */
  private load(frameMs: number) {
    if (!this.sky.baked) {
      this.sky.bake(this.renderer);
      bootStage("sky", this.sky.progress);
      if (__DEBUG__ && this.sky.baked)
        console.info(`Sky baked by ${Math.round(performance.now())} ms`);
      return;
    }
    if (!this.hudReady || !this.worldReady) return;
    // A few frames with the HUD and the head drawn behind the loading screen: their first draws (compiling, uploading the
    // head's large pictures) would otherwise stall the first frames of the run.
    if (this.warmFrames < WARM_FRAMES) {
      this.warmFrames++;
      this.warming = true;
      this.world.serpent.warm(true);
      this.hands.warm(true);
      this.hud.warm(true);
      return;
    }
    this.warming = false;
    this.world.serpent.warm(false);
    this.hands.warm(false);
    this.hud.warm(false);
    // Measure the device: the real scene is drawn behind the loading screen at the level the profile starts at, and the
    // level goes down until the frames hold (see Calibrator). A recent result for this device skips it. Not while a dev
    // option holds the run still (the picture must not depend on the machine).
    if (!this.calibrated && !this.held) {
      this.calibrated = true;
      this.calibrator = new Calibrator(
        this.level,
        (level) => this.setLevel(level),
        quality.profile.calibrateMs,
        quality.ceiling,
      );
      bootLine(t("boot.tuning"), true);
    }
    if (this.calibrator) {
      this.calibrator.frame(frameMs);
      // A slow device takes a while to measure: say so, so the bar standing still is not taken for a freeze.
      if (this.calibrator.elapsed > CALIBRATION_NOTE_MS)
        bootLine(t("boot.slow"), true);
      bootStage("tune", this.calibrator.progress);
      if (!this.calibrator.done) return;
      // Settled: keep the level, tell the governor where it stands, and hold the "ready" line for a moment.
      this.setLevel(this.calibrator.level);
      rememberLevel(this.level);
      this.governor.reset(
        this.level,
        this.calibrator.upFailed ? GOVERNOR_PROBE_AFTER_FAILED : undefined,
      );
      this.calibrator = null;
      this.readyHold = READY_HOLD_FRAMES;
      bootLine(t("boot.ready"), false);
      return;
    }
    if (this.readyHold > 0) {
      this.readyHold--;
      return;
    }
    this.started = true;
    // One frame with everything in place, so the run never appears half drawn.
    requestAnimationFrame(() =>
      bootDone(() => {
        run.screen = "playing";
        markRunning();
        // A touch screen asks how to balance first (the run waits, paused, until it is answered).
        if (this.touch) {
          this.choosing = true;
          askControls((mode) => {
            const answered = this.touch?.choose(mode) ?? Promise.resolve();
            this.choosing = false;
            this.dirty = true;
            // The tap that chose is the player's go: the run starts by itself once the phone has answered about its tilt (an
            // iPhone asks the player, over the game, and the run must not go on behind that), unless the phone is still upright
            // (the picture asking to turn it waits for its own tap).
            answered.then(() => {
              if (this.paused && !this.upright && !this.runner.over)
                this.setPaused(false);
            });
          });
        }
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
    this.hideHud = options.hideHud;
    // Reachable from the console, to step the sunglasses through their animation by hand.
    (globalThis as Record<string, unknown>).__glasses = this.glasses;
    (globalThis as Record<string, unknown>).__tune = {
      put: GLASSES_PUT_ON,
      take: GLASSES_TAKE_OFF,
      hands: this.hands.settings,
    };
    // Reachable from the console: pose frame `phase` (0 to 1) of a seamless loop of a run, to capture as a looping picture (hold
    // the run still first: `?d=0.12&v=13.5&b=0&nohud`). Round the loop the road slides one segment past and the runner takes
    // whole strides, so the last frame leads back to the first. The sky and the horizon do not move: they are the held
    // picture's. Numbers: debug/loop.ts.
    (globalThis as Record<string, unknown>).__loop = (phase: number) => {
      const turn = 2 * Math.PI * phase;
      this.runner.poseStride(turn * LOOP_STRIDES, LOOP_PACE);
      this.world.serpent.scroll(SERPENT_SEGMENT * phase);
    };
    if (options.glassesOn) this.glasses.snap(true);
    if (options.glasses)
      this.glasses.freeze(options.glasses.progress, options.glasses.putting);
    if (options.from !== null) {
      run.distance = options.from;
      this.runner.travelled = options.from * this.runner.settings.RUN_LENGTH;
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
      simulateEnd: () => this.simulateEnd(),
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
      get qualityText() {
        return `${quality.name}, level ${game.level}`;
      },
      get pixelRatio() {
        return game.renderer.getPixelRatio();
      },
      set pixelRatio(ratio: number) {
        game.ratioOverride = ratio;
        game.resize();
      },
    };
  }

  /** Put the current level's limits to work on the parts that draw. */
  private applyLevel() {
    const level = LEVELS[this.level];
    this.world.serpent.setLevel(level);
    this.sky.setLevel(level);
  }

  /** Draw less: the frame rate was too low for the level the game was at (see Governor). */
  private setLevel(level: number) {
    if (level === this.level) return;
    this.level = level;
    this.applyLevel();
    // The pixel ceiling changed with the level.
    this.resize();
    if (__DEBUG__) console.info(`Quality level ${level}`);
  }

  /**
   * Fit the canvas to the window. The picture is drawn at no more pixels than the level allows (the canvas is stretched
   * to the window by CSS), however big the window or sharp the screen: a ratio of device pixels to CSS pixels of at most
   * 2 (1.25 on a touch screen), and lowered further so that width x height x ratio squared stays within the level's
   * `maxPixels`. The HUD is laid out again only if the size or the ratio really changed.
   */
  private resize = () => {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    // Not measured yet (a phone mid-turn can say 0): wait for the next event.
    if (w < 1 || h < 1) return;
    const cap = this.touchScreen ? TOUCH_PIXEL_RATIO : 2;
    let ratio = Math.min(window.devicePixelRatio, cap);
    const most = LEVELS[this.level].maxPixels;
    if (w * h * ratio * ratio > most) ratio = Math.sqrt(most / (w * h));
    if (this.ratioOverride !== null) ratio = this.ratioOverride;
    this.dirty = true;
    if (
      w === this.lastWidth &&
      h === this.lastHeight &&
      ratio === this.lastRatio
    )
      return;
    this.lastWidth = w;
    this.lastHeight = h;
    this.lastRatio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.heightPx = h * ratio;
    this.sky.setSize(w * ratio, this.heightPx);
    this.hud.resize(w, h, ratio);
  };

  /** A window's resize event: the work is done once, in the next frame, however many events come (a phone's address bar). */
  private onResize = () => {
    this.resizePending = true;
  };

  /** The device turned: its new size is not always known yet, so it is taken again a little later too. */
  private onTurn = () => {
    this.resizePending = true;
    for (const wait of [150, 500, 1200]) setTimeout(this.onResize, wait);
  };

  /** Watches the game's own area for any change in size (see the constructor). */
  private watchSize: ResizeObserver | null = null;
  private sizeCheck = 0;

  /** Seconds of play the guide at the start has been shown for, and whether it is over (once a visit). */
  private guideTime = 0;
  private guideDone = false;

  /**
   * The first seconds of play on a touch screen show where a finger goes (see hud/art/guide.ts): it fades in, stays, and
   * fades out, counting only the seconds the run is going, and is shown once.
   */
  private showGuide(running: boolean, dt: number) {
    if (!this.touch || this.guideDone) return;
    if (!running) {
      this.hud.setGuide(0, true);
      return;
    }
    this.guideTime += dt;
    if (this.guideTime >= GUIDE_SECONDS) {
      this.guideDone = true;
      this.hud.setGuide(0, true);
      return;
    }
    const rise = Math.min(1, this.guideTime / GUIDE_IN);
    const fall = Math.min(1, (GUIDE_SECONDS - this.guideTime) / GUIDE_OUT);
    this.hud.setGuide(GUIDE_STRENGTH * rise * fall, this.touch.tiltBalances);
  }

  /** Frames in a row that failed with an error (see frame). */
  private failures = 0;

  /**
   * One animation frame. The next one is asked for first, and a frame that throws is only that frame lost: one odd error
   * on one device must not end the game with a frozen picture and no word. If frames keep failing the game says so (with
   * the error, so it can be reported) and stops.
   */
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    try {
      this.step(now);
      this.failures = 0;
    } catch (error) {
      if (this.failures++ === 0) console.error("A frame failed", error);
      if (this.failures >= FAILED_FRAMES) {
        cancelAnimationFrame(this.raf);
        showFailed(error);
      }
    }
  };

  private step = (now: number) => {
    // The window changed size: lay out again, once, however many events came.
    if (this.resizePending) {
      this.resizePending = false;
      this.resize();
    }
    // A paused run stands still; a held one (dev) stands still in time as well.
    const realDt = Math.min((now - this.last) / 1000, 0.1);
    const frameDt = this.paused ? 0 : realDt;
    this.clock += frameDt;
    const dt = this.held ? 0 : frameDt;
    const time = this.held ? 0 : this.clock;
    const frameMs = now - this.last;
    this.last = now;
    const playing = run.screen === "playing";
    // A size missed by every event above (a phone can) is caught here, about twice a second.
    if (++this.sizeCheck >= 30) {
      this.sizeCheck = 0;
      if (
        this.host.clientWidth !== this.lastWidth ||
        this.host.clientHeight !== this.lastHeight
      )
        this.resizePending = true;
    }
    // A touch screen asking to be turned waits, paused, until it is turned sideways and tapped.
    if ((this.upright || this.choosing) && playing && !this.paused)
      this.setPaused(true);
    this.touch?.update(now);
    const running = playing && !this.paused && !this.runner.over;
    if (running) this.begun = true;
    this.showGuide(running, frameDt);
    // The balance hint shows the tilt, or (where the device reports none, once the run is under way) holding an edge.
    if (this.touch) {
      const tilt =
        this.touch.mode === "tilt" && (!this.begun || this.touch.tiltBalances);
      if (tilt !== this.shownTilt) {
        this.shownTilt = tilt;
        this.hud.setTiltHint(tilt);
      }
    }
    // The governor reads how long frames take, while the game is really being played and in view.
    this.governor.frame(frameMs, running && !this.held && !document.hidden);
    // A paused run is a still picture: once it has been drawn (with the dimming and the pause card) nothing changes, so
    // it is not drawn again until something does (a resize, the sound button, a key). It saves a phone's battery.
    if ((this.paused || this.runner.over) && this.started && !this.dirty) {
      this.wind(false);
      this.breath(false, 0);
      this.music(false);
      return;
    }
    if (this.paused || this.runner.over) this.dirty = false;
    if (!this.started) this.load(frameMs);
    // While playing, the sky keeps baking what it needs as the sun sinks, a thin piece a frame.
    else this.sky.bake(this.renderer);
    // The eye adapts as the light fades: the exposure rises toward dusk.
    const { EXPOSURE: start, EXPOSURE_END: end } = this.settings;
    // A fall darkens the view before the player is put back.
    this.renderer.toneMappingExposure =
      (start + (end - start) * this.sky.dusk) *
      (1 - this.runner.darkness) *
      (this.paused ? PAUSE_DIM : 1) *
      (1 - GLASSES_DIM * this.glasses.tint) *
      (1 - GLASSES_BLINK * this.glasses.blink);

    // The serpent's head arrives in the background and is got ready a little each frame; until it is, the runner may
    // not go all the way to it (on a fast connection it is in long before, and this never holds anyone back).
    // The head is the biggest file and only wanted at the end: it is fetched once the run is HEAD_FETCH_AT of the way
    // along (at once if the run starts or jumps past that), not on a timer.
    if (
      this.started &&
      this.runner.travelled >= this.runner.settings.RUN_LENGTH * HEAD_FETCH_AT
    )
      this.world.serpent.beginHead();
    if (this.started && !this.headReady)
      this.headReady = this.world.serpent.prepareHead(
        this.renderer,
        this.camera,
        this.world.scene,
      );
    this.runner.holdAt = this.headReady
      ? Number.POSITIVE_INFINITY
      : this.runner.settings.RUN_LENGTH - HEAD_HOLD_BEFORE;
    this.runner.update(dt, this.input, running && !this.held);
    this.updateGlasses(running ? dt : 0);
    this.world.serpent.flare = this.runner.endFlare;
    this.world.serpent.red = this.runner.endRed;
    // The eyes' halo is not dimmed by the exposure (a fall's black screen, the pause), so it is told how dark the view is.
    this.world.serpent.dim =
      1 - (1 - this.runner.darkness) * (this.paused ? PAUSE_DIM : 1);
    this.runner.applyTo(this.camera, this.world.serpent);
    this.endingSounds(running);
    // The run ended and the screen is black: the card waits for the player.
    if (this.runner.over !== this.overShown) {
      this.overShown = this.runner.over;
      this.overSince = this.clock;
      this.hud.setFell(
        this.runner.over,
        this.runner.reached,
        this.runner.knockedOut,
        this.runner.ended,
        this.runner.canContinue,
      );
      this.dirty = true;
      this.applyCursor();
    }
    this.lookAtHead();
    this.footsteps();
    this.wallHit();
    this.music(running);
    this.slide();
    this.wind(running);
    this.breath(running, dt);
    // The head turns on the frame's real time, so it can look round while a dev option holds the run still.
    // In the quake the mouse look is off: the head is thrown about on its own.
    this.head.update(
      frameDt,
      this.runner.endPhase >= 3 ? NO_POINTER : this.input.pointer,
    );
    this.head.applyTo(this.camera);
    this.hands.update(this.runner.handsState, this.clock, this.glasses);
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
    this.sky.drawShafts(
      this.renderer,
      this.world.scene,
      this.camera,
      (on, light) => {
        this.world.mask(on, light);
        this.hands.setMask(on);
      },
    );
    this.hud.setShade(this.paused ? 1 : 0);
    this.hud.setVisible(
      !this.hideHud && (playing || this.warming || this.calibrator !== null),
    );
    // The ending is a cinema: from the moment the controls are taken the play's pieces of the HUD fade away.
    const hide = this.runner.arrival > 0 || this.runner.endPhase > 0;
    const fade = hide ? frameDt / CINEMA_FADE_OUT : -frameDt / CINEMA_FADE_IN;
    this.cinema = Math.max(0, Math.min(1, this.cinema + fade));
    this.hud.setCinema(this.cinema);
    this.hud.update(
      run.distance,
      run.speed,
      this.runner.settings.SPEED_FAST,
      run.balance,
    );
    this.hud.render(this.renderer);
    if (__DEBUG__) this.devTools?.frame(now);
  };

  /** Pause the run or carry it on. Only a run in play can be paused. */
  private setPaused(paused: boolean) {
    if (paused && (run.screen !== "playing" || this.runner.over)) return;
    this.paused = paused;
    this.dirty = true;
    this.hud.setPaused(paused, !this.begun);
    this.applyCursor();
  }

  private onBlur = () => this.setPaused(true);

  private onVisibility = () => {
    if (document.hidden) {
      this.setPaused(true);
      this.sound.suspend();
    } else {
      this.sound.resume();
    }
  };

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

  /**
   * The G key or a tap on its button: put the sunglasses on or take them off with the right arm, whatever the run is doing
   * (a jump, a slide, a fall), but only in the live game: not on a card, not once the arrival at the head has begun, and not
   * in a crash. The choice is remembered for the next visit.
   */
  private toggleGlasses() {
    if (
      this.glasses.busy ||
      this.runner.arrival > 0 ||
      this.cardShown() ||
      !this.armFree()
    )
      return;
    const to = !this.wantGlasses;
    this.glasses.start(to);
    this.wantGlasses = to;
  }

  /** The right arm is free for the sunglasses: always but in a crash (a blow), and when the run is over. */
  private armFree(): boolean {
    const h = this.runner.handsState;
    return h.crash < 0 && !h.hidden && !this.runner.over;
  }

  /** Each frame: carry the sunglasses' animation on, and take them off as the arrival at the head begins. */
  private updateGlasses(dt: number) {
    if (__DEBUG__ && this.scrubGlasses()) return;
    const free = this.armFree();
    this.arrivedFor = this.runner.arrival > 0 ? this.arrivedFor + dt : 0;
    if (
      this.arrivedFor >= GLASSES_OFF_DELAY &&
      free &&
      !this.glasses.busy &&
      this.glasses.worn
    )
      this.glasses.start(false);
    this.glasses.update(dt, free);
    if (this.glasses.worn !== this.shownGlasses) {
      this.shownGlasses = this.glasses.worn;
      this.hud.setGlasses(this.shownGlasses);
      this.dirty = true;
    }
  }

  /** Dev only: the sunglasses' animation is held at the point the dev tools' scrub sets. Returns whether it is. */
  private scrubGlasses(): boolean {
    const s = this.hands.settings;
    const on = s.GLASSES_SCRUB_ON > 0.5;
    if (on) {
      this.glasses.freeze(s.GLASSES_SCRUB, s.GLASSES_SCRUB_TAKE < 0.5);
      this.scrubbing = true;
    } else if (this.scrubbing) {
      this.scrubbing = false;
      this.glasses.snap(this.wantGlasses);
    }
    return on;
  }

  /**
   * The ending's sounds: the roar and a boom as the eyes flare, then a rumble as the quake begins and a heavy beat that
   * comes quicker as it builds (the roar is a recorded sound; the rest are made in the browser).
   */
  private endingSounds(running: boolean) {
    const phase = this.runner.endPhase;
    if (!running) return;
    if (phase !== this.heardEndPhase) {
      // The eyes ignite and the roar starts together; the quake follows at once.
      if (phase === 2) {
        this.ringHeard = false;
        this.runner.flarePunch();
        this.buzz(160);
        this.sound.play("roar", {
          volume: ENDING_ROAR_VOLUME,
          rate: ENDING_ROAR_PITCH,
          limit: true,
        });
        this.sound.play("roar-low", {
          volume: ENDING_ROAR_LOW_VOLUME,
          rate: ENDING_ROAR_LOW_PITCH,
          limit: true,
        });
        this.sound.thump(ENDING_BOOM_VOLUME, 60, 26, 0.6, 2.4);
      }
      if (phase === 3) {
        this.sound.rumble(ENDING_RUMBLE_VOLUME, 2.5, ENDING_QUAKE);
      }
      this.heardEndPhase = phase;
      this.beatAt = 0;
    }
    if (phase !== 3) return;
    const q = this.runner.endQuakeTime;
    // A faint high ringing rises as the quake peaks and is cut as the screen goes black.
    if (!this.ringHeard && q > ENDING_QUAKE * 0.55) {
      this.ringHeard = true;
      const s = this.runner.settings;
      this.sound.ring(
        ENDING_RING_VOLUME,
        ENDING_RING_PITCH,
        1.2,
        ENDING_QUAKE - q + s.FALL_TIME * s.ENDING_FALL_SLOW,
      );
    }
    if (q < this.beatAt) return;
    const build = Math.min(1, q / (ENDING_QUAKE * 0.8));
    this.beatAt =
      q + ENDING_BEAT_SLOW + (ENDING_BEAT_FAST - ENDING_BEAT_SLOW) * build;
    this.sound.thump(
      ENDING_BEAT_VOLUME * (0.4 + 0.6 * build),
      80,
      32,
      0.3,
      0.7,
    );
    // A deeper thud under it, the view jolted with it, and a buzz in the hand on a phone that can.
    this.sound.thump(ENDING_SUB_VOLUME * (0.5 + 0.5 * build), 46, 24, 0.5, 1.1);
    this.runner.beatKick(0.45 + 0.55 * build);
    this.buzz(30 + 50 * build);
  }

  /** A short buzz of the phone (where the browser allows it; an iPhone does not). */
  private buzz(ms: number) {
    if (!this.touchScreen) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // Some browsers refuse it: it is only a touch.
    }
  }

  /** A sound for a moment of the sunglasses' animation (all made in the browser). */
  private glassesCue(cue: GlassesCue) {
    const swish = GLASSES_SWISH_VOLUME;
    const click = GLASSES_CLICK_VOLUME;
    switch (cue) {
      case "reach":
        this.sound.swish(swish, 500, 2000, 0.36);
        break;
      case "seat":
        this.sound.tick(click, 2100);
        break;
      case "settle":
        this.sound.tick(click * 0.4, 3100);
        break;
      case "lift":
        this.sound.tick(click * 0.8, 2500);
        this.sound.swish(swish * 0.5, 1800, 900, 0.2);
        break;
      case "away":
        this.sound.swish(swish * 0.8, 2200, 450, 0.3);
        this.sound.tick(click * 0.35, 1600);
        break;
    }
  }

  /** Mute or unmute the sound, show it on the button, and remember it for next time. */
  private setMuted(muted: boolean) {
    this.muted = muted;
    this.dirty = true;
    this.sound.setMuted(muted);
    this.hud.setMuted(muted);
    try {
      localStorage.setItem(MUTE_STORAGE, muted ? "1" : "0");
    } catch {
      // Storage can be blocked (a private window): the choice just lasts for this visit.
    }
  }

  /** Dev only: back to just before the arrival at the head, from anywhere (a run, a fall, a card), to watch the ending again. */
  private simulateEnd() {
    this.runner.simulateEnd();
    if (this.paused) this.setPaused(false);
    this.overShown = false;
    this.hud.setFell(false);
    this.glasses.snap(this.wantGlasses);
    this.heardEndPhase = 0;
    this.arrivedFor = 0;
    this.dirty = true;
    this.applyCursor();
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerX = e.offsetX;
    this.pointerY = e.offsetY;
    if (this.hud.overGlasses(e.offsetX, e.offsetY)) {
      this.toggleGlasses();
      return;
    }
    if (this.cardShown() && this.hud.overLink(e.offsetX, e.offsetY)) {
      window.open(REPO_URL, "_blank", "noopener,noreferrer");
      // On a touch screen the tap that opened it must not also carry on (it would be a second event).
      this.linkTapped = true;
      setTimeout(() => {
        this.linkTapped = false;
      }, 600);
      return;
    }
    if (this.runner.over) {
      const here = this.hud.overContinue(e.offsetX, e.offsetY);
      if (here || this.hud.overStart(e.offsetX, e.offsetY)) {
        this.retry(here);
        return;
      }
    }
    if (this.hud.overMute(e.offsetX, e.offsetY)) this.setMuted(!this.muted);
  };

  private onPointerMove = (e: PointerEvent) => {
    this.pointerX = e.offsetX;
    this.pointerY = e.offsetY;
    this.applyCursor();
  };

  /** A card is showing (paused, or after a fall): the cursor is shown, and the link can be clicked. */
  private cardShown(): boolean {
    return this.paused || this.runner.over;
  }

  /**
   * The cursor over the game: hidden while playing (the mouse turns the head); on a card the game's own pointer, and its
   * hover state over the link and the sound button.
   */
  private applyCursor() {
    const link =
      this.cardShown() && this.hud.overLink(this.pointerX, this.pointerY);
    // The link glows while the pointer is on it: a paused card is drawn again only when that changes.
    if (link !== this.linkHover) {
      this.linkHover = link;
      this.hud.setLinkHover(link);
      this.dirty = true;
    }
    const over =
      link ||
      this.hud.overMute(this.pointerX, this.pointerY) ||
      this.hud.overContinue(this.pointerX, this.pointerY) ||
      this.hud.overStart(this.pointerX, this.pointerY);
    this.renderer.domElement.style.cursor = over
      ? cursors.hover
      : this.cardShown()
        ? cursors.default
        : this.cursor;
  }

  /**
   * Try again, after a fall: once the card has been up for a moment (a key still held from the fall does not skip it).
   * With `here` (offered after enough falls) the run carries on from where it ended, else it starts from the tail.
   */
  private retry(here: boolean) {
    if (!this.runner.over || this.clock - this.overSince < DEATH_HOLD) return;
    this.runner.restart(here);
    this.glasses.snap(this.wantGlasses);
    this.overShown = false;
    this.hud.setFell(false);
    this.dirty = true;
    this.applyCursor();
  }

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

  /**
   * The ending's music: its file is fetched once the run is most of the way along; it fades in softly when the runner
   * begins to slow for the head, is held while the game is paused, and fades out if the run ends or starts over.
   * `running`: the run is going (not paused, not over).
   */
  private music(running: boolean) {
    // The music fades out as the quake begins, and does not come back.
    // Just before the eyes ignite it is cut quickly, so the roar breaks a silence.
    const hush = this.runner.endHush;
    const arriving =
      this.runner.metresLeft <= MUSIC_ENDING_FROM &&
      !this.runner.over &&
      this.runner.endPhase < 3 &&
      !hush;
    if (running && run.distance > MUSIC_PREFETCH_FROM)
      this.sound.prepareMusic(MUSIC_ENDING_FILE);
    if (running && arriving) {
      this.sound.startMusic(
        MUSIC_ENDING_FILE,
        MUSIC_ENDING_VOLUME,
        MUSIC_FADE_IN,
      );
      this.musicState = "on";
    } else if (this.musicState === "on" && !running && arriving) {
      this.sound.pauseMusic();
      this.musicState = "held";
    } else if (this.musicState !== "off" && !arriving) {
      this.sound.stopMusic(hush ? ENDING_HUSH_FADE : MUSIC_FADE_OUT);
      this.musicState = "off";
    }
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
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("orientationchange", this.onTurn);
    window.removeEventListener("pageshow", this.onResize);
    window.visualViewport?.removeEventListener("resize", this.onResize);
    this.watchSize?.disconnect();
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onBlur);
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
