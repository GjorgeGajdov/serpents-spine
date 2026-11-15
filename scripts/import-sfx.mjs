// Imports the game's sound effects from Audio Studio's library (the owner's local Stable Audio 3 tool) into
// public/sfx/<sound>/, ready to play: each take trimmed to the sound itself, mono, levelled and faded out.
//
//   node scripts/import-sfx.mjs [library folder]
//
// The library defaults to ../audio-studio/library/serpents-spine (its job: audio-studio/jobs/serpents-spine-sfx.json).
// Takes that came out silent, or with more than one hit in them, are left out. Plain Node, no dependencies: it
// reads and writes PCM and float WAV itself.
import fs from "node:fs";
import path from "node:path";

/** The sounds to import: how long each is kept from its start, in seconds, and how long its fade-out is. */
const SOUNDS = {
  footstep: { keep: 0.32, fade: 0.12 },
};
/** Peak level each take is brought to (about -4 dB). */
const PEAK = 0.63;
/** A take starts where it first reaches this share of its peak; a second hit is a later rise past it after a lull. */
const ONSET = 0.2;

const library = path.resolve(
  process.argv[2] ?? "../audio-studio/library/serpents-spine",
);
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
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const o = (i * channels + c) * step;
      if (format === 3)
        sum += bits === 64 ? data.readDoubleLE(o) : data.readFloatLE(o);
      else if (bits === 16) sum += data.readInt16LE(o) / 32768;
      else if (bits === 24) sum += data.readIntLE(o, 3) / 8388608;
      else sum += data.readInt32LE(o) / 2147483648;
    }
    mono[i] = sum / channels;
  }
  return { rate, samples: mono };
}

function writeWav(file, rate, samples) {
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
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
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

const manifest = {};
for (const [sound, { keep, fade }] of Object.entries(SOUNDS)) {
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
fs.writeFileSync(
  path.join(out, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
console.log(
  "wrote",
  path.relative(process.cwd(), path.join(out, "manifest.json")),
);
