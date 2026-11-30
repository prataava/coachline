// COACHLINE — E2E integrasi AI lawan + stadion 3D (Gelombang 3, INTEGRASI-B).
//
// Coach Mode: filosofi lawan terisi dari getPhilosophy (Liverpool =
// High Pressing, riset) -> chip "Lawan mengubah pendekatan" muncul saat
// lawan beradaptasi (team talk half-time / interval) -> toggle 3D
// merender stadion tanpa pageerror -> panel pelatih tetap berfungsi di
// mode 3D -> kembali ke 2D -> full-time, hasil tersimpan sekali.
// Direct Play: alur sama (seed konfigurasi sintetis, durasi 2 menit,
// kecepatan 8x) + toggle 3D.
//
// Memerlukan server produksi di E2E_BASE_URL (playwright.config.ts).
import { expect, test, type Page } from "@playwright/test";

async function createCoachMatch(page: Page): Promise<string> {
  await page.goto("/play");
  await expect(
    page.getByRole("heading", { name: "Play Center" }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Quick Match/ }).first().click();
  await expect(
    page.getByRole("heading", { name: "Quick Match" }),
  ).toBeVisible();
  await page.getByTestId("club-search-home").fill("Arsenal");
  await page
    .getByTestId("club-option-home-premier-league:arsenal")
    .click();
  await page.getByTestId("next-step").click();
  await page.getByTestId("club-search-away").fill("Liverpool");
  await page
    .getByTestId("club-option-away-premier-league:liverpool")
    .click();
  await page.getByTestId("next-step").click();
  await page.getByTestId("next-step").click(); // → cuaca
  await page.getByTestId("next-step").click(); // → durasi
  await page.getByRole("button", { name: "2 × 5 menit" }).click();
  await page.getByTestId("next-step").click(); // → kesulitan
  await page.getByTestId("next-step").click(); // → mode
  await page.getByTestId("next-step").click(); // → line-up
  await expect(page.getByText("Starting XI: 11/11")).toBeVisible();
  await page.getByTestId("next-step").click();
  await expect(page.getByText("Arsenal vs Liverpool")).toBeVisible();
  await page.getByTestId("start-match").click();
  await expect(page).toHaveURL(/\/match\/m-/, { timeout: 60_000 });
  return page.url().split("/match/")[1];
}

/** Seed konfigurasi Direct Play sintetis langsung ke localStorage. */
async function seedDirectConfig(page: Page): Promise<string> {
  const matchId = `m-intb-e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const tactics = {
    formation: "4-4-2",
    mentality: "balanced",
    tempo: 0.5,
    width: 0.5,
    passingDirectness: 0.4,
    pressing: 0.5,
    defensiveLine: 0.5,
    lineOfEngagement: 0.5,
    tackling: "normal",
    offsideTrap: false,
    counterPress: false,
    counterAttack: false,
    gkJoinAttack: false,
    urgency: 0.5,
  };
  const team = (clubId: string, name: string) => ({
    clubId,
    name,
    lineup: Array.from({ length: 11 }, (_, i) => `${clubId}-p${i}`),
    bench: [],
    formation: "4-4-2",
  });
  const config = {
    home: team("premier-league:arsenal", "Arsenal"),
    away: team("premier-league:liverpool", "Liverpool"),
    tactics,
    awayTactics: tactics,
    difficulty: "professional",
    durationMinutes: 2,
    stadium: "Stadion Utama",
    weather: "clear",
    seed: 7,
    mode: "direct",
    source: "quick",
  };
  await page.goto("/play");
  await page.evaluate(([id, cfg]: [string, unknown]) => {
    localStorage.setItem(`coachline:match-config:${id}`, JSON.stringify(cfg));
  }, [matchId, config] as [string, unknown]);
  return matchId;
}

/**
 * Tutup modal team talk half-time bila sedang terbuka (klik "demanding").
 * Loop coach menahan laga di jeda babak sampai talk dipilih, jadi modal
 * yang terbuka memblokir klik apa pun di belakangnya (Pause/Lanjutkan)
 * dan membekukan jam di 05:00. Laga 10 menit di kecepatan 4x mencapai
 * jeda dengan cepat — modal bisa terbuka di luar jendela tunggu chip
 * (balapan timing bawaan: seed Quick Match acak tiap run).
 */
async function dismissHalftimeModalIfOpen(page: Page): Promise<void> {
  const modal = page.getByTestId("team-talk-modal");
  if ((await modal.count()) > 0 && (await modal.isVisible())) {
    await page
      .getByTestId("team-talk-demanding")
      .click()
      .catch(() => {});
  }
}

/**
 * Tunggu chip adaptasi lawan; sambil menunggu, tangani modal team talk
 * half-time bila muncul (loop coach menahan laga sampai talk dipilih).
 * Kembalikan teks chip yang terlihat (null bila tak kunjung muncul).
 */
async function waitForAdaptationChip(
  page: Page,
  timeoutMs: number,
): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const modal = page.getByTestId("team-talk-modal");
    if ((await modal.count()) > 0) {
      await page.getByTestId("team-talk-demanding").click().catch(() => {});
    }
    const chip = page.getByTestId("opponent-adaptation-chip");
    if ((await chip.count()) > 0 && (await chip.isVisible())) {
      return (await chip.textContent()) ?? "";
    }
    if (await page.getByText("Full-time", { exact: false }).first().isVisible().catch(() => false)) {
      return null;
    }
    await page.waitForTimeout(500);
  }
  return null;
}

test.describe("Integrasi AI lawan + stadion 3D", () => {
  test("coach match vs AI: filosofi lawan, chip adaptasi, toggle 3D, panel tetap jalan, full-time sekali", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.addInitScript(() => {
      window.localStorage.setItem("coachline:match-view", "2d");
    });

    await createCoachMatch(page);
    await expect(page.getByTestId("prematch-screen")).toBeVisible();
    await page.getByTestId("prematch-talk-passionate").click();
    await page.getByTestId("prematch-start").click();
    await expect(page.getByTestId("match-clock")).not.toHaveText("00:00");

    // 1. Filosofi lawan terisi dari getPhilosophy (Liverpool = riset).
    await expect(page.getByTestId("opponent-philosophy")).toContainText(
      "Lawan: High Pressing (riset)",
    );

    // 2. Chip adaptasi lawan muncul (team talk half-time / interval).
    await page.getByRole("button", { name: "4x", exact: true }).click();
    const chipText = await waitForAdaptationChip(page, 120_000);
    expect(
      chipText,
      "chip 'Lawan mengubah pendekatan' harus muncul selama laga",
    ).not.toBeNull();
    console.log(`coach: chip adaptasi terlihat: ${chipText}`);

    // 3. Pause agar laga tidak keburu full-time saat memeriksa 3D.
    // Modal half-time bisa sudah terbuka (balapan timing, lihat helper
    // di atas) — tutup dulu, kalau tidak klik Pause terhalang modal.
    await dismissHalftimeModalIfOpen(page);
    await page.getByRole("button", { name: "⏸ Pause" }).click();

    // 4. Toggle 3D: stadion merender tanpa pageerror.
    await page.getByTestId("view-3d").click();
    await page.waitForSelector('[data-testid="matchday-scene"] canvas', {
      timeout: 60_000,
    });
    const stats = await page.evaluate(() => window.__matchdayStats ?? null);
    expect(stats, "statistik renderer 3D harus tersedia").not.toBeNull();
    expect(stats!.drawCalls).toBeGreaterThan(0);
    expect(stats!.triangles).toBeGreaterThan(0);
    console.log(
      `coach 3D: drawCalls=${stats!.drawCalls} triangles=${stats!.triangles} crowd=${stats!.crowdCount} fps=${stats!.fps}`,
    );

    // 5. Panel pelatih tetap berfungsi di mode 3D (shout tercatat di log).
    await page.getByTestId("coach-tab-tweaks").click();
    await page.getByTestId("shout-demand-more").click();
    await expect(page.getByTestId("coach-log")).toContainText("Shout");

    // 6. Kembali ke 2D: kanvas top-down tampil lagi.
    await page.getByTestId("view-2d").click();
    await expect(page.getByTestId("pitch-canvas")).toBeVisible();

    // 7. Lanjutkan sampai full-time; hasil tersimpan sekali.
    // Modal half-time bisa terbuka setelah resume (jeda 05:00) — tutup
    // bila muncul, kalau tidak jam beku dan Full-time tak kunjung datang.
    // Modal juga bisa sudah terbuka SEBELUM klik Lanjutkan (menghalangi
    // klik itu sendiri), jadi tutup dulu.
    await dismissHalftimeModalIfOpen(page);
    await page.getByRole("button", { name: "▶ Lanjutkan" }).click();
    await expect
      .poll(
        async () => {
          await dismissHalftimeModalIfOpen(page);
          return page
            .getByText("Full-time", { exact: false })
            .first()
            .isVisible()
            .catch(() => false);
        },
        { timeout: 120_000 },
      )
      .toBe(true);
    await expect(page.getByText("satu matchId = satu hasil")).toBeVisible();

    expect(pageErrors, "tidak ada pageerror").toEqual([]);
    if (consoleErrors.length > 0) {
      console.log(`coach: console errors (${consoleErrors.length}):`, consoleErrors.slice(0, 5));
    }
  });

  test("direct match: chip adaptasi + toggle 3D berjalan sampai full-time", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));
    await page.addInitScript(() => {
      window.localStorage.setItem("coachline:match-view", "2d");
    });

    const matchId = await seedDirectConfig(page);
    await page.goto(`/match/direct/${matchId}`);
    await expect(page.getByTestId("direct-pitch-canvas")).toBeVisible();
    await expect(page.getByTestId("direct-clock")).not.toHaveText("00:00", {
      timeout: 15_000,
    });

    // 1. Filosofi lawan terisi juga di Direct Play.
    await expect(page.getByTestId("opponent-philosophy")).toContainText(
      "Lawan: High Pressing (riset)",
    );

    // 2. Chip adaptasi (half-time di menit 1 pada laga 2 menit).
    await page.getByRole("button", { name: "8x", exact: true }).click();
    const chipText = await waitForAdaptationChip(page, 90_000);
    expect(
      chipText,
      "chip 'Lawan mengubah pendekatan' harus muncul di Direct Play",
    ).not.toBeNull();
    console.log(`direct: chip adaptasi terlihat: ${chipText}`);

    // 3. Toggle 3D selagi laga berjalan (jangan pause dulu: overlay jeda
    // Direct Play menutupi seluruh layar dan memblokir klik tombol di
    // bawahnya — perilaku halaman yang sudah ada, bukan toggle 3D).
    await page.getByTestId("view-3d").click();
    await page.waitForSelector('[data-testid="matchday-scene"] canvas', {
      timeout: 60_000,
    });
    const stats = await page.evaluate(() => window.__matchdayStats ?? null);
    expect(stats, "statistik renderer 3D harus tersedia").not.toBeNull();
    expect(stats!.drawCalls).toBeGreaterThan(0);
    console.log(
      `direct 3D: drawCalls=${stats!.drawCalls} triangles=${stats!.triangles} fps=${stats!.fps}`,
    );

    // 4. Kembali ke 2D, lanjutkan sampai full-time; hasil tersimpan sekali.
    await page.getByTestId("view-2d").click();
    await expect(page.getByTestId("direct-pitch-canvas")).toBeVisible();
    await expect(
      page.getByText("Full-time", { exact: false }).first(),
    ).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText("satu matchId = satu hasil")).toBeVisible();

    expect(pageErrors, "tidak ada pageerror").toEqual([]);
  });
});
