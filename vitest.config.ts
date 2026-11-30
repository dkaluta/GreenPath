import { fileURLToPath, URL } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

// Kept separate from vite.config.ts so the Cloudflare plugin does not run
// during tests - the tests are plain functions and do not need a Worker.
export default defineConfig({
  resolve: {
    alias: {
      "@shared": fileURLToPath(new URL("./shared", import.meta.url)),
      // The phone app (mobile/) imports a few plain files from client/.
      "@client": fileURLToPath(new URL("./client", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Other sessions' git worktrees live in .claude/; their tests are theirs.
    exclude: [...configDefaults.exclude, ".claude/**"],
    // Ivrita ships untranspiled ES modules without file extensions, which
    // Node cannot load as they are; let Vite transform it like our code.
    server: { deps: { inline: ["ivrita"] } },
  },
});
