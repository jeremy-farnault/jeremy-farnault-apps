import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import baseConfig from "@jf/testing/vitest";
import { defineConfig } from "vitest/config";

// Mirrors Unifier's config: @jf/testing's setupFiles path only resolves when its config is
// loaded directly, so it is cleared here. The `@/` alias matches tsconfig's paths, for tests
// that import pages; "server-only" is resolved by Next's bundler, so tests get Next's empty stub.
const require = createRequire(import.meta.url);

export default defineConfig({
  ...baseConfig,
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": require.resolve("next/dist/compiled/server-only/empty.js"),
    },
  },
  test: {
    ...baseConfig.test,
    passWithNoTests: true,
    setupFiles: [],
  },
});
