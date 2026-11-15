import {
  type Bone,
  Group,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  HANDS_AHEAD,
  HANDS_APART,
  HANDS_BRACE,
  HANDS_CURL,
  HANDS_DOWN,
  HANDS_FILE,
  HANDS_SWING,
  HANDS_TILT,
  HANDS_WRIST,
} from "../constants";

/** What the hands show, each frame (the runner's state). */
export interface HandsState {
  /** The stride's phase, in radians: the arms pump with it. */
  stride: number;
  /** Running speed over an easy run's: the pump grows with it. */
  pace: number;
  /** The balance, -1 (falling left) to 1 (falling right). */
  balance: number;
  /** Seconds into a fall, or -1 when on the serpent's back. */
  falling: number;
}

const FINGERS = ["index", "middle", "ring", "little"] as const;
const SIDES = ["R", "L"] as const;
/** A bone turned about this axis (its own -x, as exported) by a positive angle bends down, toward the palm. */
const DOWN = new Vector3(-1, 0, 0);
const Z = new Vector3(0, 0, 1);

/** Scratch values, so nothing is allocated per frame. */
const turn = new Quaternion();
const spin = new Quaternion();

/** One posed bone: the bone, and its pose as built (the code's turns are applied on top). */
interface Posed {
  bone: Bone;
  rest: Quaternion;
}

/**
 * The player's hands: two armoured gauntlets from Blender (tools/blender/hands.py), held in front of the eyes,
 * riding with the camera, and posed from code each frame: loose and ready while running, the arms pumping with
 * the stride, going out against a lean, flailing open in a fall.
 *
 * Add `object` to the camera. Its tunable numbers are in `settings`, read every frame.
 */
export class Hands {
  readonly settings = {
    HANDS_DOWN,
    HANDS_AHEAD,
    HANDS_APART,
    HANDS_TILT,
    HANDS_WRIST,
    HANDS_CURL,
    HANDS_SWING,
    HANDS_BRACE,
  };
  readonly object = new Group();
  readonly ready: Promise<void>;
  private bones = new Map<string, Posed>();
  private materials: Material[] = [];

  constructor() {
    this.ready = this.load();
  }

  private async load() {
    const gltf = await new GLTFLoader().loadAsync(HANDS_FILE);
    gltf.scene.traverse((o) => {
      if ((o as Bone).isBone) {
        this.bones.set(o.name, { bone: o as Bone, rest: o.quaternion.clone() });
      }
      if ((o as Mesh).isMesh) {
        const mesh = o as Mesh;
        // Close to the eyes and always in view: never culled, and drawn over the world's far parts.
        mesh.frustumCulled = false;
        this.materials.push(mesh.material as MeshStandardMaterial);
      }
    });
    this.object.add(gltf.scene);
  }

  /** Turn a bone from its built pose by `angle` radians about its own `axis`. */
  private pose(name: string, axis: Vector3, angle: number, extra?: Quaternion) {
    const posed = this.bones.get(name);
    if (!posed) return;
    turn.setFromAxisAngle(axis, angle);
    posed.bone.quaternion.copy(posed.rest).multiply(turn);
    if (extra) posed.bone.quaternion.multiply(extra);
  }

  /** Each frame: hold and pose the hands for the runner's state, `seconds` being the clock. */
  update(state: HandsState, seconds: number) {
    const s = this.settings;
    // Held in front of the eyes, the forearms tilted up so the elbows fall away below the view.
    this.object.position.set(0, -s.HANDS_DOWN, -s.HANDS_AHEAD);
    this.object.rotation.set(s.HANDS_TILT, 0, 0);

    const falling = state.falling >= 0;
    const flail = falling ? Math.min(1, state.falling / 0.35) : 0;
    for (const side of SIDES) {
      const sign = side === "R" ? 1 : -1;
      // The arm on the side the player leans toward drops; the other lifts and goes out: bracing.
      const brace = state.balance * sign * s.HANDS_BRACE;
      // The arms pump with the stride, opposite each other, more the faster the run.
      const pump =
        Math.sin(state.stride + (side === "R" ? 0 : Math.PI)) *
        s.HANDS_SWING *
        Math.min(1.6, state.pace);
      // In a fall, the arms fly up and out, waving.
      const wave = flail * (0.9 + 0.25 * Math.sin(seconds * 9 + sign));
      spin.setFromAxisAngle(Z, sign * (-0.25 * brace - 0.6 * flail));
      this.pose(`forearm_${side}`, DOWN, pump + 0.2 * brace - wave, spin);
      this.pose(
        `hand_${side}`,
        DOWN,
        s.HANDS_WRIST - 0.15 * Math.abs(brace) - 0.5 * flail,
      );

      // Fingers: loose and ready; spread open in a fall.
      const curl =
        s.HANDS_CURL * (1 - 0.85 * flail) +
        0.06 * Math.sin(seconds * 1.3 + sign);
      for (const finger of FINGERS) {
        for (let joint = 1; joint <= 3; joint++) {
          this.pose(
            `${finger}_${side}_${joint}`,
            DOWN,
            curl * (joint === 1 ? 0.8 : 1),
          );
        }
      }
      for (let joint = 1; joint <= 3; joint++) {
        this.pose(`thumb_${side}_${joint}`, DOWN, curl * 0.45);
      }
    }
    // Each arm this far from the middle (the arms' root bones; the rest follow).
    const rightArm = this.bones.get("forearm_R");
    const leftArm = this.bones.get("forearm_L");
    if (rightArm && leftArm) {
      rightArm.bone.position.x = s.HANDS_APART;
      leftArm.bone.position.x = -s.HANDS_APART;
    }
  }

  /** For the sun's shafts: the hands are left out of the mask (they are too close to cast beams). */
  setMask(on: boolean) {
    this.object.visible = !on;
  }

  dispose() {
    for (const m of this.materials) m.dispose();
  }
}
