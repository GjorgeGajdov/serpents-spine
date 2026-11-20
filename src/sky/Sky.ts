import {
  BackSide,
  type DataTexture,
  DirectionalLight,
  Group,
  MathUtils,
  Mesh,
  PMREMGenerator,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
  Vector3,
  type WebGLCubeRenderTarget,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import {
  CLOUD_DRIFT,
  DUSK_CLOUD_SATURATION,
  HORIZON_HAZE,
  HORIZON_HAZE_AMOUNT,
  HORIZON_MIST,
  HORIZON_MIST_AMOUNT,
  SEA_AO,
  SEA_BANK_SIZE,
  SEA_BILLOW_SIZE,
  SEA_CAULI,
  SEA_CREASE,
  SEA_DEPTH,
  SEA_DETAIL,
  SEA_FLATTEN,
  SEA_FLOOR,
  SEA_GAP,
  SEA_HAZE,
  SEA_LOW_SUN,
  SEA_MIST,
  SEA_NORMAL_REACH,
  SEA_NORMAL_SOFT,
  SEA_REACH,
  SEA_SCALE,
  SEA_SHADE_LIGHT,
  SEA_SHADE_LIGHT_END,
  SEA_SHADOW,
  SEA_SKY_CONTRAST,
  SEA_SKY_LIGHT,
  SEA_SKY_LIGHT_END,
  SEA_SOFTNESS,
  SEA_STEPS,
  SEA_STYLE,
  SEA_SUN_LIGHT,
  SEA_SUN_LIGHT_END,
  SEA_THICKNESS,
  SEA_TINT,
  SEA_TINT_END,
  SEA_WIND_X,
  SEA_WIND_Z,
  SHAFT_STRENGTH,
  SHAFT_TINT,
  SKY_ALTITUDE_KM,
  SKY_LIGHT,
  SUN_AZIMUTH,
  SUN_ELEVATION,
  SUN_ELEVATION_END,
  SUN_LIGHT,
  SUN_SINK_EASE,
  WISP_OPACITY,
  WISP_SIZE_MAX,
  WISP_SIZE_MIN,
} from "../constants";
import type { Level } from "../constants";
import { quality } from "../quality";
import { SkyBake } from "./SkyBake";
import { SunShafts } from "./SunShafts";
import { Wisps } from "./Wisps";
import { sunlightAt } from "./air";
import { seaNoiseTexture } from "./seaNoise";
import { PUFF_TILE, seaPuffTexture } from "./seaPuff";
import { DOME_FRAG, DOME_VERT } from "./shaders/dome";

/** The dome's radius, in metres: well inside the camera's far plane. */
const DOME_RADIUS = 300;
/** Past this distance along a ray, the sea is all haze and is not marched. */
const SEA_FAR = 60000;
/** How much more of the dusk clouds shows each frame once they are baked: in full after about two seconds. */
const END_FADE_IN = 1 / 120;
/** The air is baked again once the sun has moved this many degrees since it was last baked (the profile's). */
const AIR_REBAKE_DEGREES = quality.profile.airRebakeDegrees;

/** GLSL for a number, always with a decimal point. */
const glsl = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

/** 0 below a, 1 above b, smooth between. */
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Point `out` at the sun, `azimuth` degrees left of the run and `elevation` degrees up. */
function sunToward(azimuth: number, elevation: number, out: Vector3): Vector3 {
  const az = MathUtils.degToRad(azimuth);
  const el = MathUtils.degToRad(elevation);
  // The run goes toward -z; the sun is to the left of it (-x).
  return out.set(
    -Math.sin(az) * Math.cos(el),
    Math.sin(el),
    -Math.cos(az) * Math.cos(el),
  );
}

/** `out` = a + (b - a) * t, for r, g, b arrays. */
function mixInto(out: Vector3, a: number[], b: number[], t: number) {
  out.set(
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  );
}

/**
 * The sky: a low sun over a sea of clouds, setting as the run goes on. Add `object` to the scene; call `bake`
 * each frame (it is cheap when there is nothing to bake) and `update` each frame; the sky can be shown once
 * `baked`.
 *
 * - The far sky is baked (SkyBake): the air for the sun where it is now, and the clouds lit for the start of the
 *   run and for its end. As the sun sinks, the air is baked again and the clouds blend from one to the other.
 *   The clouds are turned slowly round the player as they are drawn, so they drift.
 * - The sun's disc and glare are drawn live, so they stay sharp.
 * - The sea of clouds is marched live in the dome's shader, in world space, so it passes beneath the player as
 *   they run and drifts in the wind. Its light, and the wisps', fades from the start's to dusk's.
 * - Wisps of cloud stream past close by (Wisps).
 * - The sun's shafts are added over the finished world (SunShafts): call `drawShafts` after drawing it.
 *
 * Its tunable numbers are in `settings`; after changing them, call `apply`.
 */
export class Sky {
  /**
   * The sky's tunable numbers, named for their constants in src/constants (colours as r, g, b). The sky reads them
   * from here, so the dev tools can change them while the game runs; in a built game they are just the constants.
   */
  readonly settings = {
    SUN_AZIMUTH,
    SUN_ELEVATION,
    SUN_ELEVATION_END,
    SUN_SINK_EASE,
    SUN_LIGHT,
    SKY_LIGHT,
    CLOUD_DRIFT,
    SHAFT_STRENGTH,
    SHAFT_TINT: [...SHAFT_TINT],
    SEA_DEPTH,
    SEA_THICKNESS,
    SEA_BANK_SIZE,
    SEA_BILLOW_SIZE,
    SEA_STEPS,
    SEA_HAZE,
    SEA_SOFTNESS,
    SEA_DETAIL,
    SEA_SHADOW,
    SEA_MIST,
    SEA_STYLE,
    SEA_NORMAL_SOFT,
    SEA_AO,
    SEA_GAP,
    SEA_CAULI,
    SEA_SCALE,
    SEA_FLATTEN,
    SEA_FLOOR,
    SEA_CREASE,
    SEA_SKY_CONTRAST,
    SEA_NORMAL_REACH,
    SEA_TINT: [...SEA_TINT],
    SEA_TINT_END: [...SEA_TINT_END],
    HORIZON_MIST,
    HORIZON_MIST_AMOUNT,
    HORIZON_HAZE,
    HORIZON_HAZE_AMOUNT,
    DUSK_CLOUD_SATURATION,
    SEA_WIND_X,
    SEA_WIND_Z,
    SEA_SUN_LIGHT: [...SEA_SUN_LIGHT],
    SEA_SKY_LIGHT: [...SEA_SKY_LIGHT],
    SEA_SHADE_LIGHT: [...SEA_SHADE_LIGHT],
    SEA_SUN_LIGHT_END: [...SEA_SUN_LIGHT_END],
    SEA_SKY_LIGHT_END: [...SEA_SKY_LIGHT_END],
    SEA_SHADE_LIGHT_END: [...SEA_SHADE_LIGHT_END],
    WISP_COUNT: quality.profile.wisps,
    WISP_OPACITY,
    WISP_SIZE_MIN,
    WISP_SIZE_MAX,
  };
  readonly object = new Group();
  /**
   * The sun as a light on the world: add it (and its target) to the scene. Its colour and strength follow the
   * sunlight as the sun sinks; it is never removed or hidden (see the keep-it-fast skill), only dimmed.
   */
  readonly sunLight = new DirectionalLight();
  /** Toward the sun where it is now, in world space. */
  readonly sunDir = new Vector3();
  /** How far the sun has sunk from its start toward its end, 0 to 1: how far toward dusk the light is. */
  dusk = 0;
  private bakeJob: SkyBake;
  private noise: DataTexture = seaNoiseTexture();
  /** The baked cumulus map the sea reads in its puff style (SEA_STYLE 3), and what it was baked for. */
  private puff: DataTexture | null = null;
  private puffFor = "";
  private dome: Mesh;
  private material: ShaderMaterial;
  private wisps: Wisps;
  private shafts: SunShafts;
  private wind = new Vector2();
  private cloudTurn = new Vector2(1, 0);
  private seconds = 0;
  private sunRadiance = new Vector3();
  /** The sunlight the start's clouds were lit by, and the sunlight now over it (see the dome's startSunScale). */
  private startSun = new Vector3();
  private startSunScale = new Vector3(1, 1, 1);
  private scratchSun = new Vector3();
  /** The light on the sea of clouds and the wisps, shared by both. */
  private light = {
    sun: new Vector3(),
    sky: new Vector3(),
    shade: new Vector3(),
  };
  /** The sun's height now, and when the air was last baked for it, in degrees. */
  private elevation = Number.NaN;
  private airElevation = Number.NaN;
  /** What the start's and the end's clouds were baked for, to know when they must be baked again. */
  private startFor = "";
  private endFor = "";
  /** A change in the dev tools wants its new sky soon: bake in big pieces until it is done. */
  private hurry = false;
  /** How far the dusk clouds have faded in since their bake finished, 0 to 1 (they never just appear). */
  private endShown = 0;
  /** The sky's light on the world, made from the baked air each time it is baked again (see `environment`). */
  private pmrem: PMREMGenerator | null = null;
  private lightTarget: WebGLRenderTarget | null = null;
  private lightVersion = -1;
  /** The wisps' sizes they were last laid out for. */
  private wispSize = `${WISP_SIZE_MIN},${WISP_SIZE_MAX}`;
  /** The quality level's limits: the most sea steps, and the shafts (0 off, 1 without the near things, 2 in full). */
  private seaStepCap = SEA_STEPS;
  private shaftMode: 0 | 1 | 2 = 2;

  constructor() {
    if (__DEBUG__) this.debugOverrides();
    this.bakeJob = new SkyBake(this.sunDir, {
      start: quality.profile.skyStart,
      end: quality.profile.skyEnd,
      air: quality.profile.skyAir,
    });
    this.material = new ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      defines: this.seaDefines(),
      uniforms: {
        airMap: { value: this.bakeJob.air.texture },
        cloudStart: { value: this.bakeJob.start.target.texture },
        cloudEnd: { value: this.bakeJob.end.target.texture },
        cloudBlend: { value: 0 },
        seaSteps: { value: SEA_STEPS },
        seaShadowTaps: { value: 5 },
        seaFine: { value: 1 },
        startSunScale: { value: this.startSunScale },
        seaNoise: { value: this.noise },
        seaPuff: { value: this.noise },
        sunDir: { value: this.sunDir },
        sunRadiance: { value: this.sunRadiance },
        cloudTurn: { value: this.cloudTurn },
        wind: { value: this.wind },
        pixelAngle: { value: 0.001 },
        sunLight: { value: this.light.sun },
        skyLight: { value: this.light.sky },
        shadeLight: { value: this.light.shade },
      },
      side: BackSide,
      // Tested against the depth the world left, and drawn last (renderOrder below): see DOME_VERT.
      depthTest: true,
      depthWrite: false,
    });
    this.dome = new Mesh(
      new SphereGeometry(DOME_RADIUS, 48, 24),
      this.material,
    );
    // Always drawn, and drawn last of the opaque things, at the far end of the depth range: the sea is only marched
    // where nothing is in front of it. The wisps (see-through) are drawn after.
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 1000;

    this.wisps = new Wisps(this.noise, this.sunDir, this.light);
    this.object.add(this.dome, this.wisps.object);
    // The towers' shapes are the same in both bakes, so the start's tells the shafts where the gaps are.
    this.shafts = new SunShafts(
      this.bakeJob.start.target.texture,
      this.cloudTurn,
      this.sunDir,
    );
    this.setSun(0);
    this.apply();
    this.hurry = false;
  }

  /**
   * Put `settings` to work. Light, colour, wind and wisps change at once; the sea's shape recompiles its shader;
   * a new sun or a new depth of the sea starts the far sky's bakes over.
   */
  apply() {
    const s = this.settings;
    this.shafts.tint.fromArray(s.SHAFT_TINT);
    this.wisps.setCount(s.WISP_COUNT);
    this.wisps.setOpacity(s.WISP_OPACITY);
    const size = `${s.WISP_SIZE_MIN},${s.WISP_SIZE_MAX}`;
    if (size !== this.wispSize) {
      this.wispSize = size;
      this.wisps.lay(s.WISP_SIZE_MIN, s.WISP_SIZE_MAX);
    }
    if (Math.round(s.SEA_STYLE) === 3) this.bakePuff();
    // A material's defines are compiled into its shader: change them only when they differ.
    const defines = this.seaDefines();
    if (JSON.stringify(defines) !== JSON.stringify(this.material.defines)) {
      this.material.defines = defines;
      this.material.needsUpdate = true;
    }
    this.bakeJob.setSeaDepth(s.SEA_DEPTH);
    const startFor = `${s.SUN_AZIMUTH},${s.SUN_ELEVATION},${s.SEA_DEPTH}`;
    const endFor = `${s.SUN_AZIMUTH},${s.SUN_ELEVATION_END},${s.SEA_DEPTH}`;
    if (startFor !== this.startFor) {
      this.startFor = startFor;
      this.bakeJob.start.restart(
        sunToward(s.SUN_AZIMUTH, s.SUN_ELEVATION, this.scratchSun),
      );
      sunlightAt(SKY_ALTITUDE_KM, this.scratchSun, this.startSun);
      this.hurry = true;
    }
    if (endFor !== this.endFor) {
      this.endFor = endFor;
      this.bakeJob.end.restart(
        sunToward(s.SUN_AZIMUTH, s.SUN_ELEVATION_END, this.scratchSun),
      );
      this.hurry = true;
    }
    // The sun may have moved: aim it again and bake the air for it.
    this.elevation = Number.NaN;
    this.airElevation = Number.NaN;
  }

  /** Bake every part of the far sky again from scratch. */
  rebake() {
    this.startFor = "";
    this.endFor = "";
    this.apply();
  }

  /** Size the sky's screen passes for a drawing buffer of `width` x `height` pixels. */
  setSize(width: number, height: number) {
    this.shafts.setSize(width, height);
  }

  /** Apply a quality level (see constants/quality.ts): how many sea steps, and how much of the sun's shafts. */
  setLevel(level: Level) {
    this.seaStepCap = level.seaSteps;
    this.material.uniforms.seaShadowTaps.value = level.seaShadowTaps;
    this.material.uniforms.seaFine.value = level.seaFine ? 1 : 0;
    this.shaftMode = level.shafts;
  }

  /**
   * After the world (with this sky in it) is drawn: add the sun's shafts over it. `mask(on)` turns everything in
   * the world plain black and back (see SunShafts.render).
   */
  drawShafts(
    renderer: WebGLRenderer,
    world: Scene,
    camera: PerspectiveCamera,
    mask: (on: boolean, light: boolean) => void,
  ) {
    if (!this.object.visible || this.shaftMode === 0) return;
    this.shafts.render(
      renderer,
      world,
      this.object,
      camera,
      this.seconds,
      this.shaftMode === 1,
      mask,
    );
  }

  /** How much of what the first sight of the sky needs is baked, 0 to 1. */
  get progress(): number {
    return this.bakeJob.progress;
  }

  /** The sky is ready to be shown. */
  get baked(): boolean {
    return this.bakeJob.ready;
  }

  /**
   * The light the sky casts on the world, for the scene's environment: soft light from all round and the
   * reflections in shiny things. Made from the baked air, so it follows the sunset. Null until the air is baked.
   */
  get environment(): Texture | null {
    return this.lightTarget?.texture ?? null;
  }

  /** The baked air, as it is: the colour of the air in any direction (for haze over distant things). */
  get air(): Texture {
    return this.bakeJob.air.texture;
  }

  /**
   * Bake the next pieces of the far sky, if anything is behind: big pieces until the sky is ready (behind the
   * loading screen) or after a change in the dev tools, thin ones while playing.
   */
  bake(renderer: WebGLRenderer) {
    // Once the air has been baked again, remake the light the sky casts from it.
    if (this.bakeJob.airVersion !== this.lightVersion) {
      this.lightVersion = this.bakeJob.airVersion;
      if (this.lightVersion > 0) {
        this.pmrem ??= new PMREMGenerator(renderer);
        // Into the same target each time (three.js's types say a cube target; it takes the one it made).
        this.lightTarget = this.pmrem.fromCubemap(
          this.bakeJob.air.texture,
          this.lightTarget as unknown as WebGLCubeRenderTarget | null,
        );
      }
    }
    if (this.bakeJob.idle) {
      this.hurry = false;
      return;
    }
    const strips =
      !this.bakeJob.ready || this.hurry
        ? quality.profile.bakeStrips
        : quality.profile.bakeStripsPlaying;
    this.bakeJob.step(renderer, strips);
  }

  /**
   * Each frame: the sun sinks with the run's `progress` (0 to 1), the light follows it, the sea and the wisps
   * drift with the wind, the far clouds turn, and the shader learns how much of the world a pixel covers.
   * `seconds` is the clock.
   */
  update(
    camera: PerspectiveCamera,
    heightPx: number,
    seconds: number,
    progress: number,
  ) {
    const s = this.settings;
    this.setSun(progress);
    this.seconds = seconds;
    // The sea and the wisps drift with the wind. The sea's shader reads its pattern at (place + wind), so its
    // offset is the opposite of the way it moves.
    const flowX = -s.SEA_WIND_X;
    const flowZ = -s.SEA_WIND_Z;
    this.wind.set(-flowX * seconds, -flowZ * seconds);
    const turn = MathUtils.degToRad(s.CLOUD_DRIFT * progress);
    this.cloudTurn.set(Math.cos(turn), Math.sin(turn));
    this.wisps.update(seconds, flowX, flowZ);
    const fov = MathUtils.degToRad(camera.fov);
    this.material.uniforms.seaSteps.value = Math.max(
      1,
      Math.min(
        Math.round(s.SEA_STEPS),
        // The soft volume spends its steps leaping through clear air: it is allowed three times the surface's.
        this.seaStepCap,
      ),
    );
    this.material.uniforms.pixelAngle.value =
      (2 * Math.tan(fov / 2)) / Math.max(1, heightPx);
  }

  /** Put the sun where it is at `progress` along the run, and the light with it. */
  private setSun(progress: number) {
    const s = this.settings;
    const p = Math.min(1, Math.max(0, progress)) ** s.SUN_SINK_EASE;
    const elevation =
      s.SUN_ELEVATION + (s.SUN_ELEVATION_END - s.SUN_ELEVATION) * p;
    const span = s.SUN_ELEVATION - s.SUN_ELEVATION_END;
    this.dusk =
      span === 0
        ? 0
        : Math.min(1, Math.max(0, (s.SUN_ELEVATION - elevation) / span));
    // The clouds' dusk bake is shown only once it is finished, fading in over about two seconds; until then the
    // start's stands in.
    this.endShown = this.bakeJob.end.ready
      ? Math.min(1, this.endShown + END_FADE_IN)
      : 0;
    this.material.uniforms.cloudBlend.value = this.dusk * this.endShown;
    mixInto(this.light.sun, s.SEA_SUN_LIGHT, s.SEA_SUN_LIGHT_END, this.dusk);
    mixInto(this.light.sky, s.SEA_SKY_LIGHT, s.SEA_SKY_LIGHT_END, this.dusk);
    mixInto(
      this.light.shade,
      s.SEA_SHADE_LIGHT,
      s.SEA_SHADE_LIGHT_END,
      this.dusk,
    );
    // The sun's light on the world: its colour, and its strength.
    const r = this.sunRadiance;
    const peak = Math.max(r.x, r.y, r.z);
    this.sunLight.position.copy(this.sunDir);
    if (peak > 0)
      this.sunLight.color.setRGB(r.x / peak, r.y / peak, r.z / peak);
    this.sunLight.intensity = peak * s.SUN_LIGHT;
    // The beams fade as the sun goes down behind the sea of clouds.
    this.shafts.strength = s.SHAFT_STRENGTH * smooth(-1.2, 1.2, elevation);
    if (elevation === this.elevation) return;
    this.elevation = elevation;
    sunToward(s.SUN_AZIMUTH, elevation, this.sunDir);
    sunlightAt(SKY_ALTITUDE_KM, this.sunDir, this.sunRadiance);
    const ratio = (now: number, then: number) =>
      then > 0 ? Math.min(1.5, now / then) : 0;
    this.startSunScale.set(
      ratio(this.sunRadiance.x, this.startSun.x),
      ratio(this.sunRadiance.y, this.startSun.y),
      ratio(this.sunRadiance.z, this.startSun.z),
    );
    if (
      Number.isNaN(this.airElevation) ||
      Math.abs(elevation - this.airElevation) >= AIR_REBAKE_DEGREES
    ) {
      this.airElevation = elevation;
      this.bakeJob.restartAir();
    }
  }

  /**
   * Dev only: `?s=SEA_THICKNESS:300,SEA_TINT:0.9/0.95/1.1` sets settings from the address bar (a list is split by `/`), to
   * try a look without a rebuild.
   */
  private debugOverrides() {
    const raw = new URLSearchParams(location.search).get("s");
    if (!raw) return;
    const s = this.settings as Record<string, unknown>;
    for (const pair of raw.split(",")) {
      const [key, value] = pair.split(":");
      if (!(key in s) || value === undefined) continue;
      s[key] = Array.isArray(s[key])
        ? value.split("/").map(Number)
        : Number(value);
    }
  }

  /** Bake the cumulus map the puff style reads, again only when what it is made from has changed. */
  private bakePuff() {
    const s = this.settings;
    const sun = sunToward(s.SUN_AZIMUTH, s.SUN_ELEVATION, this.scratchSun);
    const flat = Math.hypot(sun.x, sun.z) || 1;
    const low = Math.min(SEA_LOW_SUN, s.SUN_ELEVATION);
    const key = `${s.SUN_AZIMUTH},${s.SUN_ELEVATION},${s.SEA_THICKNESS},${s.SEA_GAP},${s.SEA_CAULI},${s.SEA_SCALE},${s.SEA_FLATTEN}`;
    if (key === this.puffFor) return;
    this.puffFor = key;
    const next = seaPuffTexture({
      sunX: sun.x / flat,
      sunZ: sun.z / flat,
      size: quality.profile.seaMap,
      elevationHigh: s.SUN_ELEVATION,
      elevationLow: low,
      thickness: s.SEA_THICKNESS,
      gap: s.SEA_GAP,
      cauliflower: s.SEA_CAULI,
      scale: s.SEA_SCALE,
      flatten: s.SEA_FLATTEN,
    });
    this.material.uniforms.seaPuff.value = next;
    this.puff?.dispose();
    this.puff = next;
  }

  /** The sea of clouds' shape, as the numbers compiled into the dome's shader. */
  private seaDefines(): Record<string, string | number> {
    const s = this.settings;
    return {
      SEA_TOP: glsl(-s.SEA_DEPTH),
      SEA_THICKNESS: glsl(s.SEA_THICKNESS),
      SEA_BANK: glsl(s.SEA_BANK_SIZE),
      SEA_BILLOW: glsl(s.SEA_BILLOW_SIZE),
      // The most steps the loop can take: the shader's `seaSteps` (a uniform) says how many it takes.
      SEA_STEPS: Math.max(SEA_STEPS, Math.round(s.SEA_STEPS)),
      SEA_REACH: glsl(SEA_REACH),
      SEA_FAR: glsl(SEA_FAR),
      SEA_HAZE: glsl(s.SEA_HAZE),
      SEA_SOFTNESS: glsl(Math.max(0.01, s.SEA_SOFTNESS)),
      SEA_DETAIL: glsl(s.SEA_DETAIL),
      SEA_SHADOW: glsl(s.SEA_SHADOW),
      SEA_MIST: glsl(s.SEA_MIST),
      SEA_STYLE: Math.round(s.SEA_STYLE),
      SEA_NORMAL_SOFT: glsl(s.SEA_NORMAL_SOFT),
      SEA_AO: glsl(s.SEA_AO),
      SEA_GAP: glsl(s.SEA_GAP),
      SEA_FLOOR: glsl(s.SEA_FLOOR),
      SEA_CREASE: glsl(s.SEA_CREASE),
      SEA_SKY_CONTRAST: glsl(s.SEA_SKY_CONTRAST),
      SEA_NORMAL_REACH: glsl(s.SEA_NORMAL_REACH),
      PUFF_SIZE: glsl(quality.profile.seaMap),
      SEA_SUN_HIGH: glsl(Math.sin((s.SUN_ELEVATION * Math.PI) / 180)),
      SEA_SUN_LOW: glsl(
        Math.sin((Math.min(SEA_LOW_SUN, s.SUN_ELEVATION) * Math.PI) / 180),
      ),
      SEA_TINT_END: `vec3(${s.SEA_TINT_END.map(glsl).join(", ")})`,
      PUFF_TILE: glsl(PUFF_TILE),
      SEA_CAULI: glsl(s.SEA_CAULI),
      SEA_TINT: `vec3(${s.SEA_TINT.map(glsl).join(", ")})`,
      HORIZON_MIST: glsl(Math.max(0.001, s.HORIZON_MIST)),
      HORIZON_MIST_AMOUNT: glsl(s.HORIZON_MIST_AMOUNT),
      HORIZON_HAZE: glsl(Math.max(0.001, s.HORIZON_HAZE)),
      HORIZON_HAZE_AMOUNT: glsl(s.HORIZON_HAZE_AMOUNT),
      DUSK_CLOUD_SATURATION: glsl(s.DUSK_CLOUD_SATURATION),
    };
  }

  dispose() {
    this.bakeJob.dispose();
    this.lightTarget?.dispose();
    this.pmrem?.dispose();
    this.sunLight.dispose();
    this.wisps.dispose();
    this.shafts.dispose();
    this.noise.dispose();
    this.puff?.dispose();
    this.material.dispose();
    this.dome.geometry.dispose();
  }
}
