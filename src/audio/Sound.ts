import { MASTER_VOLUME, SFX_MANIFEST } from "../constants";

/** How a sound is played: its loudness (0 to 1 and more) and its speed (1 is as recorded; faster is higher). */
export interface PlayOptions {
  volume: number;
  rate: number;
}

/**
 * The game's sound effects, played with the Web Audio API. Each sound has a few takes (public/sfx/manifest.json);
 * a play picks one at random, never the one played just before, so repeats do not stand out.
 *
 * Browsers only let sound start after the player has done something on the page, so the audio is woken on the
 * first key press, click or touch; until then plays are quietly dropped.
 */
export class Sound {
  private context = new AudioContext();
  private master = this.context.createGain();
  private takes = new Map<string, AudioBuffer[]>();
  private last = new Map<string, number>();

  constructor() {
    this.master.gain.value = MASTER_VOLUME;
    this.master.connect(this.context.destination);
    for (const event of ["keydown", "pointerdown", "touchstart"])
      window.addEventListener(event, this.wake, { passive: true });
    // A sound that fails to load is left out: the game plays on without it.
    this.load().catch((error) =>
      console.warn("Sound effects did not load", error),
    );
  }

  private wake = () => {
    if (this.context.state === "suspended") this.context.resume();
    if (this.context.state === "running") {
      for (const event of ["keydown", "pointerdown", "touchstart"])
        window.removeEventListener(event, this.wake);
    }
  };

  private async load() {
    const manifest: Record<string, string[]> = await (
      await fetch(SFX_MANIFEST)
    ).json();
    await Promise.all(
      Object.entries(manifest).map(async ([sound, files]) => {
        const buffers = await Promise.all(
          files.map(async (file) =>
            this.context.decodeAudioData(
              await (await fetch(`sfx/${sound}/${file}`)).arrayBuffer(),
            ),
          ),
        );
        this.takes.set(sound, buffers);
      }),
    );
  }

  /** Silence everything, or let it be heard again. */
  setMuted(muted: boolean) {
    this.master.gain.value = muted ? 0 : MASTER_VOLUME;
  }

  /** Play one take of `sound`. Dropped if the sound has not loaded or the audio is not awake yet. */
  play(sound: string, options: PlayOptions) {
    const takes = this.takes.get(sound);
    if (!takes || takes.length === 0 || this.context.state !== "running")
      return;
    let pick = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && pick === this.last.get(sound))
      pick = (pick + 1) % takes.length;
    this.last.set(sound, pick);
    const source = this.context.createBufferSource();
    source.buffer = takes[pick];
    source.playbackRate.value = options.rate;
    const gain = this.context.createGain();
    gain.gain.value = options.volume;
    source.connect(gain).connect(this.master);
    source.start();
  }

  dispose() {
    for (const event of ["keydown", "pointerdown", "touchstart"])
      window.removeEventListener(event, this.wake);
    this.context.close();
  }
}
