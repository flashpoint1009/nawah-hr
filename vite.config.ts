// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

// Load secrets for server execution only; never add these to client defines.
Object.assign(process.env, loadEnv(process.env['NODE_ENV'] ?? 'development', process.cwd(), ""));
const projectDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  vite: {
    resolve: {
      // Pin only the old `entities` entry points; newer subpaths (entities/escape, entities/decode)
      // must resolve to each package's own nested copy, or the chat markdown renderer fails to load.
      alias: [
        { find: /^entities\/lib\/decode\.js$/, replacement: path.resolve(projectDir, "node_modules/entities/lib/decode.js") },
        { find: /^entities\/lib\/encode\.js$/, replacement: path.resolve(projectDir, "node_modules/entities/lib/encode.js") },
        { find: /^entities$/, replacement: path.resolve(projectDir, "node_modules/entities") },
      ],
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
