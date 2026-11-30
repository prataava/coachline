// COACHLINE — Performance probe otomatis (Playwright, §15).
//
// Mengukur FPS / frame time / long frames / memori di skenario utama
// terhadap server PRODUKSI (bukan dev). Dijalankan dengan config khusus:
//   npx playwright test --config tests/perf/playwright.perf.config.ts
// Server produksi harus sudah berjalan di E2E_BASE_URL
// (default http://localhost:3211) — bangun dari salinan terisolasi, JANGAN
// dari working copy bersama:
//
//   cp -a <working-copy> /tmp/coachline-p3-perf-build   (atau ~/workspace/coachline-phase3/perf-build/copy)
//   cd <salinan> && npx next build && npx next start -p 3211
//
// AMBANG BATAS (dua tingkat — jujur soal SwiftShader):
// - HARD (selalu): median frame time <= 66 ms (di bawah 15 FPS = rusak),
//   p95 <= 250 ms, tanpa pageerror. Gagal = regresi performa nyata.
// - STRICT (hanya bila PERF_STRICT=1 — untuk perangkat GPU nyata):
//   median frame time <= 33 ms di Medium (target 60 FPS ~16,67 ms;
//   33 ms = 30 FPS, batas bawah yang masih bisa diterima).
// Di VM SwiftShader angka median Medium biasanya 25–45 ms — probe HARD
// tetap hijau, STRICT merah, dan itulah yang dilaporkan apa adanya di
// ~/workspace/coachline-phase3/perf-report.md. JANGAN melonggarkan
// ambang untuk menyembunyikan masalah; laporkan angkanya.
import { expect, test, type Page } from "@playwright/test";

const STRICT = process.env.PERF_STRICT === "1";
const HARD_MEDIAN_MS = 66;
const HARD_P95_MS = 250;
const STRICT_MEDIAN_MS = 33;

interface FrameStats {
  frames: number;
  fps: number;
  mean: number;
  median: number;
  p95: number;
  p99: number;
  max: number;
  long33: number;
  long50: number;
}

async function sampleFrames(page: Page, ms: number): Promise<FrameStats> {
  const deltas = await page.evaluate(async (dur) => {
    const out: number[] = [];
    let last = performance.now();
    await new Promise<void>((resolve) => {
      const end = performance.now() + dur;
      const tick = (now: number) => {
        out.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    // Buang delta pertama (warm-up: kompilasi shader / first paint).
    if (out.length > 1) out.shift();
    return out;
  }, ms);
  const sorted = [...deltas].sort((a, b) => a - b);
  const mean = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  return {
    frames: deltas.length,
    fps: +(1000 / mean).toFixed(1),
    mean: +mean.toFixed(2),
    median: +q(0.5).toFixed(2),
    p95: +q(0.95).toFixed(2),
    p99: +q(0.99).toFixed(2),
    max: +sorted[sorted.length - 1].toFixed(1),
    long33: deltas.filter((d) => d > 33.4).length,
    long50: deltas.filter((d) => d > 50).length,
  };
}

async function heapMB(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return m ? +(m.usedJSHeapSize / 1048576).toFixed(1) : null;
  });
}

function logStats(name: string, s: FrameStats, extra: Record<string, unknown> = {}) {
  console.log(`[perf] ${name}: ${s.fps} fps median=${s.median}ms p95=${s.p95}ms max=${s.max}ms long>33ms=${s.long33}/${s.frames} ${JSON.stringify(extra)}`);
  test.info().annotations.push({ type: "perf", description: `${name}: ${JSON.stringify({ ...s, ...extra })}` });
}

function checkThresholds(name: string, s: FrameStats) {
  expect(s.median, `${name}: median frame time`).toBeLessThanOrEqual(HARD_MEDIAN_MS);
  expect(s.p95, `${name}: p95 frame time`).toBeLessThanOrEqual(HARD_P95_MS);
  if (STRICT) {
    expect(s.median, `${name}: STRICT median <= ${STRICT_MEDIAN_MS}ms (PERF_STRICT=1, GPU nyata)`).toBeLessThanOrEqual(STRICT_MEDIAN_MS);
  }
}

async function setQuality(page: Page, q: string) {
  await page.addInitScript((qq) => {
    window.localStorage.setItem(
      "coachline:graphics",
      JSON.stringify({
        quality: qq, adaptive: false, targetFps: 60, resolutionScale: 1,
        shadows: true, crowdDensity: 1, viewDistance: 220,
      }),
    );
  }, q);
}

test.describe("perf — halaman non-3D", () => {
  test("main menu + play center + players + tactics + training", async ({ page }) => {
    test.setTimeout(240_000);
    for (const [name, path, wait] of [
      ["home", "/", 2500],
      ["play-center", "/play", 2000],
      ["players", "/players", 4000],
      ["tactics", "/tactics", 2000],
      ["training", "/training", 2000],
    ] as const) {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(wait);
      const s = await sampleFrames(page, 4000);
      logStats(name, s, { heapMB: await heapMB(page) });
      checkThresholds(name, s);
      expect(errors, `${name}: pageerror`).toEqual([]);
    }
  });

  test("navigasi berulang antar-halaman tidak bocor waktu/heap", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const heap0 = await heapMB(page);
    const legs: number[] = [];
    for (let round = 0; round < 3; round++) {
      for (const path of ["/play", "/players", "/tactics", "/training", "/play", "/"]) {
        const t = Date.now();
        await page.goto(path, { waitUntil: "domcontentloaded" });
        legs.push(Date.now() - t);
        await page.waitForTimeout(300);
      }
    }
    const mean = legs.reduce((a, b) => a + b, 0) / legs.length;
    const heap1 = await heapMB(page);
    console.log(`[perf] nav-loop: mean=${mean.toFixed(0)}ms max=${Math.max(...legs)}ms heap ${heap0}MB -> ${heap1}MB`);
    expect(mean, "rata-rata navigasi").toBeLessThanOrEqual(3000);
    if (heap0 !== null && heap1 !== null) {
      // Heap boleh naik (cache), tapi tidak boleh meledak 3× dalam 18 navigasi.
      expect(heap1, "heap setelah 18 navigasi").toBeLessThanOrEqual(heap0 * 3 + 50);
    }
  });
});

test.describe("perf — stadion 3D", () => {
  // CATATAN PENGUKURAN: rAF yang diregistrasi lewat CDP/evaluate TIDAK
  // PERNAH dipanggil di headless-shell pada halaman 3D (rafCount 0 dalam
  // 6 detik, padahal setInterval jalan dan scene melaporkan ~57 fps).
  // Karena itu FPS stadion diukur dari window.__matchdayStats (EMA dari
  // rAF internal scene), disampel tiap 500 ms — bukan dari sampler rAF.
  async function sampleSceneFps(page: Page, seconds = 6): Promise<{ mean: number; median: number; min: number; max: number; n: number }> {
    const vals: number[] = [];
    for (let i = 0; i < seconds * 2; i++) {
      const f = await page.evaluate(() => window.__matchdayStats?.fps ?? 0);
      if (f > 0) vals.push(f);
      await page.waitForTimeout(500);
    }
    const sorted = [...vals].sort((a, b) => a - b);
    return {
      mean: +(vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length)).toFixed(1),
      median: sorted[Math.floor(sorted.length / 2)] ?? 0,
      min: sorted[0] ?? 0,
      max: sorted[sorted.length - 1] ?? 0,
      n: vals.length,
    };
  }

  for (const q of ["low", "medium", "high", "ultra"] as const) {
    test(`stadion 3D ${q}: fps + draw calls + triangles`, async ({ page }) => {
      // Timeout longgar (5 menit): di VM bersama agen paralel lain, build
      // scene 3D (import three + 12.000 instance penonton) bisa makan
      // >60 detik saat load average >10 — itu kelambatan VM, bukan app.
      test.setTimeout(300_000);
      await setQuality(page, q);
      await page.goto("/play/stadium-preview", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="matchday-scene"] canvas', { timeout: 120_000 });
      await page.waitForTimeout(3000);
      const scene = await sampleSceneFps(page, 6);
      const stats = await page.evaluate(() => window.__matchdayStats ?? null);
      console.log(`[perf] stadium-3d-${q}: sceneFps mean=${scene.mean} median=${scene.median} min=${scene.min} max=${scene.max} drawCalls=${stats?.drawCalls} triangles=${stats?.triangles} crowd=${stats?.crowdCount} heapMB=${await heapMB(page)}`);
      test.info().annotations.push({ type: "perf", description: `stadium-3d-${q}: ${JSON.stringify({ sceneFps: scene, drawCalls: stats?.drawCalls, triangles: stats?.triangles })}` });
      expect(stats, "window.__matchdayStats").not.toBeNull();
      expect(stats!.drawCalls).toBeGreaterThan(0);
      expect(stats!.triangles).toBeGreaterThan(0);
      // Draw calls harus masuk akal: 22 figur × ~13 mesh + stadion.
      // Batas longgar (catch-all regresi besar), bukan target ketat.
      expect(stats!.drawCalls, "draw calls").toBeLessThanOrEqual(1200);
      // Ambang FPS scene (EMA): HARD >= 15 fps di VM SwiftShader;
      // STRICT (PERF_STRICT=1, GPU nyata) >= 30 fps di Medium.
      expect(scene.median, `stadium-3d-${q}: median scene fps`).toBeGreaterThanOrEqual(15);
      if (q === "medium" && STRICT) {
        expect(scene.median, "STRICT: medium >= 30 fps di GPU nyata").toBeGreaterThanOrEqual(30);
      }
    });
  }

  test("pergantian kualitas low -> ultra mengubah beban render", async ({ page }) => {
    test.setTimeout(240_000);
    const readCrowd = () =>
      page.evaluate(() => Number(document.querySelector('[data-testid="matchday-scene"]')?.getAttribute("data-crowd-count") ?? 0));
    await setQuality(page, "low");
    await page.goto("/play/stadium-preview", { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="matchday-scene"] canvas', { timeout: 60_000 });
    await page.waitForTimeout(2000);
    expect(await readCrowd()).toBe(800);
    await setQuality(page, "ultra");
    await page.goto("/play/stadium-preview", { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="matchday-scene"] canvas', { timeout: 60_000 });
    await page.waitForTimeout(2000);
    expect(await readCrowd()).toBe(12000);
  });
});
