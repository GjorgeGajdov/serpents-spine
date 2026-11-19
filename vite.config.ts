import { type HtmlTagDescriptor, type Plugin, defineConfig } from "vite";

/** The models the run cannot start without (the serpent's head is fetched later, in the background). */
const STARTUP_MODELS = [
  "models/serpent-segment.glb",
  "models/obstacles.glb",
  "models/hands.glb",
  "models/glasses.glb",
];

/**
 * Tell the browser what the page is certain to need, in the built index.html, so those downloads start while the script
 * is still arriving instead of after it has run:
 * - the loading screen's two fonts (their file names carry a hash, so they are looked up in the build),
 * - the startup models, at low priority, so they never slow down the script that the page needs first.
 * (The dev server skips this: its file names are not the built ones.)
 */
function preloadHints(): Plugin {
  return {
    name: "preload-hints",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        const tags: HtmlTagDescriptor[] = [];
        for (const file of Object.keys(ctx.bundle ?? {})) {
          if (/chakra-petch-latin-(500|600)-normal.*\.woff2$/.test(file))
            tags.push({
              tag: "link",
              injectTo: "head",
              attrs: {
                rel: "preload",
                as: "font",
                type: "font/woff2",
                crossorigin: "",
                href: `./${file}`,
              },
            });
        }
        for (const model of STARTUP_MODELS)
          tags.push({
            tag: "link",
            injectTo: "head",
            attrs: {
              rel: "preload",
              as: "fetch",
              crossorigin: "",
              fetchpriority: "low",
              href: `./${model}`,
            },
          });
        return tags;
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [preloadHints()],
  server: { port: 5173, strictPort: true },
  define: {
    // Dev-only code sits behind __DEBUG__ and is tree-shaken out of production builds.
    __DEBUG__: mode === "development",
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // three.js in its own chunk: big, and it changes far less often than the game code.
        manualChunks(id) {
          if (id.includes("node_modules/three/")) return "three";
        },
      },
    },
  },
}));
