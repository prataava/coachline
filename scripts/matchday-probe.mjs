// Probe fokus 3 — ukur tiap kualitas via reload (hindari hang rebuild
// di tengah sesi di bawah SwiftShader) + uji overlay.
// Pemakaian: node scripts/matchday-probe3.mjs
import { chromium } from "playwright";

const BASE = "http://localhost:3214/play/stadium-preview";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function readStats(page) {
  return page.evaluate(() => window.__matchdayStats ?? null);
}

async function measure(page, quality) {
  await page.addInitScript((q) => {
    window.localStorage.setItem(
      "coachline:graphics",
      JSON.stringify({ quality: q, adaptive: false, targetFps: 60, resolutionScale: 1, shadows: true, crowdDensity: 1, viewDistance: 220 }),
    );
  }, quality);
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-testid="matchday-scene"] canvas', { timeout: 60000 });
  await sleep(4000);
  const samples = [];
  const end = Date.now() + 5000;
  while (Date.now() < end) {
    const s = await readStats(page);
    if (s) samples.push(s.fps);
    await sleep(500);
  }
  const avg = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
  const last = await readStats(page);
  console.log(
    `${quality.toUpperCase()}: fpsAvg5s=${avg.toFixed(1)} samples=[${samples.join(",")}] drawCalls=${last?.drawCalls} triangles=${last?.triangles} crowd=${last?.crowdCount} shadows=${last?.shadowsEnabled}`,
  );
  return last;
}

const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-gpu-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });

await measure(page, "low");
await measure(page, "medium");
await measure(page, "ultra");

// Overlay: di sesi Ultra (masih terbuka), suntik gol + kartu merah.
await page.evaluate(() => {
  document.querySelector('[data-testid="demo-inject-goal"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await sleep(1500);
console.log("GOAL_OVERLAY:", await page.locator('[data-testid="overlay-goal"]').isVisible().catch(() => false));
console.log("REPLAY_OVERLAY:", await page.locator('[data-testid="overlay-replay"]').isVisible().catch(() => false));
await page.evaluate(() => {
  document.querySelector('[data-testid="demo-inject-red"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await sleep(1500);
console.log("VAR_OVERLAY:", await page.locator('[data-testid="overlay-var"]').isVisible().catch(() => false));
console.log("CANVAS_COUNT:", await page.locator('[data-testid="matchday-scene"] canvas').count());
await browser.close();
console.log("PROBE3_DONE");
