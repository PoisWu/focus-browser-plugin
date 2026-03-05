import { defineConfig, type Plugin } from "vite";
import { crx } from "@crxjs/vite-plugin";
import { resolve } from "path";
import { copyFileSync, mkdirSync } from "fs";
import manifest from "./manifest.json";

// Plugin to copy content script CSS to dist (CRXJS doesn't handle CSS in content_scripts)
function copyContentCss(): Plugin {
  return {
    name: "copy-content-css",
    writeBundle() {
      const src = resolve(__dirname, "src/styles/inject.css");
      const dest = resolve(__dirname, "dist/src/styles/inject.css");
      mkdirSync(resolve(__dirname, "dist/src/styles"), { recursive: true });
      copyFileSync(src, dest);
    },
  };
}

export default defineConfig({
  plugins: [crx({ manifest }), copyContentCss()],
  resolve: {
    alias: {
      "@shared": resolve(__dirname, "src/shared"),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        dashboard: resolve(__dirname, "src/dashboard/dashboard.html"),
      },
    },
  },
});
