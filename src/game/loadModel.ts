import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { bootDownload, bootDownloaded } from "../boot";
import { retrying } from "../net";
import { quality } from "../quality";
import { ktx2Loader } from "./ktx";

/** What a model's file name ends with when its pictures are GPU-compressed. */
const COMPRESSED_SUFFIX = "-ktx.glb";

/**
 * The model to fetch for `file` (a "models/x.glb"): on a device whose profile asks for it, the copy whose pictures are
 * GPU-compressed ("models/x-ktx.glb", made by tools/ktx). A model with no pictures has no such copy: do not pass it here.
 */
export function modelFor(file: string): string {
  return quality.profile.compressedTextures
    ? file.replace(/\.glb$/, COMPRESSED_SUFFIX)
    : file;
}

/**
 * Fetch a model. While the loading screen is up (`report`, the default) the bytes that have arrived move its bar; a
 * model fetched later, in the background, passes `false` and the bar is left alone. A failed download is tried again (see
 * net.ts) before it is given up on.
 */
export async function loadModel(url: string, report = true) {
  const fetchModel = (from: string, tries?: number) =>
    retrying(() => {
      const loader = new GLTFLoader();
      const ktx2 = ktx2Loader();
      if (ktx2) loader.setKTX2Loader(ktx2);
      return loader.loadAsync(
        from,
        report ? (e) => bootDownload(from, e.loaded, e.total) : undefined,
      );
    }, tries);
  let loaded = url;
  let gltf: Awaited<ReturnType<typeof fetchModel>>;
  if (url.endsWith(COMPRESSED_SUFFIX)) {
    // The copy with GPU-compressed pictures could not be had (it is missing, or this graphics card cannot read it): the
    // plain model does the same job, with more memory, so the game goes on with that.
    try {
      gltf = await fetchModel(url, 2);
    } catch (error) {
      console.warn(`${url} did not load; using the plain model`, error);
      loaded = url.replace(COMPRESSED_SUFFIX, ".glb");
      gltf = await fetchModel(loaded);
    }
  } else {
    gltf = await fetchModel(url);
  }
  if (report) bootDownloaded(loaded);
  return gltf;
}
