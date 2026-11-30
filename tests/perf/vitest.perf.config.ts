// Config vitest khusus probe performa — unit test di tests/perf/ tidak
// termasuk include default (tests/unit/**). Jalankan:
//   npx vitest run --config tests/perf/vitest.perf.config.ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../../src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    include: ["tests/perf/**/*.test.{ts,tsx}"],
    globals: false,
  },
});
