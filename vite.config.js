import { defineConfig } from "vite";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import react from "@vitejs/plugin-react";

// Cesium is imported dynamically (src/preview/Preview3D.jsx), so it code-splits
// into its own chunk that only loads when the 3D preview opens — the main app
// bundle stays lean. We alias `cesium` to its prebuilt ESM engine (fast build,
// one chunk) and copy its runtime static assets (Workers/Assets/ThirdParty/
// Widgets) to /cesium, which Cesium finds via CESIUM_BASE_URL set at runtime.
const require = createRequire(import.meta.url);
const cesiumRoot = path.dirname(require.resolve("cesium/package.json"));
const cesiumBuild = path.join(cesiumRoot, "Build", "Cesium");
const CESIUM_ASSET_DIRS = ["Workers", "Assets", "ThirdParty", "Widgets"];

// Tiny inline plugin to make Cesium's runtime assets available at /cesium.
// In dev it serves them from node_modules; on build it copies them into dist.
// Uses only Node's fs (no fast-glob/micromatch dependency).
function cesiumAssets() {
  return {
    name: "cesium-assets",
    apply: undefined, // both serve and build
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url && decodeURIComponent(req.url.split("?")[0]);
        if (!url || !url.startsWith("/cesium/")) return next();
        const rel = url.slice("/cesium/".length);
        const file = path.join(cesiumBuild, rel);
        if (!file.startsWith(cesiumBuild) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          return next();
        }
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      const outDir = path.resolve("dist", "cesium");
      for (const dir of CESIUM_ASSET_DIRS) {
        const from = path.join(cesiumBuild, dir);
        if (fs.existsSync(from)) {
          fs.cpSync(from, path.join(outDir, dir), { recursive: true });
        }
      }
    },
  };
}

// During `vite dev`, proxy /api/* to a local backend. Defaults to the Flask
// server (server/app.py on :5055); set API_TARGET to point elsewhere, e.g.
// `API_TARGET=http://127.0.0.1:8788 npm run dev` for `wrangler pages dev`.
// Dev proxy target for /api/*. Defaults to the Cloudflare Pages Functions dev
// server (`wrangler pages dev` on :8788), which is the canonical backend.
// Override to a Flask server with `API_TARGET=http://127.0.0.1:5055 npm run dev`.
const API_TARGET = process.env.API_TARGET || "http://127.0.0.1:8788";
export default defineConfig({
  plugins: [react(), cesiumAssets()],
  resolve: {
    alias: [
      // Exact-match only: `import "cesium"` → the prebuilt ESM engine (bypasses the
      // package exports map, which blocks deep .js imports). Subpaths like
      // "cesium/Build/Cesium/Widgets/widgets.css" still resolve via the package.
      { find: /^cesium$/, replacement: path.join(cesiumBuild, "index.js") },
    ],
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: true,
  },
});
