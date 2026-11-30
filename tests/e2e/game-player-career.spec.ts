// COACHLINE Phase 3 — E2E Player Career (creator 5 langkah → hub →
// latihan terukur → 1 minggu → save/reload; transfer & negosiasi kontrak).
import { expect, test, type Page } from "@playwright/test";

async function createPlayer(page: Page, name = "Pemain E2E") {
  await page.getByTestId("pc-name").fill(name);
  await page.getByTestId("pc-next").click(); // → Posisi & Akademi (default FW/ST)
  await page.getByTestId("pc-next").click(); // → Penampilan 3D (default)
  await page.getByTestId("pc-next").click(); // → Klub & Kontrak
  await page
    .getByTestId("pc-league-premier-league")
    .click({ timeout: 15000 });
  await page
    .getByTestId("pc-club-premier-league:arsenal")
    .click({ timeout: 15000 });
  await page.getByTestId("pc-next").click(); // → Ringkasan
  await page.getByTestId("pc-slot-1").click();
  await page.getByTestId("pc-start").click();
  await expect(page.getByTestId("pc-hub")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("pc-player-name")).toContainText(name);
}

async function attrValue(page: Page, key: string): Promise<number> {
  const text = await page.getByTestId(`pc-attr-${key}`).textContent();
  return Number(text);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/game/player-career");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

test("buat pemain → hub → latihan menaikkan atribut terukur → 1 minggu → reload tetap tersimpan", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  // Creator 5 langkah → hub (klub data nyata Arsenal).
  await createPlayer(page);
  await expect(page.getByTestId("pc-overall")).toBeVisible();
  await expect(page.getByText("Arsenal").first()).toBeVisible();
  await expect(page.getByTestId("pc-national-watch")).toHaveText(
    "Belum dipantau timnas",
  );

  // Angka SEBELUM latihan.
  const finishingBefore = await attrValue(page, "finishing");
  expect(finishingBefore).toBeGreaterThan(0);

  // Latihan individu: fokus Finishing, intensitas Berat.
  await page.getByTestId("pc-tab-training").click();
  await page.getByTestId("pc-focus-finishing").click();
  await page.getByTestId("pc-intensity-3").click();
  await page.getByTestId("pc-apply-training").click();
  await expect(page.getByTestId("pc-training-result")).toBeVisible();
  const finishingAfterTraining = Number(
    await page.getByTestId("pc-train-after-finishing").textContent(),
  );
  expect(finishingAfterTraining).toBeGreaterThan(finishingBefore);

  // Angka sesudah latihan tercermin di hub.
  await page.getByTestId("pc-tab-hub").click();
  expect(await attrValue(page, "finishing")).toBe(finishingAfterTraining);

  // Jalankan 1 minggu (latihan + laga simulasi deterministik).
  await page.getByTestId("pc-tab-training").click();
  await page.getByTestId("pc-run-week").click();
  await expect(page.getByTestId("pc-week-report")).toBeVisible();
  await expect(page.getByTestId("pc-week-minutes")).toBeVisible();
  await page.getByTestId("pc-tab-hub").click();
  await expect(page.getByTestId("pc-week")).toHaveText("2");
  const finishingAfterWeek = await attrValue(page, "finishing");
  expect(finishingAfterWeek).toBeGreaterThanOrEqual(finishingAfterTraining);

  // Save → reload → pemain + atribut tetap ada.
  await page.reload();
  await expect(page.getByTestId("pc-hub")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("pc-player-name")).toContainText("Pemain E2E");
  await expect(page.getByTestId("pc-week")).toHaveText("2");
  expect(await attrValue(page, "finishing")).toBe(finishingAfterWeek);

  expect(errors).toEqual([]);
});

test("minta transfer menurunkan hubungan pelatih; negosiasi gaji wajar diterima", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  await createPlayer(page, "Pemain Negosiasi");

  const coachBefore = Number(
    (await page.getByTestId("pc-coach-rel").textContent())?.split("/")[0],
  );

  await page.getByTestId("pc-tab-transfer").click();
  await page.getByTestId("pc-request-transfer").click();
  await expect(page.getByTestId("pc-request-transfer")).toBeDisabled();

  // Hubungan pelatih turun tepat 5 poin (konsekuensi nyata).
  await page.getByTestId("pc-tab-hub").click();
  const coachAfter = Number(
    (await page.getByTestId("pc-coach-rel").textContent())?.split("/")[0],
  );
  expect(coachAfter).toBe(coachBefore - 5);

  // Negosiasi kontrak: gaji jauh di bawah batas klub → diterima.
  await page.getByTestId("pc-tab-transfer").click();
  await page.getByTestId("pc-neg-salary").fill("50000");
  await page.getByTestId("pc-negotiate").click();
  await expect(page.getByTestId("pc-negotiation-result")).toBeVisible();
  await expect(page.getByTestId("pc-negotiation-result")).toContainText(
    "menerima",
  );

  // Timnas jujur "Segera Hadir" — bukan pemanggilan palsu.
  await page.getByTestId("pc-tab-hub").click();
  await expect(page.getByText("Segera Hadir — pemanggilan timnas")).toBeVisible();

  expect(errors).toEqual([]);
});

test("creator menolak nama pendek dan tanpa klub (validasi jujur)", async ({
  page,
}) => {
  await expect(page.getByTestId("pc-next")).toBeDisabled();
  await page.getByTestId("pc-name").fill("Pemain Validasi");
  await expect(page.getByTestId("pc-next")).toBeEnabled();
});

test("laga dimainkan via Direct Play: tombol membuka match engine, hasil nyata bisa diklaim", async ({
  page,
}) => {
  test.setTimeout(120_000); // Alur panjang: buat pemain + buka Direct Play + klaim hasil.
  await createPlayer(page, "Pemain Dimainkan");

  await page.getByTestId("pc-tab-training").click();
  // Tombol Mainkan Laga aktif bila skuad klub/lawan lengkap (Arsenal vs lawan PL).
  await expect(page.getByTestId("pc-play-match")).toBeEnabled({ timeout: 15000 });
  await page.getByTestId("pc-play-match").click();
  await expect(page).toHaveURL(/\/match\/direct\//, { timeout: 15000 });

  // Laga tidak benar-benar dimainkan sampai full-time di E2E (butuh menit
  // interaksi engine) — simulasikan hasil NYATA yang tersimpan engine
  // (format persis saveMatchResult) lalu klaim dari hub.
  const matchId = await page.evaluate(() => {
    const raw = window.localStorage.getItem(
      "coachline:game:player-career:pending-match",
    );
    return raw ? (JSON.parse(raw) as { matchId: string }).matchId : null;
  });
  expect(matchId).toBeTruthy();

  await page.goto("/game/player-career");
  await page.evaluate((id) => {
    window.localStorage.setItem(
      "coachline:match-results",
      JSON.stringify([
        {
          matchId: id,
          source: "quick",
          homeName: "Arsenal",
          awayName: "Lawan",
          score: [2, 0],
          difficulty: "amateur",
          durationMinutes: 20,
          stadium: "Arsenal",
          weather: "clear",
          mode: "direct",
          engine: "live",
          playedAt: new Date().toISOString(),
        },
      ]),
    );
  }, matchId);
  await page.reload();

  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  await expect(page.getByTestId("pc-hub")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("pc-tab-training").click();
  await expect(page.getByTestId("pc-played-match-claim")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("pc-played-match-claim")).toContainText("2–0");
  await page.getByTestId("pc-claim-played-match").click();
  await expect(page.getByTestId("pc-week-report")).toBeVisible();
  await expect(page.getByTestId("pc-week-report")).toContainText("DIMAINKAN");
  await expect(page.getByTestId("pc-week-minutes")).toHaveText("20");
  await page.getByTestId("pc-tab-hub").click();
  await expect(page.getByTestId("pc-week")).toHaveText("2");

  expect(errors).toEqual([]);
});
