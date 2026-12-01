// COACHLINE Phase 3 — E2E Manager Career (wizard 13 langkah → hub → inbox → save/reload).
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/game/career");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

test("wizard 13 langkah → hub → inbox interaktif mengubah state → reload tetap tersimpan", async ({ page }) => {
  // Alur 13 langkah + hub + inbox + reload: 38,4 dtk di server hangat
  // (V3) vs budget default 30 dtk — anggaran 300 dtk mengikuti preseden
  // Draft Arena / game-online yang alurnya sama panjang.
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  // 1 — Tipe Karier
  await expect(page.getByTestId("career-type-club")).toBeVisible();
  await page.getByTestId("career-type-club").click();
  await page.getByTestId("wizard-next").click();

  // 2 — Gender / Tim
  await page.getByTestId("manager-gender-Pria").click();
  await page.getByTestId("team-type-mens").click();
  await page.getByTestId("wizard-next").click();

  // 3 — Negara
  await page.getByTestId("nation-Inggris").click();
  await page.getByTestId("wizard-next").click();

  // 4 — Liga
  await page.getByTestId("league-premier-league").click();
  await page.getByTestId("wizard-next").click();

  // 5 — Klub (data nyata)
  await page.getByTestId("club-premier-league:arsenal").click();
  await expect(page.getByTestId("club-premier-league:arsenal")).toBeVisible();
  await page.getByTestId("wizard-next").click();

  // 6 — Dunia Game (default)
  await page.getByTestId("wizard-next").click();

  // 7 — Profil Manajer (avatar 3D realistis ikut dirender)
  await page.getByTestId("manager-name").fill("Pelatih E2E");
  await page.getByTestId("wizard-next").click();

  // 8 — Gaya Melatih (default)
  await page.getByTestId("wizard-next").click();

  // 9 — Kesulitan
  await page.getByTestId("difficulty-normal").click();
  await page.getByTestId("wizard-next").click();

  // 10 — Keuangan (default)
  await page.getByTestId("wizard-next").click();

  // 11 — Opsi Lain (default)
  await page.getByTestId("wizard-next").click();

  // 12 — Ringkasan
  await expect(page.getByText("Arsenal").first()).toBeVisible();
  await expect(page.getByText("Pelatih E2E").first()).toBeVisible();
  await page.getByTestId("wizard-next").click();

  // 13 — Mulai Karier (slot 1)
  await page.getByTestId("slot-1").click();
  await page.getByTestId("start-career").click();

  // Hub tampil
  await expect(page.getByTestId("career-hub")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("hub-club-name")).toHaveText("Arsenal");
  await expect(page.getByTestId("hub-manager-name")).toHaveText("Pelatih E2E");
  await expect(page.getByTestId("hub-league-position")).toBeVisible();

  // Inbox: baca angka SEBELUM memilih respons (masih di Home).
  const moraleBefore = Number(
    (await page.getByTestId("hub-squad-morale").textContent())?.split("/")[0],
  );
  const boardBefore = Number(
    (await page.getByTestId("hub-board-confidence").textContent())?.split("/")[0],
  );

  await page.getByTestId("hub-nav-Inbox").click();
  await expect(page.getByTestId("inbox-panel")).toBeVisible();

  // Pilih berita pemain (minta menit bermain) lalu janji menit bermain:
  // efek nyata +5 moral, −2 board.
  const playerItem = page.locator('[data-testid^="inbox-item-"]', {
    hasText: "meminta menit bermain",
  }).first();
  await playerItem.click();
  await page.getByTestId("inbox-choice-promise").click();

  // Kembali ke Home untuk membaca angka SESUDAH.
  await page.getByTestId("hub-nav-Home").click();
  const moraleAfter = Number(
    (await page.getByTestId("hub-squad-morale").textContent())?.split("/")[0],
  );
  const boardAfter = Number(
    (await page.getByTestId("hub-board-confidence").textContent())?.split("/")[0],
  );
  expect(moraleAfter).toBe(moraleBefore + 5);
  expect(boardAfter).toBe(boardBefore - 2);

  // Efek moral ke performa skuad ikut berubah (OVR efektif tampil di Home).
  await page.getByTestId("hub-nav-Home").click();
  await expect(page.getByTestId("hub-morale-effect")).toContainText("OVR efektif");

  // Continue memajukan tanggal + menambah berita inbox.
  const dateBefore = await page.getByTestId("hub-date").textContent();
  await page.getByTestId("hub-continue").click();
  const dateAfter = await page.getByTestId("hub-date").textContent();
  expect(dateAfter).not.toBe(dateBefore);

  // Save → reload → career tetap ada, tidak ada data hilang.
  await page.reload();
  await expect(page.getByTestId("career-hub")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("hub-club-name")).toHaveText("Arsenal");
  await expect(page.getByTestId("hub-manager-name")).toHaveText("Pelatih E2E");
  const moraleReload = Number(
    (await page.getByTestId("hub-squad-morale").textContent())?.split("/")[0],
  );
  expect(moraleReload).toBe(moraleAfter);
  await expect(page.getByTestId("hub-date")).toHaveText(dateAfter!);

  expect(errors).toEqual([]);
});

test("tipe karier tanpa data diblokir jujur (Women's + International)", async ({ page }) => {
  await page.getByTestId("career-type-womens").click();
  await expect(page.getByText(/Data liga wanita belum tersedia/i).first()).toBeVisible();
  await expect(page.getByTestId("wizard-next")).toBeDisabled();

  await page.getByTestId("career-type-international").click();
  await expect(page.getByText(/Data tim nasional lengkap belum tersedia/i).first()).toBeVisible();
  await expect(page.getByTestId("wizard-next")).toBeDisabled();
});
