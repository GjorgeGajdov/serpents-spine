import {
  type Bone,
  Group,
  type Material,
  Matrix4,
  type Mesh,
  Object3D,
  Quaternion,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  HANDS_BACK_Y,
  HANDS_BACK_Z,
  HANDS_BRACE,
  HANDS_BRACE_FROM,
  HANDS_CROSS,
  HANDS_FILE,
  HANDS_FIST,
  HANDS_FRONT_Y,
  HANDS_FRONT_Z,
  HANDS_JUMP_BACK,
  HANDS_JUMP_OUT,
  HANDS_JUMP_RATE,
  HANDS_JUMP_UP,
  HANDS_JUMP_WAVE,
  HANDS_ROLL,
  HANDS_RUN_PACE,
  HANDS_SLIDE_OUT,
  HANDS_SLIDE_TILT,
  HANDS_SLIDE_Y,
  HANDS_SLIDE_Z,
  HANDS_SWING,
  HANDS_THUMB_ACROSS,
  HANDS_THUMB_FOLD,
  HANDS_TILT_BACK,
  HANDS_TILT_FRONT,
  HANDS_WALK_PACE,
  HANDS_WALK_TILT,
  HANDS_WALK_Y,
  HANDS_WALK_Z,
  HANDS_X,
  HANDS_Y,
  HANDS_Z,
} from "../constants";

/** What the hands show, each frame (the runner's state). */
export interface HandsState {
  /** Running speed over an easy run's: the swing grows with it. */
  pace: number;
  /** The balance, -1 (falling left) to 1 (falling right). */
  balance: number;
  /** Seconds into a fall, or -1 when on the serpent's back. */
  falling: number;
  /** Seconds into a crash into a ring, or -1: the arms are thrown wide, fingers spread and still. */
  crash: number;
  /** Whether the hands are put away (after the blackout of a crash, until the run starts again). */
  hidden: boolean;
  /** The runner's stride, in radians: a foot lands at each multiple of pi. The arms swing in time with it. */
  stride: number;
  /** How low the runner is in a slide, 0 (running) to 1 (flat out): the arms tuck down and back as it deepens. */
  slide: number;
  /** How far through a jump the runner is, 0 (take-off) to 1 (landing), or -1 when not jumping: the arms lift and float. */
  jump: number;
}

const FINGERS = ["index", "middle", "ring", "little"] as const;
/** How far each finger closes in a fist, relative to the others: the little finger curls most. */
const FINGER_CLOSE = { index: 0.85, middle: 1.0, ring: 1.05, little: 1.12 };
/** How much of a finger's curl each of its joints takes. */
const JOINT_SHARE = [0.75, 1.15, 0.7];
const SIDES = [
  { name: "R", sign: 1 },
  { name: "L", sign: -1 },
] as const;

/** The names of the bones to pose, made once (a name built from a template each frame is garbage each frame). */
const BONE_KEYS = Object.fromEntries(
  SIDES.map(({ name }) => [
    name,
    {
      hand: `hand_${name}`,
      thumb: [1, 2, 3].map((j) => `thumb_${name}_${j}`),
      fingers: FINGERS.map((f) => [1, 2, 3].map((j) => `${f}_${name}_${j}`)),
    },
  ]),
);
/** The forearm's length, as built. */
const FOREARM = 0.3;
const Z_AXIS = new Vector3(0, 0, 1);

/** One posed bone: the bone, its pose as built, and the axes it bends about, in its own space. */
interface Posed {
  bone: Bone;
  rest: Quaternion;
  /** Curling toward the palm. */
  curl: Vector3;
  /** Spreading away from the middle finger (zero for the middle finger and the thumb). */
  spread: Vector3;
}

/** Scratch values, so nothing is allocated per frame. */
const turn = new Quaternion();
const turn2 = new Quaternion();
const rollTurn = new Quaternion();
const forward = new Vector3();
const wrist = new Vector3();
const elbow = new Vector3();
const runWrist = new Vector3();
const runElbow = new Vector3();
const runDir = new Vector3();
const axisX = new Vector3();
const axisY = new Vector3();
const axisZ = new Vector3();
const UP = new Vector3(0, 1, 0);
const matrix = new Matrix4();

/**
 * A value on the curve through `back` (at u = -1), `mid` (u = 0) and `front` (u = 1): a parabola, so it eases
 * through the middle and turns at the ends.
 */
function through(back: number, mid: number, front: number, u: number): number {
  return mid + (u * (front - back)) / 2 + u * u * ((front + back) / 2 - mid);
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * The player's arms, from Blender (tools/blender/arms.py): a MakeHuman man's forearms and hands, in a compression top
 * and fingerless running gloves. They ride
 * with the camera and are posed from code each frame:
 * - running: a calm jogger's arm swing, the arms alternating forward and back, hands in a relaxed fist
 *   held palms-in, coming up into view from the bottom corners;
 * - near a fall: the arms go out to the sides, palms down, fingers opening, to balance;
 * - falling: the arms fly up and out, hands open, flailing.
 * - crash (into a ring): the arms thrown wide at once, the fingers spread and still.
 *
 * Each arm hangs from a pivot at its elbow, placed in the camera's space; the fingers bend about axes worked out
 * from the model itself, so the pose does not depend on how the bones were rolled.
 *
 * Add `object` to the camera. Its tunable numbers are in `settings`, read every frame.
 */
export class Hands {
  readonly settings = {
    HANDS_X,
    HANDS_Y,
    HANDS_Z,
    HANDS_SWING,
    HANDS_FRONT_Y,
    HANDS_FRONT_Z,
    HANDS_BACK_Y,
    HANDS_BACK_Z,
    HANDS_CROSS,
    HANDS_TILT_FRONT,
    HANDS_TILT_BACK,
    HANDS_ROLL,
    HANDS_FIST,
    HANDS_THUMB_ACROSS,
    HANDS_THUMB_FOLD,
    HANDS_BRACE_FROM,
    HANDS_BRACE,
    HANDS_RUN_PACE,
    HANDS_WALK_PACE,
    HANDS_WALK_Y,
    HANDS_WALK_Z,
    HANDS_WALK_TILT,
    HANDS_JUMP_OUT,
    HANDS_JUMP_UP,
    HANDS_JUMP_WAVE,
    HANDS_JUMP_RATE,
    HANDS_SLIDE_OUT,
    HANDS_SLIDE_Y,
    HANDS_SLIDE_Z,
    HANDS_SLIDE_TILT,
  };
  readonly object = new Group();
  readonly ready: Promise<void>;
  private bones = new Map<string, Posed>();
  private pivots: Object3D[] = [];
  private materials: Material[] = [];
  /** Eased values, so the pose never jumps. */
  private brace = 0;
  private flail = 0;
  private splay = 0;
  private lift = 0;
  /** Whether the sun's shafts are being drawn (hands left out), and whether the runner has put the hands away. */
  private masked = false;
  private hidden = false;
  private last = -1;

  constructor() {
    this.ready = this.load();
  }

  private async load() {
    const gltf = await new GLTFLoader().loadAsync(HANDS_FILE);
    this.object.add(gltf.scene);
    this.object.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) {
        // Close to the eyes and always in view.
        mesh.frustumCulled = false;
        this.materials.push(mesh.material as Material);
      }
    });

    // The axes each joint bends about, found from the model as built: the palm faces -y, the fingers point -z.
    const palm = new Vector3(0, -1, 0);
    const world = new Quaternion();
    const head = new Vector3();
    const tail = new Vector3();
    for (const side of SIDES) {
      const middle = gltf.scene.getObjectByName(
        `middle_${side.name}_1`,
      ) as Bone;
      const middleX = middle.getWorldPosition(new Vector3()).x;
      const names = [`hand_${side.name}`];
      for (const f of FINGERS)
        for (let j = 1; j <= 3; j++) names.push(`${f}_${side.name}_${j}`);
      for (let j = 1; j <= 3; j++) names.push(`thumb_${side.name}_${j}`);
      for (const name of names) {
        const bone = gltf.scene.getObjectByName(name) as Bone;
        bone.getWorldPosition(head);
        const child = bone.children.find((c) => (c as Bone).isBone);
        if (child) child.getWorldPosition(tail);
        else bone.localToWorld(tail.set(0, 0.02, 0));
        const along = tail.clone().sub(head).normalize();
        // Curl: about the axis across the finger, the way that brings its tip toward the palm.
        const toward = palm.clone();
        // The thumb folds in across the palm, toward the fingers.
        if (name.startsWith("thumb"))
          toward.add(new Vector3(side.sign, 0, 0)).normalize();
        const curl = new Vector3().crossVectors(along, toward).normalize();
        if (
          along.clone().applyAxisAngle(curl, 0.1).dot(toward) <
          along.dot(toward)
        )
          curl.negate();
        // Spread: about the palm's normal, away from the middle finger.
        const out =
          name.startsWith("thumb") || name.startsWith("hand")
            ? 0
            : Math.sign(head.x - middleX);
        const spread = palm.clone();
        if (
          out !== 0 &&
          along.clone().applyAxisAngle(spread, 0.1).x * out < along.x * out
        )
          spread.negate();
        bone.getWorldQuaternion(world);
        const inverse = world.invert();
        this.bones.set(name, {
          bone,
          rest: bone.quaternion.clone(),
          curl: curl.applyQuaternion(inverse).normalize(),
          spread:
            out === 0
              ? new Vector3()
              : spread.applyQuaternion(inverse).normalize(),
        });
      }
    }

    // Each arm hangs from a pivot at its elbow, in the hands' (the camera's) space.
    for (const side of SIDES) {
      const forearm = gltf.scene.getObjectByName(
        `forearm_${side.name}`,
      ) as Bone;
      const pivot = new Object3D();
      forearm.getWorldPosition(pivot.position);
      this.object.worldToLocal(pivot.position);
      this.object.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(forearm);
      this.pivots.push(pivot);
    }
  }

  /** Bend a bone from its built pose: `curl` toward the palm, `spread` away from the middle finger (radians). */
  private bend(name: string, curl: number, spread = 0) {
    const p = this.bones.get(name);
    if (!p) return;
    turn.setFromAxisAngle(p.curl, curl);
    turn2.setFromAxisAngle(p.spread, spread);
    p.bone.quaternion.copy(p.rest).multiply(turn2).multiply(turn);
  }

  /** Stand an arm's pivot at `at`, its forearm pointing along `dir`, turned `roll` radians about it. */
  private place(pivot: Object3D, at: Vector3, dir: Vector3, roll: number) {
    // As built, a forearm points along -z with the back of the hand up (+y).
    axisZ.copy(dir).negate();
    axisX.crossVectors(UP, axisZ).normalize();
    axisY.crossVectors(axisZ, axisX);
    pivot.quaternion.setFromRotationMatrix(
      matrix.makeBasis(axisX, axisY, axisZ),
    );
    rollTurn.setFromAxisAngle(Z_AXIS, roll);
    pivot.quaternion.multiply(rollTurn);
    pivot.position.copy(at);
  }

  /** Each frame: hold and pose the hands for the runner's state; `seconds` is the clock. */
  update(state: HandsState, seconds: number) {
    if (this.pivots.length === 0) return;
    const s = this.settings;
    const dt =
      this.last < 0 ? 0 : Math.min(0.1, Math.max(0, seconds - this.last));
    this.last = seconds;
    const falling = state.falling >= 0;
    const crashed = state.crash >= 0;
    this.hidden = state.hidden;
    this.object.visible = !this.masked && !this.hidden;
    const danger = smooth(s.HANDS_BRACE_FROM, 1, Math.abs(state.balance));
    this.brace +=
      ((falling || crashed ? 0 : danger) - this.brace) *
      (1 - Math.exp(-dt * 8));
    this.flail += ((falling ? 1 : 0) - this.flail) * (1 - Math.exp(-dt * 5));
    // The blow throws the arms wide at once.
    this.splay += ((crashed ? 1 : 0) - this.splay) * (1 - Math.exp(-dt * 16));
    // A jump lifts the arms quickly at take-off, holds them through the arc, and lowers them for the landing.
    const jt = state.jump;
    const liftTarget =
      jt < 0 ? 0 : smooth(0, 0.18, jt) * (1 - smooth(0.78, 1, jt));
    this.lift += (liftTarget - this.lift) * (1 - Math.exp(-dt * 12));
    const pace = Math.min(1.6, Math.max(0, state.pace));
    // The swing keeps the stride's rhythm: a full swing every two footfalls, each arm at the end of its swing as a
    // foot lands (where sin is 1 or -1). A little wider when running fast.
    const phase = state.stride + Math.PI / 2;
    const reach = Math.min(1.2, 0.5 + 0.5 * pace);

    for (let i = 0; i < SIDES.length; i++) {
      const { name, sign } = SIDES[i];
      const keys = BONE_KEYS[name];
      // The swing: the right arm forward as the left goes back. Forward is up into view.
      const swing = Math.sin(phase + (sign > 0 ? 0 : Math.PI));
      const calm = Math.max(
        0,
        1 - 0.7 * this.brace - this.flail - this.splay - this.lift,
      );

      // Running: the wrist travels its curve, from down and back (u = -1) through the middle to up toward the chest
      // (u = 1), the forearm tipping from a little down to up, angled in.
      // A walk swings less, and standing the arms settle at the middle of the swing.
      const u =
        swing *
        s.HANDS_SWING *
        Math.min(1.15, reach / 0.75) *
        Math.min(1, state.pace * 2.5);
      runWrist.set(
        sign * (s.HANDS_X - s.HANDS_CROSS * Math.max(0, u)),
        through(s.HANDS_BACK_Y, s.HANDS_Y, s.HANDS_FRONT_Y, u),
        -through(s.HANDS_BACK_Z, s.HANDS_Z, s.HANDS_FRONT_Z, u),
      );
      // A little jolt as each foot lands.
      runWrist.y -=
        0.006 * Math.abs(Math.cos(state.stride)) * Math.min(1, pace);
      const tilt = through(
        s.HANDS_TILT_BACK,
        (s.HANDS_TILT_FRONT + s.HANDS_TILT_BACK) / 2,
        s.HANDS_TILT_FRONT,
        u,
      );
      // Slowing to a walk, the arms come down out of the running pose to hang below the view.
      const walk = smooth(s.HANDS_RUN_PACE, s.HANDS_WALK_PACE, state.pace);
      runWrist.x += (sign * (s.HANDS_X + 0.03) - runWrist.x) * walk;
      runWrist.y += (s.HANDS_WALK_Y - runWrist.y) * walk;
      runWrist.z += (-s.HANDS_WALK_Z - runWrist.z) * walk;
      let reachDown = tilt + (s.HANDS_WALK_TILT - tilt) * walk;
      // Sliding: the arms tuck down and back toward the body, following how low the runner is.
      const tuck = state.slide;
      runWrist.x +=
        (sign * (s.HANDS_X + s.HANDS_SLIDE_OUT) - runWrist.x) * tuck;
      runWrist.y += (s.HANDS_SLIDE_Y - runWrist.y) * tuck;
      runWrist.z += (-s.HANDS_SLIDE_Z - runWrist.z) * tuck;
      reachDown += (s.HANDS_SLIDE_TILT - reachDown) * tuck;
      runDir
        .set(
          -sign * 0.3 * (1 - walk) * (1 - tuck),
          Math.sin(reachDown),
          -Math.cos(reachDown),
        )
        .normalize();
      runElbow.copy(runWrist).addScaledVector(runDir, -FOREARM);

      const fwd = 0;
      const rise = 0;
      // Bracing: out to the sides and up, more on the side away from the lean (the arm that counters it).
      const counter = 1 + 0.6 * Math.sign(state.balance) * -sign;
      const out = this.brace * s.HANDS_BRACE * counter;
      // Flailing: up and out into view, waving.
      const wave = Math.sin(seconds * 8 + sign * 1.3);
      // Jumping: up and out, floating, each arm drifting a little by its own slow rhythm.
      const drift = Math.sin(seconds * s.HANDS_JUMP_RATE + sign * 1.1);
      const bob = Math.sin(seconds * s.HANDS_JUMP_RATE * 0.8 + sign * 2.3 + 1);
      const apex = Math.sin(Math.PI * Math.max(0, jt));
      wrist.set(
        sign *
          (s.HANDS_X +
            out +
            this.flail * (0.1 + 0.03 * wave) +
            this.splay * 0.3 +
            this.lift * (s.HANDS_JUMP_OUT + s.HANDS_JUMP_WAVE * drift) -
            0.02 * Math.max(0, swing) * reach * calm),
        s.HANDS_Y +
          rise +
          out * 0.5 +
          this.flail * (0.17 + 0.05 * wave) +
          this.splay * 0.1 +
          this.lift * (s.HANDS_JUMP_UP + s.HANDS_JUMP_WAVE * bob + 0.05 * apex),
        -s.HANDS_Z -
          fwd -
          this.flail * 0.04 -
          this.splay * 0.08 +
          this.lift * HANDS_JUMP_BACK,
      );
      // The forearm comes from the elbow below, outside and behind; steeper as the arm swings forward.
      forward
        .set(
          -sign *
            (0.32 - 0.25 * this.brace - 0.7 * this.splay - 0.5 * this.lift),
          0.5 +
            0.25 * Math.max(0, swing) * calm +
            0.3 * this.flail +
            0.3 * this.lift,
          -0.8 + 0.25 * this.lift,
        )
        .normalize();
      elbow.copy(wrist).addScaledVector(forward, -FOREARM);
      // The run's swing, eased into the balancing and falling poses as they take over.
      const own = 1 - calm;
      elbow.lerpVectors(runElbow, elbow, own);
      forward.lerpVectors(runDir, forward, own).normalize();
      // Palms in while running (thumbs up); palms down to balance; open toward the front in a fall.
      const roll =
        s.HANDS_ROLL *
          (1 - this.brace) *
          (1 - this.flail) *
          (1 - this.splay) *
          (1 - this.lift) +
        this.splay * 0.5 +
        this.lift * (0.25 + 0.2 * drift) +
        this.flail * 0.4 +
        0.1 * swing * reach * calm;
      this.place(this.pivots[i], elbow, forward, sign * roll);

      // The wrist flexes a little with the swing.
      this.bend(
        keys.hand,
        0.15 -
          0.12 * swing * reach * calm -
          0.25 * this.flail -
          0.2 * this.splay -
          0.15 * this.lift +
          0.18 * this.lift * bob,
      );
      // Fingers: a loose fist running, opening to balance, spread wide in a fall; each a little different.
      const fist =
        s.HANDS_FIST *
        (1 - 0.75 * this.brace) *
        (1 - this.flail) *
        (1 - this.splay) *
        (1 - this.lift);
      // Thrown wide by a blow, the fingers are spread and still; in a jump they open a little.
      const spread =
        0.05 +
        0.12 * this.brace +
        0.22 * this.flail +
        0.3 * this.splay +
        0.14 * this.lift;
      const still = 1 - this.splay;
      for (let fi = 0; fi < FINGERS.length; fi++) {
        const f = FINGERS[fi];
        const own = FINGER_CLOSE[f];
        const twitch = still * 0.04 * Math.sin(seconds * (1.7 + own) + own * 5);
        const open =
          this.flail * 0.25 * Math.sin(seconds * 11 + own * 3) +
          this.lift * 0.17 * Math.sin(seconds * 7 + own * 2.4);
        for (let j = 0; j < 3; j++) {
          this.bend(
            keys.fingers[fi][j],
            (fist * own + twitch) * JOINT_SHARE[j] + 0.12 + open,
            j === 0 ? spread : 0,
          );
        }
      }
      // The thumb lies across the front of the curled fingers, or opens out.
      const thumb =
        (fist / Math.max(0.01, s.HANDS_FIST)) *
        (1 - this.flail) *
        still *
        (1 - this.lift);
      this.bend(keys.thumb[0], s.HANDS_THUMB_ACROSS * thumb);
      this.bend(keys.thumb[1], s.HANDS_THUMB_FOLD * thumb);
      this.bend(keys.thumb[2], 0.7 * s.HANDS_THUMB_FOLD * thumb + 0.1);
    }
  }

  /** For the sun's shafts: the hands are left out of the mask (too close to cast beams). */
  setMask(on: boolean) {
    this.masked = on;
    this.object.visible = !on && !this.hidden;
  }

  dispose() {
    for (const mat of this.materials) mat.dispose();
  }
}
