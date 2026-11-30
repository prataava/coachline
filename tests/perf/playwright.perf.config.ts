import { defineConfig, devices } from "@playwright/test";

// Config khusus probe performa — terpisah dari playwright.config.ts (E2E).
// TIDAK menjalankan webServer sendiri: server produksi harus sudah jalan
// di E2E_BASE_URL (lihat tests/perf/perf.spec.ts). Alasan: build + server
// harus dari SALINAN TERISOLASI, bukan working copy bersama.
export default defineConfig({
  testDir: "./",
  // Hanya spec Playwright — file vitest di folder ini (game-graphics-*.test.ts)
  // dijalankan lewat vitest.perf.config.ts, bukan Playwright.
  testMatch: "perf.spec.ts",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3211",
    trace: "retain-on-failure",
    // SW diblokir: ServiceWorkerRegister di shell me-reload halaman sekali
    // saat controllerchange — reload itu menghancurkan konteks evaluate.
    // Perilaku reload dilaporkan terpisah di perf-report.md.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
