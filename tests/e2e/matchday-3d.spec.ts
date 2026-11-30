// COACHLINE — E2E: Matchday 3D stadium preview (Phase 2).
// Memerlukan server produksi di E2E_BASE_URL (lihat playwright.config.ts).
// Mengukur FPS 5 detik + draw calls via window.__matchdayStats dan
// membuktikan pergantian kualitas Low -> Ultra mengubah penonton/bayangan.
//
// Catatan: pergantian kualitas diuji via localStorage + reload (bukan klik
// tombol), karena rebuild scene di tengah sesi di bawah SwiftShader bisa
// menggantung dispatch klik >30 detik. Pengaturan tetap tersimpan dan
// scene dibangun ulang saat load — itulah yang diverifikasi.
import { expect, test } from "@playwright/test";

async function setQuality(page: import("@playwright/test").Page, quality: string) {
  await page.addInitScript((q) => {
    window.localStorage.setItem(
      "coachline:graphics",
      JSON.stringify({
        quality: q,
        adaptive: false,
        targetFps: 60,
        resolutionScale: 1,
        shadows: true,
        crowdDensity: 1,
        viewDistance: 220,
      }),
    );
  }, quality);
  await page.goto("/play/stadium-preview");
  // Ultra mount terukur 37,5 dtk di SwiftShader; 60 dtk terlalu ketat
  // saat load VM berfluktuasi (VERIFY-FINAL §3.2 #5). 120 dtk = ambang
  // yang sama dengan perf.spec.ts.
  await page.waitForSelector('[data-testid="matchday-scene"] canvas', { timeout: 120_000 });
  await page.waitForTimeout(3000);
}

test.describe("Matchday 3D — stadium preview", () => {
  test("kanvas ter-render, FPS terukur, kualitas mengubah beban", async ({ page }) => {
    test.setTimeout(180_000);
    await setQuality(page, "medium");

    // Label demo wajib ada.
    await expect(page.locator('[data-testid="demo-label"]')).toContainText("Demo visual");

    // Statistik renderer tersedia.
    const initial = await page.evaluate(() => window.__matchdayStats ?? null);
    expect(initial).not.toBeNull();
    expect(initial!.drawCalls).toBeGreaterThan(0);
    expect(initial!.triangles).toBeGreaterThan(0);
    expect(initial!.crowdCount).toBe(2500);

    // Piksel tidak kosong: screenshot area stadion punya variasi.
    const box = await page.locator('[data-testid="matchday-scene"]').boundingBox();
    const shot = await page.screenshot({ clip: box ?? undefined, timeout: 60_000 });
    expect(shot.length).toBeGreaterThan(15_000);
    expect(new Set(shot.slice(0, 20_000)).size).toBeGreaterThan(50);

    // FPS rata-rata 5 detik di Medium.
    const samples: number[] = [];
    const end = Date.now() + 5000;
    while (Date.now() < end) {
      const s = await page.evaluate(() => window.__matchdayStats?.fps ?? 0);
      if (s > 0) samples.push(s);
      await page.waitForTimeout(500);
    }
    const avg = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
    expect(avg).toBeGreaterThan(5); // smoke threshold di CI SwiftShader; angka nyata dilaporkan di log
    console.log(`matchday-3d medium fps avg(5s)=${avg.toFixed(1)} drawCalls=${initial!.drawCalls}`);

    // Low: penonton 800, tanpa bayangan.
    await setQuality(page, "low");
    const low = await page.evaluate(() => ({
      crowd: Number(document.querySelector('[data-testid="matchday-scene"]')?.getAttribute("data-crowd-count") ?? 0),
      shadows: document.querySelector('[data-testid="matchday-scene"]')?.getAttribute("data-shadows"),
    }));
    expect(low.crowd).toBe(800);
    expect(low.shadows).toBe("false");

    // Ultra: penonton 12.000, bayangan aktif.
    await setQuality(page, "ultra");
    const ultra = await page.evaluate(() => ({
      crowd: Number(document.querySelector('[data-testid="matchday-scene"]')?.getAttribute("data-crowd-count") ?? 0),
      shadows: document.querySelector('[data-testid="matchday-scene"]')?.getAttribute("data-shadows"),
    }));
    expect(ultra.crowd).toBe(12000);
    expect(ultra.shadows).toBe("true");
    expect(ultra.crowd).toBeGreaterThan(low.crowd);
  });

  test("overlay gol + VAR muncul dari event demo", async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto("/play/stadium-preview");
    await page.waitForSelector('[data-testid="matchday-scene"] canvas', { timeout: 60_000 });
    // dispatchEvent: halaman demo me-render ulang tiap 100ms sehingga
    // stability check klik Playwright tidak pernah lolos.
    await page.evaluate(() => {
      document.querySelector('[data-testid="demo-inject-goal"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await expect(page.locator('[data-testid="overlay-goal"]')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('[data-testid="overlay-replay"]')).toBeVisible({ timeout: 10_000 });
    // VAR hanya tampil bila tidak ada selebrasi gol aktif (8 detik JAM DEMO).
    // Jam demo maju per tick 0,1 dtk, bukan wall-clock: di bawah SwiftShader
    // tick berjalan jauh lebih lambat dari wall-time (terukur ~2 dtk demo per
    // 10 dtk wall), jadi tunggu kondisi nyata — overlay gol hilang — bukan
    // jeda wall-time tetap (VERIFY-FINAL 30 Nov 2026).
    await expect(page.locator('[data-testid="overlay-goal"]')).toHaveCount(0, { timeout: 240_000 });
    await page.evaluate(() => {
      document.querySelector('[data-testid="demo-inject-red"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await expect(page.locator('[data-testid="overlay-var"]')).toBeVisible({ timeout: 10_000 });
  });
});
