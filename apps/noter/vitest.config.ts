import { fileURLToPath } from "node:url";
import baseConfig from "@jf/testing/vitest";
import { defineConfig } from "vitest/config";

// Spread, not mergeConfig, and setupFiles cleared: see apps/doser/vitest.config.ts for why.
export default defineConfig({
  ...baseConfig,
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    ...baseConfig.test,
    passWithNoTests: true,
    setupFiles: [],
  },
});
