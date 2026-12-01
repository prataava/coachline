// COACHLINE — E2E Legends Collection + Classic Match (agen LEGENDS).
import { expect, test } from "@playwright/test";

test.describe("Legends Collection", () => {
  test("koleksi → filter kategori → detail legenda", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console: ${m.text()}`);
    });

    await page.goto("/game/legends");
    await page.waitForSelector("html[data-legends-hydrated='1']");
    await expect(page.getByTestId("legends-page")).toBeVisible();
    await expect(page.getByTestId("legend-count")).toContainText("legenda ditemukan");

    // Filter Ballon d'Or, lalu buka detail Messi.
    await page.getByTestId("legend-category-filter").click();
    await page.getByRole("option", { name: "Ballon d'Or Winners" }).click();
    await expect(page.getByTestId("legend-card-messi")).toBeVisible();
    await page.getByTestId("legend-card-messi").click();
    const detail = page.getByTestId("legend-detail");
    await expect(detail).toContainText("Lionel Messi");
    await expect(detail).toContainText("Ballon d'Or");
    await expect(detail).toContainText("estimasi game");

    // Cari "pele" (tanpa aksen) harus menemukan Pelé.
    await page.getByTestId("legend-category-filter").click();
    await page.getByRole("option", { name: "Semua kategori" }).click();
    await page.getByTestId("legend-search").fill("pele");
    await expect(page.getByTestId("legend-card-pele")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("skuad historis → detail skuad + XI", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console: ${m.text()}`);
    });

    await page.goto("/game/legends");
    await page.waitForSelector("html[data-legends-hydrated='1']");
    await page.getByTestId("tab-squads").click();
    await page.getByTestId("squad-card-man-utd-1998-99").click();
    const detail = page.getByTestId("squad-detail");
    await expect(detail).toContainText("Manchester United 1998/99");
    await expect(detail).toContainText("Alex Ferguson");
    await expect(detail).toContainText("David Beckham");
    await expect(detail).toContainText("Starting XI");
    expect(errors).toEqual([]);
  });

  test("Classic Match: skuad historis vs skuad historis sampai kickoff", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console: ${m.text()}`);
    });

    await page.goto("/game/legends");
    await page.waitForSelector("html[data-legends-hydrated='1']");
    await page.getByTestId("tab-classic").click();
    await expect(page.getByTestId("classic-setup")).toBeVisible();
    await page.getByTestId("start-classic").click();

    const arena = page.getByTestId("classic-arena");
    await expect(arena).toBeVisible();
    await expect(page.getByTestId("arena-home-name")).toContainText("Manchester United");
    await expect(page.getByTestId("arena-away-name")).toContainText("Arsenal");

    // Kickoff: tekan Mulai, jam pertandingan harus berjalan.
    await page.getByTestId("arena-start").click();
    await expect.poll(
      async () => page.getByTestId("arena-clock").innerText(),
      { timeout: 15000 },
    ).not.toContain("00:00");
    await expect(page.getByTestId("arena-pitch")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Classic Match via match shell: nama legenda benar di prematch + laga berjalan", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console: ${m.text()}`);
    });

    await page.goto("/game/legends");
    await page.waitForSelector("html[data-legends-hydrated='1']");
    await page.getByTestId("tab-classic").click();
    await expect(page.getByTestId("classic-setup")).toBeVisible();
    // Man Utd 1998/99 (kandang) vs Arsenal Invincibles 2003/04 (tandang).
    await page.getByTestId("start-classic-shell").click();

    // Mendarat di match shell utama (/match/m-...) — prematch Coach Mode.
    await expect(page).toHaveURL(/\/match\/m-/, { timeout: 15000 });
    const prematch = page.getByTestId("prematch-screen");
    await expect(prematch).toBeVisible({ timeout: 30000 });
    // Nama LEGENDA yang benar — bukan pemain sintetis bernama ID
    // (mis. "leg-beckham" / "hist-...") — membuktikan match shell
    // memakai `players` eksplisit dari buildClassicMatchConfig.
    await expect(prematch).toContainText("David Beckham");
    await expect(prematch).not.toContainText("leg-");
    await expect(prematch).not.toContainText("hist-");

    // Mulai laga: jam pertandingan harus berjalan.
    await expect(page.getByTestId("prematch-start")).toBeEnabled({ timeout: 30000 });
    await page.getByTestId("prematch-start").click();
    await expect.poll(
      async () => page.getByTestId("match-clock").innerText(),
      { timeout: 30000 },
    ).not.toContain("00:00");
    await expect(page.getByTestId("match-score")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
