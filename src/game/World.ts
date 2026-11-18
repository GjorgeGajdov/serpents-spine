import { Scene, type Texture, type Vector3 } from "three";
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
   * Each frame: the serpent round the player, `player` metres along it, its head `headAt` metres along, seen from
   * `eye`; the sky's light as it is now.
   */
  update(player: number, headAt: number, eye: Vector3) {
    this.serpent.update(player, headAt, eye);
    this.scene.environment = this.sky.environment;
    this.scene.environmentIntensity = this.sky.settings.SKY_LIGHT;
  }

  /** For the sun's shafts: everything in the world drawn plain black (it blocks the sun), or as itself; `light`: leave out the near things. */
  mask(on: boolean, light = false) {
    this.serpent.setMask(on, light);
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
