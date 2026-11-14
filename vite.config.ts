import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: "./",
  server: { port: 5173, strictPort: true },
  plugins: [react()],
  define: {
    // Dev-only code sits behind __DEBUG__ and is tree-shaken out of production builds.
    __DEBUG__: mode === "development",
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three/")) return "three";
          if (id.includes("node_modules/react")) return "react";
        },
      },
    },
  },
}));
