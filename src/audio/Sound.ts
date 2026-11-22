import { MASTER_VOLUME, SFX_MANIFEST } from "../constants";
import { retrying } from "../net";

/** How a sound is played: its loudness (0 to 1 and more) and its speed (1 is as recorded; faster is higher). */
export interface PlayOptions {
  volume: number;
  rate: number;
  /** Cut everything above this pitch (Hz), to take the hiss out of a recording. */
  lowpass?: number;
  /** Pass it through a limiter, so a sound turned up past full volume is loud without breaking up. */
  limit?: boolean;
}

/** What may wake the audio: the events that count as the player's own doing. */
const WAKE_EVENTS = [
  "keydown",
  "pointerdown",
  "pointerup",
  "touchend",
] as const;

/**
 * The game's sound effects, played with the Web Audio API. Each sound has a few takes (public/sfx/manifest.json);
 * a play picks one at random, never the one played just before, so repeats do not stand out.
 *
 * Browsers only let sound start after the player has done something on the page, so the audio is woken on a key press,
 * a click or a finger lifting (a finger touching down does not count on an iPhone); until then plays are quietly
 * dropped. If the phone later takes the sound away (the page was in the background, a dialog came up), the next such
 * touch wakes it again.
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

  /** Whether the wake-up listeners are on the window now. */
  private armed = false;

  constructor() {
    this.master.gain.value = MASTER_VOLUME;
    this.master.connect(this.context.destination);
    // This is the game's sound, not a ringtone's: on an iPhone it is then heard with the silent switch on, too.
    const session = (
      navigator as Navigator & { audioSession?: { type: string } }
    ).audioSession;
    if (session) session.type = "playback";
    this.armWake();
    this.context.addEventListener("statechange", () => {
      if (this.context.state !== "running" && !this.suspended) this.armWake();
    });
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

  private armWake() {
    if (this.armed) return;
    this.armed = true;
    for (const event of WAKE_EVENTS)
      window.addEventListener(event, this.wake, { passive: true });
  }

  private disarmWake() {
    this.armed = false;
    for (const event of WAKE_EVENTS)
      window.removeEventListener(event, this.wake);
  }

  /** Wake the audio (also from the state Safari calls "interrupted"); the listeners go once it is running. */
  private wake = () => {
    if (this.context.state === "running") {
      this.disarmWake();
      return;
    }
    this.context.resume().then(
      () => {
        if (this.context.state === "running") this.disarmWake();
      },
      () => {},
    );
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
              await retrying(async () => {
                const response = await fetch(`sfx/${sound}/${file}`);
                if (!response.ok) throw new Error(`${response.status}`);
                return response.arrayBuffer();
              }),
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
    // An iPhone may refuse this (it was not the player's touch): then the next touch wakes it.
    this.context.resume().then(
      () => {
        if (this.context.state !== "running") this.armWake();
      },
      () => this.armWake(),
    );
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
    const out = options.limit ? this.limiter() : this.master;
    if (options.lowpass) {
      const filter = this.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = options.lowpass;
      source.connect(filter).connect(gain).connect(out);
    } else {
      source.connect(gain).connect(out);
    }
    source.start();
  }

  /** A fast compressor in front of the master volume, made once, for the loudest sounds (see PlayOptions.limit). */
  private limit: DynamicsCompressorNode | null = null;

  private limiter(): AudioNode {
    if (!this.limit) {
      this.limit = this.context.createDynamicsCompressor();
      this.limit.threshold.value = -8;
      this.limit.knee.value = 6;
      this.limit.ratio.value = 14;
      this.limit.attack.value = 0.003;
      this.limit.release.value = 0.15;
      this.limit.connect(this.master);
    }
    return this.limit;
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

  /** A faint steady high tone, made here: it rises over `rise` seconds, holds, and is cut after `length` seconds. */
  ring(volume: number, pitch: number, rise: number, length: number) {
    if (this.context.state !== "running") return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    osc.type = "sine";
    osc.frequency.value = pitch;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + rise);
    gain.gain.setValueAtTime(volume, now + Math.max(rise, length - 0.05));
    gain.gain.linearRampToValueAtTime(0, now + length);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + length + 0.05);
  }

  /** A second of noise, made once, for the sounds made here out of air and fabric. */
  private noise: AudioBuffer | null = null;

  private noiseSource(): AudioBufferSourceNode {
    if (!this.noise) {
      const rate = this.context.sampleRate;
      this.noise = this.context.createBuffer(1, rate, rate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    return source;
  }

  /**
   * A small hard click, made here: a burst of high noise and a short ringing tone, like a plastic hinge or a frame meeting
   * the face. `pitch` is the tone's frequency in Hz.
   */
  tick(volume: number, pitch = 2300) {
    if (this.context.state !== "running") return;
    const now = this.context.currentTime;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    const hiss = this.noiseSource();
    const high = this.context.createBiquadFilter();
    high.type = "bandpass";
    high.frequency.value = pitch * 1.8;
    high.Q.value = 0.9;
    hiss.connect(high).connect(gain);
    const ring = this.context.createOscillator();
    ring.type = "triangle";
    ring.frequency.setValueAtTime(pitch, now);
    ring.frequency.exponentialRampToValueAtTime(pitch * 0.7, now + 0.05);
    const ringGain = this.context.createGain();
    ringGain.gain.value = 0.35;
    ring.connect(ringGain).connect(gain);
    gain.connect(this.master);
    hiss.start(now, Math.random() * 0.5);
    ring.start(now);
    hiss.stop(now + 0.09);
    ring.stop(now + 0.09);
  }

  /**
   * A soft swish of air and fabric, made here: noise through a band that sweeps from `from` to `to` Hz over `length`
   * seconds, swelling and dying away.
   */
  swish(volume: number, from = 700, to = 2600, length = 0.32) {
    if (this.context.state !== "running") return;
    const now = this.context.currentTime;
    const source = this.noiseSource();
    const band = this.context.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(from, now);
    band.frequency.exponentialRampToValueAtTime(to, now + length);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + length * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    source.connect(band).connect(gain).connect(this.master);
    source.start(now, Math.random() * 0.5);
    source.stop(now + length + 0.05);
  }

  /**
   * A deep rumble, made here, like the ground shaking: noise through a low filter whose level swells over `rise` seconds,
   * holds to `length`, and is cut by the fall's own sounds.
   */
  rumble(volume: number, rise: number, length: number) {
    if (this.context.state !== "running") return;
    const now = this.context.currentTime;
    const source = this.noiseSource();
    const low = this.context.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.setValueAtTime(70, now);
    low.frequency.linearRampToValueAtTime(150, now + length);
    low.Q.value = 1.2;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + rise);
    gain.gain.setValueAtTime(volume, now + length);
    gain.gain.linearRampToValueAtTime(0, now + length + 0.6);
    // A slow wobble in the level, as the ground heaves.
    const wobble = this.context.createOscillator();
    wobble.frequency.value = 5.5;
    const depth = this.context.createGain();
    depth.gain.value = volume * 0.25;
    wobble.connect(depth).connect(gain.gain);
    source.connect(low).connect(gain).connect(this.master);
    source.start(now, Math.random() * 0.5);
    wobble.start(now);
    source.stop(now + length + 0.7);
    wobble.stop(now + length + 0.7);
  }

  /** The music: a streamed file (not decoded whole: it is long), through the same master level as everything else. */
  private music: {
    el: HTMLAudioElement;
    gain: GainNode;
    /** The level it is fading toward. */
    target: number;
  } | null = null;
  private musicStop: ReturnType<typeof setTimeout> | null = null;

  /** Make the music ready (its file starts to download) without playing it. */
  prepareMusic(url: string) {
    if (this.music) return;
    const el = new Audio(url);
    el.preload = "auto";
    const gain = this.context.createGain();
    gain.gain.value = 0;
    this.context
      .createMediaElementSource(el)
      .connect(gain)
      .connect(this.master);
    this.music = { el, gain, target: 0 };
  }

  /** Play the music, fading in over `fade` seconds to `volume`; it carries on from where it was if it was held. */
  startMusic(url: string, volume: number, fade: number) {
    this.prepareMusic(url);
    const m = this.music;
    if (!m || this.context.state !== "running") return;
    if (this.musicStop) {
      clearTimeout(this.musicStop);
      this.musicStop = null;
    }
    if (m.el.paused) void m.el.play().catch(() => {});
    // Called every frame while wanted: the fade is set up once, when the level changes.
    if (m.target === volume) return;
    m.target = volume;
    const now = this.context.currentTime;
    m.gain.gain.cancelScheduledValues(now);
    m.gain.gain.setTargetAtTime(volume, now, fade / 3);
  }

  /** Hold the music where it is (the game is paused); `startMusic` carries on. */
  pauseMusic() {
    this.music?.el.pause();
  }

  /** Fade the music out over `fade` seconds and stop it; the next start is from its beginning. */
  stopMusic(fade: number) {
    const m = this.music;
    if (!m) return;
    m.target = 0;
    const now = this.context.currentTime;
    m.gain.gain.cancelScheduledValues(now);
    m.gain.gain.setTargetAtTime(0, now, fade / 3);
    if (this.musicStop) clearTimeout(this.musicStop);
    this.musicStop = setTimeout(() => {
      m.el.pause();
      m.el.currentTime = 0;
      this.musicStop = null;
    }, fade * 1000);
  }

  dispose() {
    if (this.musicStop) clearTimeout(this.musicStop);
    this.music?.el.pause();
    for (const event of ["keydown", "pointerdown", "touchstart", "touchend"])
      window.removeEventListener(event, this.wake);
    this.context.close();
  }
}
