import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { bootDownload, bootDownloaded } from "../boot";
import { retrying } from "../net";

/**
 * Fetch a model. While the loading screen is up (`report`, the default) the bytes that have arrived move its bar; a
 * model fetched later, in the background, passes `false` and the bar is left alone. A failed download is tried again (see
 * net.ts) before it is given up on.
 */
export async function loadModel(url: string, report = true) {
  const gltf = await retrying(() =>
    new GLTFLoader().loadAsync(
      url,
      report ? (e) => bootDownload(url, e.loaded, e.total) : undefined,
    ),
  );
  if (report) bootDownloaded(url);
  return gltf;
}
