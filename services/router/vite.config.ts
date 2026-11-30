import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

/*
 * Bundles the routing service (server.ts) and everything it imports, zod
 * included, into one file for Node: services/router/dist/server.js. The
 * Docker image needs nothing else. See services/router/Dockerfile.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@shared": fileURLToPath(new URL("../../shared", import.meta.url)),
    },
  },
  ssr: { noExternal: true },
  build: {
    ssr: fileURLToPath(new URL("./server.ts", import.meta.url)),
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    emptyOutDir: true,
    target: "node24",
    minify: false,
    rollupOptions: { output: { entryFileNames: "server.js" } },
  },
});
