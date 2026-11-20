import type { Settings } from "./types";

/**
 * Looks for the sea of clouds to click through in the dev tools ("Sea looks"). Each is only the settings that differ from
 * the game's own (src/constants/sky.ts): choosing one first puts every sea setting back, then applies these, so looks
 * never pile up. Dev only.
 *
 * Look 2 is the game's own sea (the defaults in src/constants/sky.ts), so it has no settings of its own. Look 1 is the older
 * smooth sea, drawn live (SEA_STYLE 0). Looks 3 to 5 are other settings of the baked sea (src/sky/seaPuff.ts).
 */
export interface SeaLook {
  name: string;
  /** One line on what it is and what is wrong with it, shown in the console when it is chosen. */
  note: string;
  settings: Settings;
}

/** The look that is the game's own sea (it has no settings of its own): what the panel shows before anything is clicked. */
export const GAME_LOOK = "2 · Small puffs, no hills";

export const SEA_LOOKS: SeaLook[] = [
  {
    name: "1 · Smooth lilac blanket",
    note: "A pale lilac blanket: shadows under 1 km, creases as pale as the tops, one size of ripple everywhere.",
    settings: {
      SEA_STYLE: 0,
      SEA_THICKNESS: 150,
      SEA_SOFTNESS: 10,
      SEA_DETAIL: 0.8,
      SEA_MIST: 0.2,
      SEA_TINT: [0.76, 0.9, 1.32],
      SEA_NORMAL_SOFT: 1,
      SEA_AO: 0.45,
      SEA_FLOOR: 0.2,
    },
  },
  {
    name: "2 · Small puffs, no hills",
    note: "A whole deck of small cumulus puffs with dark creases and long low-sun shadows. The most like the photos.",
    settings: {},
  },
  {
    name: "3 · Puffs on a layered deck",
    note: "Bigger puffs than 2, hills mostly pressed down: clearer separate puffs with gaps and darker creases.",
    settings: {
      SEA_THICKNESS: 260,
      SEA_SOFTNESS: 4,
      SEA_NORMAL_SOFT: 1.1,
      SEA_AO: 0.15,
      SEA_GAP: 0.4,
      SEA_CAULI: 0.9,
      SEA_FLOOR: 0.6,
      SEA_SCALE: 2,
      SEA_FLATTEN: 0.8,
    },
  },
  {
    name: "4 · Flat calm deck",
    note: "Low relief and bright creases: a calm stratocumulus deck. The smoothest of the looks.",
    settings: {
      SEA_THICKNESS: 150,
      SEA_SOFTNESS: 5,
      SEA_DETAIL: 0.5,
      SEA_NORMAL_SOFT: 1.2,
      SEA_AO: 0.3,
      SEA_GAP: 0.35,
      SEA_CAULI: 1,
      SEA_FLOOR: 0.5,
    },
  },
  {
    name: "5 · Look 2, strongest bumps",
    note: "Look 2 with the sky's light following each small bump (SEA_SKY_CONTRAST 0.7) and the lighting blurred less with distance (SEA_NORMAL_REACH 1): the flat white areas on the side the sunset does not reach show their puffs. Best seen at the end of the run, looking left and down.",
    settings: { SEA_SKY_CONTRAST: 0.7, SEA_NORMAL_REACH: 1 },
  },
];
