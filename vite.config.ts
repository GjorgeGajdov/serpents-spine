import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: "./",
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
