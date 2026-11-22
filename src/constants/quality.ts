/**
 * How much the game draws, by device and by how it is running (see src/quality/).
 *
 * Two things decide it:
 * - The device's PROFILE (phone, tablet, desktop, or low for a software renderer), chosen once at the start. It sets what
 *   cannot change while the game runs: edge smoothing, the sky's baked sizes, texture sharpness, how many wisps.
 * - The LEVEL (3 the full picture, down to 0 the lightest), which starts at the profile's level, steps down on its own if
 *   the frame rate is too low, and (up to the profile's `ceiling`) climbs when the frames have room to spare: a phone starts
 *   at its lightest and may climb one level. It sets only what can change at once: how many pixels are drawn, how many steps
 *   the sea of clouds is marched in, the sun's shafts, how far ahead the body is drawn.
 *
 * Nothing here changes how the game plays, only how much of it is drawn.
 */

/** The kinds of device. */
export type ProfileName = "desktop" | "tablet" | "phone" | "low";

/** What is fixed for a device when the game starts. */
export interface Profile {
  /** The level the game starts at (and the highest a return visit starts at). */
  level: number;
  /**
   * The highest level the frame-rate watcher may climb to by itself once play is steady (see Governor). Never below `level`.
   * A phone starts at its lightest and climbs only as far as this, if its frames have room to spare.
   */
  ceiling: number;
  /**
   * How slow a frame may be (the median, in milliseconds) before the level goes down one: behind the loading screen
   * (`calibrateMs`) and while playing (`governMs`). A desktop is forgiving (a fast machine at a big resolution can sit
   * near a 60 Hz frame and still play well, and it must look as the game was made); a phone is not.
   */
  calibrateMs: number;
  governMs: number;
  /** Smooth the edges by multisampling (costs memory and bandwidth). */
  antialias: boolean;
  /** The pixels along a face of the baked clouds (start of the run, and dusk), and of the baked air. */
  skyStart: number;
  skyEnd: number;
  skyAir: number;
  /** The edge in pixels of the map the baked sea of clouds is made from (made once when the game starts). */
  seaMap: number;
  /** How many strips each cloud face is baked in while loading, and while playing: more strips, a thinner piece a frame. */
  bakeStrips: number;
  bakeStripsPlaying: number;
  /** The sun must move this many degrees before the air is baked again (and the light it casts remade). */
  airRebakeDegrees: number;
  /** How many wisps of cloud stream past. */
  wisps: number;
  /** How sharply the body's and head's textures are filtered at a low angle (anisotropic filtering). */
  anisotropy: number;
  /**
   * How much of its size each model's pictures are kept at, on a side (0.5 is a quarter of the memory): the pictures
   * are made smaller as the model loads, before the graphics card sees them (game/shrinkTextures.ts). The head's are the
   * largest (two of 4096 pixels: 190 MB on the card).
   */
  textureScale: { head: number; body: number; obstacles: number };
  /** Use the lighter head (a smaller file with smaller pictures: see SERPENT_HEAD_LITE_FILE) rather than the full one. */
  liteHead: boolean;
  /**
   * Use the copies of the models whose pictures are GPU-compressed (KTX2, made by tools/ktx; see game/loadModel.ts): they stay
   * compressed in the graphics card, about a quarter of the memory, and are not shrunk (`textureScale` does not apply to them).
   * Desktops keep the JPEG models as designed.
   */
  compressedTextures: boolean;
}

export const PROFILES: Record<ProfileName, Profile> = {
  // The full picture: the game as designed.
  desktop: {
    level: 3,
    ceiling: 3,
    calibrateMs: 30,
    governMs: 34,
    antialias: true,
    skyStart: 1024,
    skyEnd: 1024,
    skyAir: 256,
    seaMap: 512,
    bakeStrips: 8,
    bakeStripsPlaying: 128,
    airRebakeDegrees: 0.03,
    wisps: 36,
    anisotropy: 8,
    textureScale: { head: 1, body: 1, obstacles: 1 },
    liteHead: false,
    compressedTextures: false,
  },
  tablet: {
    level: 2,
    ceiling: 2,
    calibrateMs: 19.5,
    governMs: 22,
    antialias: true,
    skyStart: 768,
    skyEnd: 512,
    skyAir: 256,
    seaMap: 512,
    bakeStrips: 12,
    bakeStripsPlaying: 96,
    airRebakeDegrees: 0.06,
    wisps: 24,
    anisotropy: 4,
    textureScale: { head: 1, body: 1, obstacles: 1 },
    liteHead: true,
    compressedTextures: true,
  },
  phone: {
    level: 0,
    ceiling: 1,
    calibrateMs: 18.5,
    governMs: 21,
    antialias: false,
    skyStart: 512,
    skyEnd: 256,
    skyAir: 128,
    seaMap: 256,
    bakeStrips: 16,
    bakeStripsPlaying: 64,
    airRebakeDegrees: 0.1,
    wisps: 16,
    anisotropy: 2,
    textureScale: { head: 1, body: 0.5, obstacles: 0.5 },
    liteHead: true,
    compressedTextures: true,
  },
  low: {
    level: 0,
    ceiling: 0,
    calibrateMs: 40,
    governMs: 40,
    antialias: false,
    skyStart: 512,
    skyEnd: 256,
    skyAir: 128,
    seaMap: 256,
    bakeStrips: 32,
    bakeStripsPlaying: 64,
    airRebakeDegrees: 0.1,
    wisps: 12,
    anisotropy: 1,
    textureScale: { head: 0.5, body: 0.5, obstacles: 0.5 },
    liteHead: true,
    compressedTextures: false,
  },
};

/** What can change at once, for each level (index 0 to 3). */
export interface Level {
  /** The most pixels drawn a frame: the picture is drawn at fewer than the window has, and stretched up to it. */
  maxPixels: number;
  /** How many steps a ray is marched through the sea of clouds. */
  seaSteps: number;
  /** The sea's finishing touches: how many samples its shadow takes (5 is full), and whether its finest layer of billows is read. */
  seaShadowTaps: number;
  seaFine: boolean;
  /** The sun's shafts: 0 off, 1 without the near body, hands and head in them, 2 in full. */
  shafts: 0 | 1 | 2;
  /** How far ahead the body is drawn, and how far from the player it is drawn in full stone, in metres. */
  ahead: number;
  near: number;
}

export const LEVELS: readonly Level[] = [
  {
    maxPixels: 700_000,
    seaSteps: 12,
    seaShadowTaps: 3,
    seaFine: false,
    shafts: 0,
    ahead: 500,
    near: 32,
  },
  {
    maxPixels: 1_300_000,
    seaSteps: 16,
    seaShadowTaps: 3,
    seaFine: false,
    shafts: 0,
    ahead: 650,
    near: 32,
  },
  {
    maxPixels: 3_000_000,
    seaSteps: 24,
    seaShadowTaps: 5,
    seaFine: true,
    shafts: 1,
    ahead: 800,
    near: 40,
  },
  // The full picture: only a screen far bigger than a 4K one is drawn at less than its own pixels.
  {
    maxPixels: 9_000_000,
    seaSteps: 36,
    seaShadowTaps: 5,
    seaFine: true,
    shafts: 2,
    ahead: 800,
    near: 48,
  },
];

/**
 * The frame-rate governor: it steps the level down when the frames are too slow, and cautiously tries stepping back up (see
 * GOVERNOR_PROBE_AFTER below), backing off if that does not hold. It looks at the median of GOVERNOR_FRAMES frames, ignoring the first GOVERNOR_SETTLE seconds of play
 * (the first-use hitches), the first GOVERNOR_QUIET seconds after a change, and any frame longer than GOVERNOR_LONGEST
 * milliseconds (a tab switch). It steps down when the median is over the profile's `governMs` in two windows in a
 * row, no more than GOVERNOR_STEPS times, and no sooner than GOVERNOR_GAP seconds after the last step.
 */
export const GOVERNOR_FRAMES = 90;
export const GOVERNOR_SETTLE = 2;
export const GOVERNOR_QUIET = 1;
export const GOVERNOR_LONGEST = 250;
export const GOVERNOR_STEPS = 3;
export const GOVERNOR_GAP = 4;

/** Where the level reached on a device is kept, so the next visit starts there (the frame rate is not guessed twice). */
export const QUALITY_STORAGE = "serpents-spine.quality.v2";

/**
 * Telling the devices apart. A touch screen whose shorter side is under PHONE_SHORT_SIDE CSS pixels is a phone, else a
 * tablet; a tablet that reports DEVICE_MEMORY_LOW gigabytes or less (Chrome only) is treated as a phone. A software
 * renderer (its name matches SOFTWARE_RENDERER) is the lowest profile.
 */
export const PHONE_SHORT_SIDE = 600;
export const DEVICE_MEMORY_LOW = 3;
export const SOFTWARE_RENDERER = /swiftshader|llvmpipe|software|basic render/i;

/**
 * The calibration behind the loading screen (see quality/Calibrator.ts): once everything is loaded, the real scene is
 * drawn for CALIBRATION_SETTLE frames (the first are slow) and then timed for CALIBRATION_FRAMES; if the median frame is
 * over the profile's `calibrateMs` (a little under a 60 Hz frame on a phone, so there is room for what a run adds) the level goes
 * down one and it is timed again, down to level 0. A frame over CALIBRATION_LONGEST milliseconds is ignored. The level
 * it settles on is kept for CALIBRATION_DAYS days (a fresh one skips the calibration, so a return visit loads faster;
 * after that it is measured again, so a phone that was hot or busy once is not held back for good).
 */
export const CALIBRATION_SETTLE = 20;
export const CALIBRATION_FRAMES = 60;
export const CALIBRATION_LONGEST = 250;
export const CALIBRATION_DAYS = 14;

/**
 * Stepping back UP (see Governor): a machine that was busy for a while must not stay held back. After
 * GOVERNOR_PROBE_AFTER seconds of steady play below its ceiling the governor tries the next level up for a window; if it
 * does not hold it goes back and waits twice as long (up to GOVERNOR_PROBE_MAX seconds). It never tries sooner than
 * GOVERNOR_PROBE_ASK seconds after any change.
 */
export const GOVERNOR_PROBE_AFTER = 20;
export const GOVERNOR_PROBE_MAX = 300;
export const GOVERNOR_PROBE_ASK = 6;

/**
 * The calibration must finish on any device (see Calibrator): a level whose first CALIBRATION_QUICK_FRAMES frames have a
 * median over CALIBRATION_QUICK times the limit is given up on at once, and after CALIBRATION_GIVE_UP milliseconds in all it
 * settles on level 0. The governor treats a run of GOVERNOR_LONG_RUN long frames in a row as a really slow device (not a
 * tab switch or a one-off hitch) and counts them as slow.
 */
export const CALIBRATION_QUICK = 2.5;
export const CALIBRATION_QUICK_FRAMES = 10;
export const CALIBRATION_GIVE_UP = 8000;
/**
 * Trying levels above the one that held (see Calibrator): only started while the measuring has taken less than
 * CALIBRATION_UP_BEFORE milliseconds. A try that fails makes the game wait GOVERNOR_PROBE_AFTER_FAILED seconds of play before
 * it tries again by itself (a phone that could not hold the level above, while cool and still, is unlikely to later).
 */
export const CALIBRATION_UP_BEFORE = 5000;
export const GOVERNOR_PROBE_AFTER_FAILED = 90;
/** After this long (milliseconds) the loading screen says the device is slow to measure, so the bar standing still is not taken for a freeze. */
export const CALIBRATION_NOTE_MS = 3000;
export const GOVERNOR_LONG_RUN = 6;

/**
 * Frames in a row that may throw an error before the game gives up and says so (see Game.frame): one or two are only lost.
 */
export const FAILED_FRAMES = 30;

/**
 * A phone's browser kills a page that uses too much memory, without telling it (see quality/Crash.ts). While the game runs
 * on a touch screen it marks itself "running" and keeps the mark fresh every CRASH_BEAT_MS; leaving or hiding the page
 * clears it. A mark that is older than CRASH_STALE_MS (so no other tab is keeping it) but newer than CRASH_MAX_AGE_MS means
 * the last visit was killed: the device then plays it safe (the lowest profile) for SAFE_DAYS days.
 */
export const CRASH_BEAT_MS = 5000;
export const CRASH_STALE_MS = 20_000;
export const CRASH_MAX_AGE_MS = 3_600_000;
export const SAFE_DAYS = 7;
