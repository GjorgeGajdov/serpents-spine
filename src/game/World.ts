import { Scene, type Texture } from "three";
import type { Sky } from "../sky/Sky";
import { Serpent } from "./Serpent";

/**
 * The world: the serpent under the sky, lit by the sun and by the sky round it.
 *
 * Everything drawn in it must be able to draw itself plain black for the sun's shafts (see `mask`).
 */
export class World {
  readonly scene = new Scene();
  readonly serpent: Serpent;
  /** Resolves once everything in the world is loaded. */
  readonly ready: Promise<void>;

  constructor(private sky: Sky) {
    this.scene.add(sky.object, sky.sunLight, sky.sunLight.target);
    this.serpent = new Serpent(sky.air);
    this.scene.add(this.serpent.object);
    this.ready = this.serpent.ready;
  }

  /**
   * Each frame: the serpent round the player, `player` metres along it, its head `headAt` metres along, moving
   * as strongly as the run's `progress` (0 to 1) calls for; the sky's light as it is now.
   */
  update(player: number, seconds: number, headAt: number, progress: number) {
    this.serpent.update(player, seconds, headAt, progress);
    this.scene.environment = this.sky.environment;
    this.scene.environmentIntensity = this.sky.settings.SKY_LIGHT;
  }

  /** For the sun's shafts: everything in the world drawn plain black (it blocks the sun), or as itself. */
  mask(on: boolean) {
    this.serpent.setMask(on);
  }

  /** Dev only: show a picture in place of the world, to compare the HUD against a design. */
  showPicture(picture: Texture) {
    this.scene.background = picture;
    this.serpent.object.visible = false;
  }

  dispose() {
    this.serpent.dispose();
  }
}
