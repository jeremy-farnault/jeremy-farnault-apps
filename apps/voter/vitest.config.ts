import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  // PGlite starts a fresh Postgres per test, which takes a moment.
  test: { environment: "node", testTimeout: 30_000 },
});
