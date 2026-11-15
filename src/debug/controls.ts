/**
 * What the dev tools offer, folder by folder: each control names a setting (after its constant), the group that
 * holds it, and the range a slider gives it. Dev only, so the labels are plain English rather than going through
 * t(): no player ever sees them.
 */

import type { Group } from "./types";

export interface Control {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  /** An r, g, b setting shown as three sliders (light can be brighter than 1, so not a colour picker). */
  rgb?: boolean;
  /** An r, g, b setting from 0 to 1, shown as a colour picker. */
  color?: boolean;
  /** Costly to apply (a shader recompiles), so applied when the slider is let go rather than while dragging. */
  heavy?: boolean;
}

export interface Folder {
  title: string;
  group: Group;
  /** The constants file its settings come from, for "Copy changed values". */
  file: string;
  controls: Control[];
}

export const FOLDERS: Folder[] = [
  {
    title: "HUD",
    group: "hud",
    file: "src/constants/hud.ts",
    controls: [
      // Each change repaints the mask's artwork, so it is applied when the slider is let go.
      {
        key: "HUD_CURVE",
        label: "Curve (edges larger by)",
        min: 0,
        max: 1,
        step: 0.01,
        heavy: true,
      },
    ],
  },
  {
    title: "Sun and camera",
    group: "sky",
    file: "src/constants/sky.ts",
    controls: [
      {
        key: "SUN_AZIMUTH",
        label: "Sun: degrees left",
        min: -180,
        max: 180,
        step: 1,
      },
      {
        key: "SUN_ELEVATION",
        label: "Sun: up at start",
        min: -6,
        max: 30,
        step: 0.1,
      },
      {
        key: "SUN_ELEVATION_END",
        label: "Sun: up at end",
        min: -8,
        max: 30,
        step: 0.1,
      },
      {
        key: "SUN_SINK_EASE",
        label: "Sun: sinks late (ease)",
        min: 0.3,
        max: 4,
        step: 0.05,
      },
    ],
  },
  {
    title: "Sun and camera",
    group: "game",
    file: "src/constants/sky.ts",
    controls: [
      {
        key: "EXPOSURE",
        label: "Exposure at start",
        min: 0.1,
        max: 4,
        step: 0.01,
      },
      {
        key: "EXPOSURE_END",
        label: "Exposure at end",
        min: 0.1,
        max: 4,
        step: 0.01,
      },
    ],
  },
  {
    title: "Sun's beams",
    group: "sky",
    file: "src/constants/sky.ts",
    controls: [
      { key: "SHAFT_STRENGTH", label: "Strength", min: 0, max: 2, step: 0.01 },
      {
        key: "SHAFT_TINT",
        label: "Colour",
        min: 0,
        max: 1,
        step: 0.01,
        color: true,
      },
    ],
  },
  {
    title: "Far clouds",
    group: "sky",
    file: "src/constants/sky.ts",
    controls: [
      {
        key: "CLOUD_DRIFT",
        label: "Drift over the run (deg)",
        min: -90,
        max: 90,
        step: 0.5,
      },
    ],
  },
  {
    title: "Sea of clouds",
    group: "sky",
    file: "src/constants/sky.ts",
    controls: [
      {
        key: "SEA_DEPTH",
        label: "Depth below (m)",
        min: 40,
        max: 1000,
        step: 5,
        heavy: true,
      },
      {
        key: "SEA_THICKNESS",
        label: "Billow height (m)",
        min: 20,
        max: 600,
        step: 5,
        heavy: true,
      },
      {
        key: "SEA_BANK_SIZE",
        label: "Bank size (m)",
        min: 1000,
        max: 20000,
        step: 100,
        heavy: true,
      },
      {
        key: "SEA_BILLOW_SIZE",
        label: "Billow size (m)",
        min: 200,
        max: 6000,
        step: 50,
        heavy: true,
      },
      {
        key: "SEA_HAZE",
        label: "Haze (m)",
        min: 500,
        max: 20000,
        step: 100,
        heavy: true,
      },
      {
        key: "SEA_STEPS",
        label: "March steps",
        min: 8,
        max: 96,
        step: 1,
        heavy: true,
      },
      {
        key: "SEA_WIND_X",
        label: "Wind x (m/s)",
        min: -30,
        max: 30,
        step: 0.5,
      },
      {
        key: "SEA_WIND_Z",
        label: "Wind z (m/s)",
        min: -30,
        max: 30,
        step: 0.5,
      },
      {
        key: "SEA_SUN_LIGHT",
        label: "Sunlight",
        min: 0,
        max: 8,
        step: 0.01,
        rgb: true,
      },
      {
        key: "SEA_SKY_LIGHT",
        label: "Skylight",
        min: 0,
        max: 3,
        step: 0.01,
        rgb: true,
      },
      {
        key: "SEA_SHADE_LIGHT",
        label: "Shade",
        min: 0,
        max: 2,
        step: 0.01,
        rgb: true,
      },
      {
        key: "SEA_SUN_LIGHT_END",
        label: "Dusk sunlight",
        min: 0,
        max: 8,
        step: 0.01,
        rgb: true,
      },
      {
        key: "SEA_SKY_LIGHT_END",
        label: "Dusk skylight",
        min: 0,
        max: 3,
        step: 0.01,
        rgb: true,
      },
      {
        key: "SEA_SHADE_LIGHT_END",
        label: "Dusk shade",
        min: 0,
        max: 2,
        step: 0.01,
        rgb: true,
      },
    ],
  },
  {
    title: "Wisps",
    group: "sky",
    file: "src/constants/sky.ts",
    controls: [
      { key: "WISP_COUNT", label: "Count", min: 0, max: 128, step: 1 },
      { key: "WISP_OPACITY", label: "Opacity", min: 0, max: 1.5, step: 0.01 },
      {
        key: "WISP_SIZE_MIN",
        label: "Smallest (m)",
        min: 2,
        max: 150,
        step: 1,
      },
      { key: "WISP_SIZE_MAX", label: "Largest (m)", min: 2, max: 300, step: 1 },
    ],
  },
  {
    title: "Head (cursor look)",
    group: "head",
    file: "src/constants/world.ts",
    controls: [
      {
        key: "LOOK_YAW",
        label: "Left / right (deg)",
        min: 0,
        max: 90,
        step: 1,
      },
      { key: "LOOK_UP", label: "Up (deg)", min: 0, max: 60, step: 1 },
      { key: "LOOK_DOWN", label: "Down (deg)", min: 0, max: 60, step: 1 },
      {
        key: "LOOK_DEADZONE",
        label: "Still middle",
        min: 0,
        max: 0.5,
        step: 0.01,
      },
      { key: "LOOK_RESPONSE", label: "Response", min: 0.5, max: 20, step: 0.1 },
    ],
  },
  {
    title: "Hands",
    group: "hands",
    file: "src/constants/hands.ts",
    controls: [
      {
        key: "HANDS_X",
        label: "Wrists out (m)",
        min: 0,
        max: 0.4,
        step: 0.005,
      },
      {
        key: "HANDS_Y",
        label: "Wrists up (m)",
        min: -0.5,
        max: 0.1,
        step: 0.005,
      },
      {
        key: "HANDS_Z",
        label: "Wrists ahead (m)",
        min: 0.12,
        max: 0.6,
        step: 0.005,
      },
      {
        key: "HANDS_SWING",
        label: "Arm swing (m)",
        min: 0,
        max: 0.25,
        step: 0.005,
      },
      {
        key: "HANDS_LIFT",
        label: "Swing lift (m)",
        min: 0,
        max: 0.2,
        step: 0.005,
      },
      {
        key: "HANDS_RATE",
        label: "Swings a second",
        min: 0.3,
        max: 3,
        step: 0.05,
      },
      {
        key: "HANDS_ROLL",
        label: "Palms in (rad)",
        min: -0.5,
        max: 2,
        step: 0.01,
      },
      {
        key: "HANDS_FIST",
        label: "Fist (rad a joint)",
        min: 0,
        max: 1.6,
        step: 0.01,
      },
      {
        key: "HANDS_BRACE_FROM",
        label: "Balance arms from",
        min: 0,
        max: 1,
        step: 0.01,
      },
      {
        key: "HANDS_BRACE",
        label: "Balance arms out (m)",
        min: 0,
        max: 0.4,
        step: 0.005,
      },
    ],
  },
  {
    title: "Serpent",
    group: "serpent",
    file: "src/constants/serpent.ts",
    controls: [
      {
        key: "SERPENT_RISE2",
        label: "Short rise (m)",
        min: 0,
        max: 30,
        step: 0.5,
      },
      {
        key: "SERPENT_RISE2_WAVE",
        label: "Short rise stretch (m)",
        min: 40,
        max: 800,
        step: 5,
      },
      { key: "SERPENT_SWAY", label: "Sway (m)", min: 0, max: 120, step: 1 },
      {
        key: "SERPENT_SWAY_WAVE",
        label: "Sway stretch (m)",
        min: 100,
        max: 3000,
        step: 10,
      },
      {
        key: "SERPENT_WIGGLE",
        label: "Wiggle (m)",
        min: 0,
        max: 30,
        step: 0.5,
      },
      {
        key: "SERPENT_WIGGLE_WAVE",
        label: "Wiggle stretch (m)",
        min: 50,
        max: 1000,
        step: 10,
      },
      {
        key: "SERPENT_RISE",
        label: "Rise and dive (m)",
        min: 0,
        max: 60,
        step: 0.5,
      },
      {
        key: "SERPENT_RISE_WAVE",
        label: "Rise stretch (m)",
        min: 100,
        max: 2000,
        step: 10,
      },
      {
        key: "SERPENT_AHEAD",
        label: "Drawn ahead (m)",
        min: 100,
        max: 1900,
        step: 10,
      },
      {
        key: "SERPENT_NEAR",
        label: "Full stones ahead (m)",
        min: 0,
        max: 400,
        step: 8,
      },
      {
        key: "SERPENT_HAZE",
        label: "Haze (m)",
        min: 300,
        max: 10000,
        step: 50,
      },
    ],
  },
  {
    title: "Light on the serpent",
    group: "sky",
    file: "src/constants/serpent.ts",
    controls: [
      { key: "SUN_LIGHT", label: "Sunlight", min: 0, max: 5, step: 0.05 },
      { key: "SKY_LIGHT", label: "Skylight", min: 0, max: 5, step: 0.05 },
    ],
  },
  {
    title: "Run",
    group: "run",
    file: "src/constants/run.ts",
    controls: [
      { key: "SPEED_RUN", label: "Run (m/s)", min: 0, max: 40, step: 0.5 },
      {
        key: "SPEED_FAST",
        label: "Flat out, W (m/s)",
        min: 0,
        max: 60,
        step: 0.5,
      },
      {
        key: "JUMP_HEIGHT",
        label: "Jump height (m)",
        min: 0.2,
        max: 3,
        step: 0.05,
      },
      {
        key: "JUMP_TIME",
        label: "Jump time (s)",
        min: 0.2,
        max: 2,
        step: 0.05,
      },
      {
        key: "SLIDE_TIME",
        label: "Slide time (s)",
        min: 0.3,
        max: 3,
        step: 0.05,
      },
      {
        key: "SLIDE_DROP",
        label: "Slide drop (m)",
        min: 0.2,
        max: 1.5,
        step: 0.05,
      },
      {
        key: "SPEED_RESPONSE",
        label: "Speed response",
        min: 0.2,
        max: 15,
        step: 0.1,
      },
      {
        key: "BALANCE_TIP",
        label: "Balance: tipping",
        min: 0,
        max: 6,
        step: 0.05,
      },
      {
        key: "BALANCE_GUST",
        label: "Balance: gusts",
        min: 0,
        max: 6,
        step: 0.05,
      },
      {
        key: "BALANCE_SLOPE",
        label: "Balance: bank pull",
        min: 0,
        max: 6,
        step: 0.05,
      },
      {
        key: "BALANCE_PUSH",
        label: "Balance: A/D push",
        min: 0,
        max: 10,
        step: 0.05,
      },
      {
        key: "BALANCE_DAMP",
        label: "Balance: settling",
        min: 0,
        max: 10,
        step: 0.05,
      },
      {
        key: "BALANCE_SPEED_POWER",
        label: "Balance: speed makes it harder",
        min: 0,
        max: 3,
        step: 0.05,
      },
      { key: "FALL_TIME", label: "Fall: seconds", min: 0.5, max: 6, step: 0.1 },
      {
        key: "FALL_RESTART_SPEED",
        label: "Fall: back on at (m/s)",
        min: 0,
        max: 20,
        step: 0.5,
      },
      {
        key: "RUN_LENGTH",
        label: "Length to the head (m)",
        min: 100,
        max: 10000,
        step: 50,
      },
    ],
  },
  {
    title: "Camera",
    group: "run",
    file: "src/constants/world.ts",
    controls: [
      {
        key: "CAMERA_PITCH",
        label: "Look down (deg)",
        min: -30,
        max: 45,
        step: 0.5,
      },
      {
        key: "FOV_BASE",
        label: "Field of view (deg)",
        min: 30,
        max: 120,
        step: 1,
      },
      {
        key: "FOV_PER_SPEED",
        label: "Widen per m/s",
        min: 0,
        max: 2,
        step: 0.05,
      },
      {
        key: "EYE_HEIGHT",
        label: "Eye height (m)",
        min: 0.3,
        max: 5,
        step: 0.05,
      },
      { key: "STEP_BOB", label: "Step bob (m)", min: 0, max: 0.4, step: 0.005 },
      { key: "STEP_RATE", label: "Strides per m", min: 0, max: 4, step: 0.05 },
      {
        key: "BALANCE_ROLL",
        label: "Lean at the edge (rad)",
        min: 0,
        max: 1.2,
        step: 0.01,
      },
      {
        key: "BALANCE_LEAN_CURVE",
        label: "Lean grows late",
        min: 0.5,
        max: 3,
        step: 0.05,
      },
      {
        key: "BALANCE_SHIFT",
        label: "Lean out (m)",
        min: 0,
        max: 4,
        step: 0.05,
      },
      {
        key: "BALANCE_SINK",
        label: "Lean sink (m)",
        min: 0,
        max: 2,
        step: 0.05,
      },
      {
        key: "BALANCE_DRIFT",
        label: "Drift across (m/s)",
        min: 0,
        max: 8,
        step: 0.1,
      },
      {
        key: "BALANCE_DRIFT_BACK",
        label: "Drift back to spine",
        min: 0,
        max: 4,
        step: 0.05,
      },
      {
        key: "BALANCE_DRIFT_MAX",
        label: "Drift at most (of radius)",
        min: 0,
        max: 0.9,
        step: 0.01,
      },
      {
        key: "BALANCE_TREMBLE",
        label: "Tremble from",
        min: 0,
        max: 1,
        step: 0.01,
      },
      {
        key: "BALANCE_TREMBLE_SIZE",
        label: "Tremble size (rad)",
        min: 0,
        max: 0.08,
        step: 0.001,
      },
    ],
  },
];
