import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const local = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  base: "./",
  resolve: { alias: { "onnxruntime-web/webgpu": local("node_modules/onnxruntime-web/dist/ort.wasm.min.mjs") } },
  build: {
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: { index: "frontend/index.tsx", worker: "frontend/worker.ts" },
      preserveEntrySignatures: "strict",
      external: ["react", "react/jsx-runtime", "@wailscord/api", "@wailscord/api/icons"],
      output: { entryFileNames: "[name].js", chunkFileNames: "[name].js", assetFileNames: "[name][extname]" },
    },
  },
  test: { alias: { "@wailscord/api": local("frontend/testing/api.ts") } },
});
