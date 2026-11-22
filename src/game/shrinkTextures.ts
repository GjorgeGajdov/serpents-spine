import type { Material, Mesh, Object3D, Texture } from "three";

/** The material slots that hold pictures. */
const SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "emissiveMap",
  "aoMap",
] as const;

/**
 * Make a model's pictures smaller, to `scale` of their size on a side (0.5 is a quarter of the memory), before the
 * graphics card first sees them. The GPU holds every picture unpacked (4 bytes a pixel and a third more for the small
 * copies), so a 4096 pixel picture is 85 MB however well it is compressed in the file: on a phone that is the
 * difference between a game that runs and a page the browser kills. The smaller picture is made with the browser's
 * own high-quality resize; the big one is let go at once.
 *
 * Call it after the model is loaded and before it is first drawn. A scale of 1 does nothing. Pictures are shrunk
 * once even if several materials share them.
 */
export async function shrinkTextures(root: Object3D, scale: number) {
  if (scale >= 1) return;
  const seen = new Set<Texture>();
  const jobs: Promise<void>[] = [];
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const materials: Material[] = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    for (const material of materials) {
      for (const slot of SLOTS) {
        const texture = (material as unknown as Record<string, Texture | null>)[
          slot
        ];
        if (texture && !seen.has(texture)) {
          seen.add(texture);
          jobs.push(shrink(texture, scale));
        }
      }
    }
  });
  await Promise.all(jobs);
}

async function shrink(texture: Texture, scale: number) {
  // A GPU-compressed picture (KTX2) is already small on the card, and cannot be redrawn.
  if ((texture as { isCompressedTexture?: boolean }).isCompressedTexture)
    return;
  const image = texture.image as
    | (ImageBitmap & { close?: () => void })
    | HTMLImageElement
    | undefined;
  if (!image) return;
  const width = "naturalWidth" in image ? image.naturalWidth : image.width;
  const height = "naturalHeight" in image ? image.naturalHeight : image.height;
  // Small pictures (the eyes, the hands) are not worth the trouble.
  if (width < 1024 || height < 512) return;
  try {
    const smaller = await createImageBitmap(image, {
      resizeWidth: Math.max(1, Math.round(width * scale)),
      resizeHeight: Math.max(1, Math.round(height * scale)),
      resizeQuality: "high",
    });
    texture.image = smaller;
    texture.needsUpdate = true;
    if ("close" in image && typeof image.close === "function") image.close();
  } catch {
    // The browser could not resize it: the picture stays as it is.
  }
}
