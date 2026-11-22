/**
 * Makes the phone's copies of the game's models: the same model, with its pictures GPU-compressed (KTX2, Basis Universal)
 * instead of JPEG, so they stay compressed in the graphics card's memory (about a quarter of the size, or less) and need no
 * JPEG decoding. Desktops keep the JPEG models. Run from the repository root:
 *
 *   node tools/ktx/convert.mjs            (all of them)
 *   node tools/ktx/convert.mjs hands      (only the named ones)
 *
 * It reads public/models/<name>.glb and writes public/models/<name>-ktx.glb (a model that needs the KHR_texture_basisu
 * extension, which three's KTX2Loader reads: see src/game/loadModel.ts). Encoding takes a few minutes.
 *
 * How each picture is compressed, by what it is used for:
 * - Normal maps (the bumps): UASTC, the high-quality kind, tuned for normals. ETC1S would make them lumpy.
 * - Colour (base colour, emissive): ETC1S at a high quality setting, much smaller than UASTC. (The hands, always close to the
 *   eyes, use UASTC for everything.)
 * - Everything else (roughness, occlusion): ETC1S, treated as plain data (not colour).
 */
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { encodeToKTX2 } from "ktx2-encoder";
import sharp from "sharp";

const MODELS = fileURLToPath(new URL("../../public/models/", import.meta.url));

/** What to make: the model's name, how much of each picture's size on a side to keep, and whether to use UASTC for all. */
const JOBS = [
  { name: "serpent-segment", scale: 1, allUastc: false },
  { name: "obstacles", scale: 1, allUastc: false },
  { name: "hands", scale: 1, allUastc: true },
  { name: "serpent-head-lite", scale: 1, allUastc: false },
];

/** ETC1S: 1 to 255, higher is better and larger. */
const ETC1S_QUALITY = 192;

/**
 * Normal maps (the bumps) are kept at this share of their size on a side, on top of the job's `scale`: they are the largest files
 * by far (UASTC), and the lighting hides how fine they are, so half the size is not seen (the phone's stone has been shown at
 * half size all along).
 */
const NORMAL_SCALE = 0.5;

/** The slot names of a texture in the model, for the kind of picture it is. */
function slotsOf(texture) {
  return texture
    .getGraph()
    .listParentEdges(texture)
    .filter((edge) => edge.getParent().propertyType !== "Root")
    .map((edge) => edge.getName());
}

/** How a picture is compressed (see the top of this file). */
function modeFor(slots, allUastc) {
  const normal = slots.some((s) => /normal/i.test(s));
  const colour = slots.some((s) => /baseColor|emissive/i.test(s));
  if (normal)
    return {
      kind: "normal",
      options: {
        isUASTC: true,
        isNormalMap: true,
        isPerceptual: false,
        isSetKTX2SRGBTransferFunc: false,
      },
    };
  if (colour || allUastc)
    return allUastc
      ? {
          kind: "colour (UASTC)",
          options: {
            isUASTC: true,
            isPerceptual: colour,
            isSetKTX2SRGBTransferFunc: colour,
          },
        }
      : {
          kind: "colour (ETC1S)",
          options: {
            isUASTC: false,
            isPerceptual: true,
            isSetKTX2SRGBTransferFunc: true,
          },
        };
  return {
    kind: "data (ETC1S)",
    options: {
      isUASTC: false,
      isPerceptual: false,
      isSetKTX2SRGBTransferFunc: false,
    },
  };
}

/** A picture's size after `scale`, in whole multiples of 4 (the compressed formats work in 4 x 4 blocks). */
function sized(width, height, scale) {
  const four = (v) => Math.max(4, Math.round((v * scale) / 4) * 4);
  return [four(width), four(height)];
}

async function convert({ name, scale, allUastc }) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const input = `${MODELS}${name}.glb`;
  const output = `${MODELS}${name}-ktx.glb`;
  const document = await io.read(input);
  const textures = document.getRoot().listTextures();
  console.log(`\n${name}: ${textures.length} pictures`);
  let was = 0;
  let now = 0;
  for (const texture of textures) {
    const image = texture.getImage();
    if (!image) continue;
    const slots = slotsOf(texture);
    const { kind, options } = modeFor(slots, allUastc);
    const meta = await sharp(image).metadata();
    const [width, height] = sized(
      meta.width,
      meta.height,
      kind === "normal" ? scale * NORMAL_SCALE : scale,
    );
    const started = Date.now();
    const ktx = await encodeToKTX2(image, {
      ...options,
      isKTX2File: true,
      generateMipmap: true,
      qualityLevel: ETC1S_QUALITY,
      compressionLevel: 2,
      uastcLDRQualityLevel: 2,
      enableRDO: true,
      rdoQualityLevel: 1,
      needSupercompression: true,
      // The picture is decoded (and resized to a whole number of blocks) here, so the encoder is given raw pixels.
      imageDecoder: async (buffer) => {
        const { data } = await sharp(buffer)
          .resize(width, height, { kernel: "lanczos3", fit: "fill" })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        return { data: new Uint8Array(data), width, height };
      },
    });
    texture.setImage(ktx);
    texture.setMimeType("image/ktx2");
    was += image.byteLength;
    now += ktx.byteLength;
    console.log(
      `  ${slots.join("+") || "unused"}: ${meta.width}x${meta.height} -> ${width}x${height}, ${kind}: ` +
        `${(image.byteLength / 1048576).toFixed(2)} -> ${(ktx.byteLength / 1048576).toFixed(2)} MB ` +
        `(${((Date.now() - started) / 1000).toFixed(0)} s)`,
    );
  }
  document.createExtension(KHRTextureBasisu).setRequired(true);
  await io.write(output, document);
  const size = (await stat(output)).size;
  const before = (await stat(input)).size;
  console.log(
    `${name}: pictures ${(was / 1048576).toFixed(2)} -> ${(now / 1048576).toFixed(2)} MB; file ${(before / 1048576).toFixed(2)} -> ${(size / 1048576).toFixed(2)} MB`,
  );
}

const wanted = process.argv.slice(2);
for (const job of JOBS) {
  if (wanted.length === 0 || wanted.includes(job.name)) await convert(job);
}
