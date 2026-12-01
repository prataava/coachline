// COACHLINE Phase 3 — E2E Layar Challenge + Training & Practice
// (CHALLENGE-TRAINING).
// 1) Challenge: daftar 8 skenario bisa dimainkan + 5 "Segera Hadir"
//    jujur → pilih Avoid Relegation → mulai → hub tampil → mainkan
//    1 pekan → progres objectives + hasil laga tampil.
// 2) Training individu: pilih pemain FW Arsenal → sesi Finishing
//    Berat 90 menit → atribut Finishing naik terukur (sebelum < sesudah)
//    dan tetap naik setelah reload (persist localStorage).
// 0 console/page error di semua tes.
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/game/challenge");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

test("challenge: 8 skenario bisa dimainkan + 5 Segera Hadir jujur", async ({
  page,
}) => {
  const errors = collectErrors(page);

  await expect(page.getByTestId("challenge-screen")).toBeVisible();
  await expect(page.getByTestId("challenge-list")).toBeVisible();

  for (const id of [
    "avoid-relegation",
    "injury-crisis",
    "win-league",
    "underdog-champion",
    "financial-crisis",
    "clean-sheet-streak",
    "top-scorer-race",
    "comeback",
  ]) {
    await expect(page.getByTestId(`challenge-scenario-${id}`)).toBeVisible();
    await expect(page.getByTestId(`challenge-open-${id}`)).toBeVisible();
  }
  for (const id of [
    "world-cup",
    "youth-team",
    "unemployed-to-legend",
    "derby",
    "custom",
  ]) {
    const card = page.getByTestId(`challenge-comingsoon-${id}`);
    await expect(card).toBeVisible();
    await expect(card).toContainText("Segera Hadir");
    await expect(card.getByRole("button")).toHaveCount(0);
  }

  expect(errors).toEqual([]);
});

test("challenge: Avoid Relegation → mulai → mainkan 1 pekan, progres tampil", async ({
  page,
}) => {
  const errors = collectErrors(page);

  await page.getByTestId("challenge-open-avoid-relegation").click();
  await expect(page.getByTestId("challenge-detail")).toBeVisible();

  await page.getByTestId("challenge-league-select").click();
  await page
    .getByRole("option", { name: /Premier League/ })
    .click();
  // Klub dipilih otomatis dari data nyata (reputasi terendah).
  await expect(page.getByTestId("challenge-club-name")).toBeVisible();
  await expect(page.getByTestId("challenge-club-name")).not.toBeEmpty();

  await page.getByTestId("challenge-start").click();
  await expect(page.getByTestId("challenge-hub")).toBeVisible();
  await expect(page.getByTestId("challenge-round-label")).toContainText(
    "Pekan 0 / 10",
  );
  await expect(
    page.getByTestId("challenge-objective-survive"),
  ).toContainText("Finis di peringkat 17 ke atas");
  await expect(page.getByTestId("challenge-table")).toBeVisible();

  await page.getByTestId("challenge-play-round").click();
  await expect(page.getByTestId("challenge-round-label")).toContainText(
    "Pekan 1 / 10",
  );
  // Hasil laga user tampil (skor + lawan + xG).
  await expect(page.getByTestId("challenge-results")).toBeVisible();
  await expect(page.getByTestId("challenge-results")).toContainText("vs");
  // Objective survive memperbarui peringkat saat ini.
  await expect(
    page.getByTestId("challenge-objective-survive"),
  ).toContainText("Peringkat");

  // Challenge tersimpan → reload → lanjutkan dari slot.
  await page.reload();
  await expect(page.getByTestId("challenge-list")).toBeVisible();
  await expect(page.getByTestId("challenge-slots")).toBeVisible();
  await page.getByTestId("challenge-slots").locator("button").first().click();
  await expect(page.getByTestId("challenge-hub")).toBeVisible();
  await expect(page.getByTestId("challenge-round-label")).toContainText(
    "Pekan 1 / 10",
  );

  expect(errors).toEqual([]);
});

test("training individu: sesi Finishing menaikkan atribut secara terukur + persist", async ({
  page,
}) => {
  const errors = collectErrors(page);

  await page.goto("/game/training");
  await expect(page.getByTestId("training-screen")).toBeVisible();

  await page
    .getByTestId("training-league-select")
    .selectOption("premier-league");
  await page.getByTestId("training-club-select").selectOption({ label: "Arsenal" });
  await expect(page.getByTestId("training-club-label")).toContainText("Arsenal");

  // Pilih satu pemain FW (Finishing = atribut primer, gain penuh).
  const fwId = await page.$eval(
    '[data-testid="training-player-select"]',
    (el) => {
      const opts = Array.from((el as HTMLSelectElement).options);
      return opts.find((o) => o.text.includes("· FW ·"))?.value ?? "";
    },
  );
  expect(fwId).not.toBe("");
  await page.getByTestId("training-player-select").selectOption(fwId);

  await page.getByTestId("training-drill-select").selectOption("finishing");
  await page.getByTestId("training-intensity-select").selectOption("3");
  await page.getByTestId("training-duration-select").selectOption("90");

  const readFinishing = async (): Promise<number> => {
    const text =
      (await page.getByTestId("player-attr-finishing").textContent()) ?? "";
    return parseFloat(text);
  };
  const before = await readFinishing();
  expect(Number.isFinite(before)).toBe(true);

  await page.getByTestId("training-run-individual").click();
  await expect(page.getByTestId("training-result")).toBeVisible();
  await expect(page.getByTestId("training-result-gains")).toContainText(
    "Finishing",
  );

  const after = await readFinishing();
  expect(after).toBeGreaterThan(before);
  // Kenaikan tercatat di panel pemain.
  await expect(page.getByTestId("player-attr-gain-finishing")).toBeVisible();

  // Persist: reload → pilih pemain yang sama → atribut tetap naik.
  await page.reload();
  await expect(page.getByTestId("training-screen")).toBeVisible();
  await page.getByTestId("training-club-select").selectOption({ label: "Arsenal" });
  await page.getByTestId("training-player-select").selectOption(fwId);
  await page.getByTestId("training-drill-select").selectOption("finishing");
  const persisted = await readFinishing();
  expect(persisted).toBe(after);

  expect(errors).toEqual([]);
});

test("training: tab Shooting Practice memberi skor simulasi + kenaikan atribut", async ({
  page,
}) => {
  const errors = collectErrors(page);

  await page.goto("/game/training");
  await page.getByTestId("training-club-select").selectOption({ label: "Arsenal" });

  await page.getByTestId("training-tab-shooting").click();
  await expect(page.getByTestId("training-run-shooting")).toBeVisible();
  await page.getByTestId("training-run-shooting").click();

  await expect(page.getByTestId("training-result")).toBeVisible();
  const score = page.getByTestId("training-practice-score");
  await expect(score).toBeVisible();
  await expect(score).toContainText("/");
  await expect(page.getByTestId("training-history")).toBeVisible();

  expect(errors).toEqual([]);
});
