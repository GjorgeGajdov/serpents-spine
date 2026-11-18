import { MASTER_VOLUME, SFX_MANIFEST } from "../constants";

/** How a sound is played: its loudness (0 to 1 and more) and its speed (1 is as recorded; faster is higher). */
export interface PlayOptions {
  volume: number;
  rate: number;
  /** Cut everything above this pitch (Hz), to take the hiss out of a recording. */
  lowpass?: number;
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
  /** The loops playing (started on their first setLoop once loaded and awake): their level and speed. */
  private loops = new Map<
    string,
    {
      gain: GainNode;
      source: AudioBufferSourceNode;
      volume: number;
      rate: number;
    }
  >();

  constructor() {
    this.master.gain.value = MASTER_VOLUME;
    this.master.connect(this.context.destination);
    for (const event of ["keydown", "pointerdown", "touchstart", "touchend"])
      window.addEventListener(event, this.wake, { passive: true });
  }

  /**
   * Fetch and decode the sound effects. Called once the models are in (not at the start): the sounds and the models
   * would share a slow connection, and the run can begin without them.
   */
  start() {
    // A sound that fails to load is left out: the game plays on without it.
    this.load().catch((error) =>
      console.warn("Sound effects did not load", error),
    );
  }

  private wake = () => {
    if (this.context.state === "suspended") this.context.resume();
    if (this.context.state === "running") {
      for (const event of ["keydown", "pointerdown", "touchstart", "touchend"])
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

  /** The audio goes quiet while the page is hidden (a phone in the background), and wakes with it. */
  private suspended = false;

  suspend() {
    if (this.context.state !== "running") return;
    this.suspended = true;
    void this.context.suspend();
  }

  resume() {
    if (!this.suspended) return;
    this.suspended = false;
    void this.context.resume();
  }

  /** Silence everything, or let it be heard again. */
  setMuted(muted: boolean) {
    this.master.gain.value = muted ? 0 : MASTER_VOLUME;
  }

  /**
   * Keep `sound` looping, easing toward `volume` and `rate` over `ease` seconds. Call it each frame; it starts the
   * loop the first time it can (loaded and awake), and only touches the audio when the level has really changed.
   */
  setLoop(sound: string, volume: number, rate: number, ease: number) {
    if (this.context.state !== "running") return;
    let loop = this.loops.get(sound);
    if (!loop) {
      const buffer = this.takes.get(sound)?.[0];
      if (!buffer) return;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = this.context.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(this.master);
      source.start();
      loop = { gain, source, volume: -1, rate: 1 };
      this.loops.set(sound, loop);
    }
    const now = this.context.currentTime;
    if (Math.abs(volume - loop.volume) > 0.005) {
      loop.volume = volume;
      loop.gain.gain.setTargetAtTime(volume, now, ease);
    }
    if (Math.abs(rate - loop.rate) > 0.005) {
      loop.rate = rate;
      loop.source.playbackRate.setTargetAtTime(rate, now, ease);
    }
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
    if (options.lowpass) {
      const filter = this.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = options.lowpass;
      source.connect(filter).connect(gain).connect(this.master);
    } else {
      source.connect(gain).connect(this.master);
    }
    source.start();
  }

  /**
   * A clean low thump, made here (no recording, so no noise): a sine dropping from `from` to `to` Hz over `drop`
   * seconds, struck at once and dying away over `length` seconds.
   */
  thump(volume: number, from = 95, to = 34, drop = 0.28, length = 0.6) {
    if (this.context.state !== "running") return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + drop);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + length + 0.05);
  }

  dispose() {
    for (const event of ["keydown", "pointerdown", "touchstart", "touchend"])
      window.removeEventListener(event, this.wake);
    this.context.close();
  }
}
