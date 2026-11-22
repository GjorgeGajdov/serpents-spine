/**
 * The ending. The runner reaches the head and stands. After ENDING_STAND seconds the head's eyes flare for ENDING_GLOW
 * seconds (a quick ignition: they flare red the instant the roar starts) while the view slowly pushes in, and the ground shakes for ENDING_QUAKE seconds: the runner staggers, arms
 * flailing, the view swaying as the head is thrown about, stepping back and to one side to catch themselves, and the
 * shaking throws them over the edge. They fall backward, looking up at the dragon, and the screen goes black on a
 * "Thanks for playing" card with a way to run again.
 */
export const ENDING_STAND = 0.7;
export const ENDING_GLOW = 0.35;
export const ENDING_QUAKE = 4;
/** How much brighter the eyes glow at the flare's peak (added to their glow at the end of the run, which is 2.2). */
export const ENDING_EYES_FLARE = 2.6;
/** The eyes' glow left over once the quake begins to fade it, as a share of the flare (they dim, but not out). */
export const ENDING_EYES_AFTER = 0.5;
/**
 * The colour the eyes go as they flare: red (their own colour is amber). The glow is kept low, because a bright glow is
 * blown out toward white, and a pure red stays red.
 */
export const ENDING_EYES_RED = [1, 0, 0] as const;
/** How far the view pushes in over the flare, in degrees of field of view, while the eyes glow and the ground shakes. */
export const ENDING_ZOOM = 14;
/**
 * How hard the view shakes at the quake's peak: the tilt in radians, the sideways shift in metres, and how far the head is
 * thrown left and right (radians; the mouse look is off meanwhile).
 */
export const ENDING_SHAKE = 0.085;
export const ENDING_SHAKE_SHIFT = 0.11;
export const ENDING_SWAY = 0.28;
/**
 * The runner walks backward as they stagger, faster and faster: how far in all by the end of the quake (metres), and the
 * time of a step (seconds). They are still going backward when the shaking throws them, and fall on with that speed.
 */
export const ENDING_BACK = 8;
export const ENDING_STEP_TIME = 0.55;
/** How far the view looks up (radians) as the runner falls backward, and how much longer that fall takes than a usual one. */
export const ENDING_FALL_LOOK = 1.05;
export const ENDING_FALL_SLOW = 1.6;
/** The sounds made in the browser: the boom, rumble and beats of the quake (the roar is a recording, below). */
export const ENDING_BOOM_VOLUME = 1.1;
export const ENDING_RUMBLE_VOLUME = 0.7;
export const ENDING_BEAT_VOLUME = 0.6;
/**
 * The roar, the instant the eyes ignite and the quake begins: a deep, guttural dragon roar (generated with Stable Audio 3,
 * public/sfx/roar), with an even deeper, longer one under it for weight (public/sfx/roar-low). How loud each is, and their
 * speed (lower is deeper and bigger).
 */
export const ENDING_ROAR_VOLUME = 2;
export const ENDING_ROAR_PITCH = 1;
export const ENDING_ROAR_LOW_VOLUME = 1.5;
export const ENDING_ROAR_LOW_PITCH = 0.9;
/** Seconds between the quake's beats at its start and at its peak. */
export const ENDING_BEAT_SLOW = 0.9;
export const ENDING_BEAT_FAST = 0.4;
/**
 * The finer touches. The music is cut ENDING_HUSH seconds before the eyes ignite (over ENDING_HUSH_FADE seconds), so the
 * roar breaks a silence. Each beat of the quake, and the ignition, jolts the view (ENDING_KICK radians at its hardest), and the
 * ignition also snaps the view in ENDING_PUNCH degrees of field of view, which settles back into the slow push-in. A deeper
 * thud (ENDING_SUB_VOLUME) sits under each beat, and a faint high ringing (ENDING_RING_VOLUME at ENDING_RING_PITCH Hz) rises in
 * the quake and is cut as the screen goes black. The screen is held black ENDING_HOLD seconds before the card comes.
 */
export const ENDING_HUSH = 0.45;
export const ENDING_HUSH_FADE = 0.2;
export const ENDING_KICK = 0.05;
export const ENDING_PUNCH = 3.5;
export const ENDING_SUB_VOLUME = 0.7;
export const ENDING_RING_VOLUME = 0.012;
export const ENDING_RING_PITCH = 3600;
export const ENDING_HOLD = 1.2;
/**
 * The glow round the eyes in the ending: a soft red halo drawn over each eye, so the flare reads from far across the screen
 * (the eyes' own light is a small point). Its width is ENDING_HALO of the distance to the eye, and ENDING_HALO_STRENGTH how
 * bright it is at the flare's peak (0 to 1).
 */
export const ENDING_HALO = 0.32;
export const ENDING_HALO_STRENGTH = 1;
/**
 * The ending is a cinema: from the moment the runner loses the controls (the arrival at the head begins) the HUD's play pieces
 * (the dial, the read-outs, the hints and the buttons) fade out over CINEMA_FADE_OUT seconds, so nothing on the screen looks like it
 * can still be played, and fade back over CINEMA_FADE_IN seconds when a new run begins. The cards stay.
 */
export const CINEMA_FADE_OUT = 1.2;
export const CINEMA_FADE_IN = 0.6;
