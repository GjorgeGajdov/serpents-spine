// Imports the game's sounds into public/sfx/<sound>/, ready to play, and lists them in public/sfx/manifest.json.
// See scripts/README.md for where the source recordings come from.
//
//   SONNISS=<unpacked Sonniss folder> node scripts/import-sfx.mjs [folder of generated takes]
//   FFMPEG=<ffmpeg, if not on the path>
//
// Without the takes folder (only the maintainer has it) it makes just the Sonniss sounds; the other sounds already in
// public/sfx/ and the manifest are kept.
//
// - Short effects (the footsteps) are generated takes in <folder>/<sound>/*.wav: each take trimmed to the sound itself,
//   mono, levelled and faded out; takes that came out silent, or with more than one hit, are left out.
// - Hits come from the Sonniss recordings: each hit in a recording of several becomes a take of its own, cut to the hit,
//   mono, levelled and faded out (hitting a gap's far face; a jump's effort, the sharp exhales of the same panting the
//   breath loop is cut from, so it is one voice).
// - Cuts (the slide) take stretches of recordings (mixed, if there are several) as takes of their own.
// - Loops (the wind) are cut from a Sonniss recording: the steadiest stretch, its end crossfaded into its start so it
//   loops without a seam, levelled and encoded to MP3. That step needs ffmpeg.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** The sounds to import: how long each is kept from its start, in seconds, and how long its fade-out is. */
const SOUNDS = {
  footstep: { keep: 0.32, fade: 0.12 },
};
/** Peak level each take is brought to (about -4 dB). */
const PEAK = 0.63;
/** A take starts where it first reaches this share of its peak; a second hit is a later rise past it after a lull. */
const ONSET = 0.2;

// The generated takes are the maintainer's own: without their folder, only the Sonniss sounds are made.
const library = process.argv[2] ? path.resolve(process.argv[2]) : "";
const out = path.resolve("public/sfx");

function readWav(file) {
  const b = fs.readFileSync(file);
  let format = 0;
  let channels = 0;
  let rate = 0;
  let bits = 0;
  let data = null;
  for (let p = 12; p < b.length - 8; ) {
    const id = b.toString("ascii", p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === "fmt ") {
      format = b.readUInt16LE(p + 8);
      channels = b.readUInt16LE(p + 10);
      rate = b.readUInt32LE(p + 12);
      bits = b.readUInt16LE(p + 22);
      if (format === 0xfffe) format = b.readUInt16LE(p + 32);
    } else if (id === "data") {
      data = b.subarray(p + 8, p + 8 + size);
    }
    p += 8 + size + (size % 2);
  }
  const step = bits / 8;
  const frames = Math.floor(data.length / (step * channels));
  const mono = new Float32Array(frames);
  const each = Array.from({ length: channels }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const o = (i * channels + c) * step;
      let v;
      if (format === 3)
        v = bits === 64 ? data.readDoubleLE(o) : data.readFloatLE(o);
      else if (bits === 16) v = data.readInt16LE(o) / 32768;
      else if (bits === 24) v = data.readIntLE(o, 3) / 8388608;
      else v = data.readInt32LE(o) / 2147483648;
      each[c][i] = v;
      sum += v;
    }
    mono[i] = sum / channels;
  }
  return { rate, samples: mono, channels: each };
}

function writeWav(file, rate, samples, channels = 1) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) =>
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2),
  );
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2 * channels, 28);
  head.writeUInt16LE(2 * channels, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([head, data]));
}

/** The loudness over 5 ms windows. */
function envelope(samples, rate) {
  const w = Math.round(rate * 0.005);
  const env = [];
  for (let i = 0; i + w <= samples.length; i += w) {
    let m = 0;
    for (let j = i; j < i + w; j++) m = Math.max(m, Math.abs(samples[j]));
    env.push(m);
  }
  return { env, w };
}

// The sounds this run doesn't make (the ones added by hand, and the rest when a source is missing) stay listed.
const manifestFile = path.join(out, "manifest.json");
const manifest = fs.existsSync(manifestFile)
  ? JSON.parse(fs.readFileSync(manifestFile, "utf8"))
  : {};
for (const [sound, { keep, fade }] of Object.entries(library ? SOUNDS : {})) {
  const dir = path.join(library, sound);
  const takes = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".wav"))
    .sort();
  fs.rmSync(path.join(out, sound), { recursive: true, force: true });
  fs.mkdirSync(path.join(out, sound), { recursive: true });
  const kept = [];
  for (const take of takes) {
    const { rate, samples } = readWav(path.join(dir, take));
    const { env, w } = envelope(samples, rate);
    const peak = Math.max(...env);
    if (peak < 0.02) {
      console.log(`${take}: silent, left out`);
      continue;
    }
    const start = env.findIndex((e) => e >= peak * ONSET);
    // A second hit: after the first has died down below a tenth of the peak for 60 ms, it rises past ONSET again.
    let quiet = 0;
    let second = -1;
    for (let i = start + 1; i < env.length; i++) {
      if (env[i] < peak * 0.1) quiet++;
      else if (quiet >= 12 && env[i] >= peak * ONSET) {
        second = i;
        break;
      } else if (env[i] >= peak * 0.1) quiet = 0;
    }
    if (second >= 0 && (second - start) * w < keep * rate) {
      console.log(`${take}: two hits within ${keep} s, left out`);
      continue;
    }
    const from = Math.max(0, start * w - Math.round(rate * 0.004));
    const length = Math.min(Math.round(keep * rate), samples.length - from);
    const cut = samples.slice(from, from + length);
    const gain = PEAK / peak;
    const fadeFrames = Math.round(fade * rate);
    for (let i = 0; i < cut.length; i++) {
      const tail = cut.length - i;
      const f = tail < fadeFrames ? (tail / fadeFrames) ** 2 : 1;
      // A 4 ms fade in, so the cut never clicks.
      const g = Math.min(1, i / (rate * 0.004));
      cut[i] *= gain * f * g;
    }
    const name = `${sound}-${String(kept.length + 1).padStart(2, "0")}.wav`;
    writeWav(path.join(out, sound, name), rate, cut);
    kept.push(name);
    console.log(
      `${take} -> ${sound}/${name} (${(length / rate).toFixed(2)} s)`,
    );
  }
  manifest[sound] = kept;
}

// ---------- Loops, from the Sonniss bundle ----------

/**
 * The loops: the recording, how long the loop is and how long its end crossfades into its start (seconds), and its
 * loudness (RMS, about -24 dBFS: a bed under everything else, the game sets its level).
 */
const LOOPS = {
  wind: {
    file: "344 Audio - Extreme Winds Vol. 1/WINDDsgn_EXT, Eye Of The Storm_344 Audio_Extreme Winds Vol 1.wav",
    seconds: 30,
    crossfade: 4,
    rms: 0.063,
  },
  // The runner's breath: a man panting, looped under the run.
  breath: {
    file: "SoundBits - Vox Hominis - Human Effort Voices/HMNBrth_Panting Male 02 04_SNDBTS_VH.wav",
    seconds: 7,
    crossfade: 1,
    rms: 0.07,
  },
};
/**
 * The hits: a recording with several hits in it, how long each is kept from its start and its fade-out (seconds), and
 * (`loudest`) how loud a hit must be, as a share of the recording's loudest, to be kept: the quieter ones go.
 */
const HITS = {
  // Running into the gap's far face: a heavy body blow.
  "wall-hit": {
    file: "344 Audio - Cinematic Fight Vol. 1/FGHTImpt_4 x Punch, Body 02_344 Audio_Cinematic Fight Vol 1.wav",
    keep: 0.6,
    fade: 0.3,
  },
  // A jump's effort: the sharp exhale that starts each breath of the panting the breath loop is cut from.
  "jump-effort": {
    file: "SoundBits - Vox Hominis - Human Effort Voices/HMNBrth_Panting Male 02 04_SNDBTS_VH.wav",
    keep: 0.42,
    fade: 0.22,
    loudest: 0.5,
  },
};

/**
 * Cuts: each take mixes stretches of recordings (each a file, where its stretch starts in seconds, its gain, and an
 * optional ffmpeg filter), `seconds` long, faded in and out over `fadeIn` and `fadeOut` seconds.
 */
const SKID =
  "SoundBits - Cars - Mad Mustang Mercury/VEHSkid_Tire Skids on Gravel 15 06_SNDBTS_CRS-MMM.wav";
/**
 * The skid's grit without the car: its engine's rumble and the tyre's drone are all below this (two steep high-passes;
 * a stretch is only used where no tyre tone is left above it).
 */
const NO_CAR = "highpass=f=600:poles=2,highpass=f=600:poles=2";
const CUTS = {
  // A slide: boots scraping over gritty stone, the grit of a skid on gravel.
  slide: {
    seconds: 0.85,
    fadeIn: 0.02,
    fadeOut: 0.35,
    takes: [
      [[SKID, 7.0, 1, NO_CAR]],
      [[SKID, 9.2, 1, NO_CAR]],
      [[SKID, 10.4, 1, NO_CAR]],
    ],
  },
};
const sonniss = process.env.SONNISS ? path.resolve(process.env.SONNISS) : "";
const ffmpeg = process.env.FFMPEG ?? "ffmpeg";

function ff(args) {
  const r = spawnSync(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
}

if (
  !sonniss ||
  !fs.existsSync(sonniss) ||
  spawnSync(ffmpeg, ["-version"]).status !== 0
) {
  console.log(
    "loops skipped: ffmpeg or the Sonniss folder not found (set FFMPEG and SONNISS)",
  );
} else {
  for (const [sound, { file, keep, fade, loudest = 0 }] of Object.entries(
    HITS,
  )) {
    const tmp = path.join(os.tmpdir(), `serpents-spine-${sound}.wav`);
    ff([
      "-i",
      path.join(sonniss, file),
      "-ac",
      "1",
      "-ar",
      "44100",
      "-c:a",
      "pcm_f32le",
      tmp,
    ]);
    const { rate, samples } = readWav(tmp);
    fs.rmSync(tmp);
    const { env, w } = envelope(samples, rate);
    const peak = Math.max(...env);
    // Each hit starts where the loudness first rises out of a lull (60 ms below a tenth of the peak): a blow jumps
    // out of it, a breath swells out of it. A hit that never reaches ONSET is left out below.
    const onsets = [];
    let quiet = 12;
    for (let i = 0; i < env.length; i++) {
      if (env[i] < peak * 0.1) quiet++;
      else {
        if (quiet >= 12) onsets.push(i);
        quiet = 0;
      }
    }
    fs.rmSync(path.join(out, sound), { recursive: true, force: true });
    fs.mkdirSync(path.join(out, sound), { recursive: true });
    const kept = [];
    onsets.forEach((start, k) => {
      const from = Math.max(0, start * w - Math.round(rate * 0.004));
      const next =
        k + 1 < onsets.length
          ? onsets[k + 1] * w - Math.round(rate * 0.01)
          : samples.length;
      const cut = samples.slice(
        from,
        Math.min(next, from + Math.round(keep * rate)),
      );
      let local = 0;
      for (const v of cut) local = Math.max(local, Math.abs(v));
      if (local < peak * Math.max(ONSET, loudest)) return;
      const fadeFrames = Math.min(Math.round(fade * rate), cut.length);
      for (let i = 0; i < cut.length; i++) {
        const tail = cut.length - i;
        const f = tail < fadeFrames ? (tail / fadeFrames) ** 2 : 1;
        cut[i] *= (PEAK / local) * f * Math.min(1, i / (rate * 0.004));
      }
      const name = `${sound}-${String(kept.length + 1).padStart(2, "0")}.wav`;
      writeWav(path.join(out, sound, name), rate, cut);
      kept.push(name);
    });
    manifest[sound] = kept;
    console.log(`${file} -> ${sound}/ (${kept.length} hits)`);
  }
  for (const [sound, { seconds, fadeIn, fadeOut, takes }] of Object.entries(
    CUTS,
  )) {
    fs.rmSync(path.join(out, sound), { recursive: true, force: true });
    fs.mkdirSync(path.join(out, sound), { recursive: true });
    const decoded = new Map();
    const load = (file, filter) => {
      const key = `${file}|${filter ?? ""}`;
      if (!decoded.has(key)) {
        const tmp = path.join(os.tmpdir(), "serpents-spine-cut.wav");
        const af = filter ? ["-af", filter] : [];
        ff([
          "-i",
          path.join(sonniss, file),
          "-ac",
          "1",
          "-ar",
          "44100",
          ...af,
          "-c:a",
          "pcm_f32le",
          tmp,
        ]);
        decoded.set(key, readWav(tmp));
        fs.rmSync(tmp);
      }
      return decoded.get(key);
    };
    const kept = [];
    for (const layers of takes) {
      const rate = 44100;
      const n = Math.round(seconds * rate);
      const mix = new Float32Array(n);
      for (const [file, at, gain, filter] of layers) {
        const { samples } = load(file, filter);
        // Each layer levelled on its own first, so the gains say how they sit together.
        const from = Math.round(at * rate);
        let lp = 0;
        for (let i = 0; i < n && from + i < samples.length; i++)
          lp = Math.max(lp, Math.abs(samples[from + i]));
        for (let i = 0; i < n && from + i < samples.length; i++)
          mix[i] += (samples[from + i] / (lp || 1)) * gain;
      }
      let local = 0;
      for (const v of mix) local = Math.max(local, Math.abs(v));
      const inF = Math.round(fadeIn * rate);
      const outF = Math.round(fadeOut * rate);
      for (let i = 0; i < n; i++) {
        const tail = n - i;
        const f = (tail < outF ? (tail / outF) ** 2 : 1) * Math.min(1, i / inF);
        mix[i] *= (PEAK / local) * f;
      }
      const name = `${sound}-${String(kept.length + 1).padStart(2, "0")}.wav`;
      writeWav(path.join(out, sound, name), rate, mix);
      kept.push(name);
    }
    manifest[sound] = kept;
    console.log(`${sound}: ${kept.length} takes`);
  }
  for (const [sound, { file, seconds, crossfade, rms }] of Object.entries(
    LOOPS,
  )) {
    const tmp = path.join(os.tmpdir(), `serpents-spine-${sound}.wav`);
    ff([
      "-i",
      path.join(sonniss, file),
      "-ac",
      "2",
      "-ar",
      "44100",
      "-c:a",
      "pcm_f32le",
      tmp,
    ]);
    const { rate, samples, channels } = readWav(tmp);
    // The steadiest stretch: per-second loudness, and the window whose loudness varies least (not the very start or
    // end, where recordings fade).
    const per = [];
    for (let i = 0; i + rate <= samples.length; i += rate) {
      let e = 0;
      for (let j = i; j < i + rate; j++) e += samples[j] * samples[j];
      per.push(Math.sqrt(e / rate));
    }
    // A long recording keeps clear of its first and last 2 s; a short one may use all of it.
    const span = seconds + crossfade;
    const edge = per.length >= span + 6 ? 2 : 0;
    let best = edge;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let start = edge; start + span <= per.length - edge; start++) {
      const w = per.slice(start, start + span);
      const mean = w.reduce((a, b) => a + b, 0) / w.length;
      const spread = Math.sqrt(
        w.reduce((a, b) => a + (b - mean) ** 2, 0) / w.length,
      );
      const score = spread / mean;
      if (score < bestScore) {
        bestScore = score;
        best = start;
      }
    }
    // The loop: the window, its last `crossfade` seconds faded into its first (equal power), so the end meets the start.
    const n = seconds * rate;
    const f = crossfade * rate;
    const from = best * rate;
    const loop = channels.map((ch) => {
      const outCh = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let v = ch[from + i];
        if (i < f) {
          const t = i / f;
          v = v * Math.sqrt(t) + ch[from + n + i] * Math.sqrt(1 - t);
        }
        outCh[i] = v;
      }
      return outCh;
    });
    // Levelled to the loudness asked for, never clipping.
    let e = 0;
    let peak = 0;
    for (const ch of loop)
      for (const v of ch) {
        e += v * v;
        peak = Math.max(peak, Math.abs(v));
      }
    const level = Math.sqrt(e / (n * loop.length));
    const gain = Math.min(rms / level, 0.95 / peak);
    const interleaved = new Float32Array(n * loop.length);
    for (let i = 0; i < n; i++)
      for (let c = 0; c < loop.length; c++)
        interleaved[i * loop.length + c] = loop[c][i] * gain;
    const wav = path.join(os.tmpdir(), `serpents-spine-${sound}-loop.wav`);
    writeWav(wav, rate, interleaved, loop.length);
    fs.rmSync(path.join(out, sound), { recursive: true, force: true });
    fs.mkdirSync(path.join(out, sound), { recursive: true });
    const name = `${sound}-01.mp3`;
    ff([
      "-i",
      wav,
      "-c:a",
      "libmp3lame",
      "-b:a",
      "128k",
      path.join(out, sound, name),
    ]);
    fs.rmSync(tmp);
    fs.rmSync(wav);
    manifest[sound] = [name];
    console.log(
      `${file} -> ${sound}/${name} (${seconds} s from ${best} s, loudness varies ${(bestScore * 100).toFixed(0)}%)`,
    );
  }
}
fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  "wrote",
  path.relative(process.cwd(), path.join(out, "manifest.json")),
);
