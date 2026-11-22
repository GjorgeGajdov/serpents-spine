import type { WebGLRenderer } from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { KTX2_TRANSCODER_PATH } from "../constants";

let loader: KTX2Loader | null = null;

/**
 * The reader for the models' GPU-compressed pictures (KTX2, Basis Universal: see tools/ktx). It turns each picture into the
 * form this graphics card keeps compressed (BC7, ASTC or ETC2), in a worker, so it needs the renderer to ask what the card
 * can do. Make it once, before any model is asked for; `loadModel` gives it to the glTF loader.
 */
export function makeKtx2Loader(renderer: WebGLRenderer): KTX2Loader {
  loader = new KTX2Loader()
    .setTranscoderPath(KTX2_TRANSCODER_PATH)
    .detectSupport(renderer);
  return loader;
}

/** The reader made by `makeKtx2Loader`, or null before it. */
export function ktx2Loader(): KTX2Loader | null {
  return loader;
}
