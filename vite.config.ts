import { type HtmlTagDescriptor, type Plugin, defineConfig } from "vite";
import { buildVersion } from "./scripts/version.mjs";

/** The game's version, from git tags (scripts/version.mjs): in the loading screen's corner and the console. */
const appVersion = buildVersion();

/** Writes the version into the loading screen, which is plain HTML shown before any script runs. */
function versionInHtml(): Plugin {
  return {
    name: "version-in-html",
    transformIndexHtml: (html) => html.replace("%APP_VERSION%", appVersion),
  };
}

/**
 * The models the run cannot start without (the serpent's head is fetched later, in the background), and the copies of them
 * a phone or tablet fetches instead, with GPU-compressed pictures (see tools/ktx; the sunglasses have no pictures).
 */
const STARTUP_MODELS = [
  "models/serpent-segment.glb",
  "models/obstacles.glb",
  "models/hands.glb",
  "models/glasses.glb",
];
const STARTUP_MODELS_COMPRESSED = [
  "models/serpent-segment-ktx.glb",
  "models/obstacles-ktx.glb",
  "models/hands-ktx.glb",
  "models/glasses.glb",
];

/**
 * Tell the browser what the page is certain to need, in the built index.html, so those downloads start at once:
 * - the loading screen's two fonts (their file names carry a hash, so they are looked up in the build),
 * (The startup models are not hinted here: they are asked for from index.html's script once the loading screen's opening is
 * over, so nothing is downloading while it plays. This only hands it their list, as window.__startupModels.)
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
        tags.push({
          tag: "script",
          injectTo: "head",
          children: `window.__startupModels=${JSON.stringify(STARTUP_MODELS.map((m) => `./${m}`))};window.__startupModelsCompressed=${JSON.stringify(STARTUP_MODELS_COMPRESSED.map((m) => `./${m}`))}`,
        });
        return tags;
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [versionInHtml(), preloadHints()],
  server: { port: 5173, strictPort: true },
  define: {
    // Dev-only code sits behind __DEBUG__ and is tree-shaken out of production builds.
    __DEBUG__: mode === "development",
    __APP_VERSION__: JSON.stringify(appVersion),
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
