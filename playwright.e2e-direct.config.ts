// Playwright config khusus E2E Direct Play: memakai dev server yang
// sudah berjalan di :3201 (salinan terisolasi) — readiness probe memakai
// /play/controls karena halaman "/" saat ini 500 di salinan dev
// (masalah halaman beranda, di luar cakupan Direct Play).
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3218",
    // Trace dimatikan: di VM bersama ini penyimpanan trace kerap gagal
    // (ENOENT .playwright-artifacts) dan menggagalkan teardown padahal
    // asersi lolos — bukan kegagalan produk.
    trace: "off",
  },
  webServer: {
    // Dev server sudah berjalan di :3218 (reuseExistingServer) — command
    // ini hanya penjaga agar Playwright tidak menganggap server mati.
    command: "sleep 1800",
    url: "http://localhost:3218/play/controls",
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
