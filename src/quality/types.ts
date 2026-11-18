import type { Profile, ProfileName } from "../constants";

/** What the game decided about how much to draw: the device's profile, and the level it starts at. */
export interface Quality {
  name: ProfileName;
  profile: Profile;
  /** The level the game starts at (the profile's, or lower if an earlier visit on this device had to step down). */
  startLevel: number;
  /** Where the level is kept between visits: one key for this device and screen. */
  storageKey: string;
  /** The highest level the governor may go up to: the profile's, or the forced level (dev). */
  ceiling: number;
  /** The device can draw into half-float pictures (the baked sky is made that way; without it, 8-bit ones are used). */
  halfFloat: boolean;
  /** A recent visit on this device already found its level (or the level was forced): no calibration is needed. */
  calibrated: boolean;
}
