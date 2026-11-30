// COACHLINE — E2E Coach Mode (Gelombang 2, agen COACH-MODE).
// Quick Match → Coach Mode → prematch (XI + team talk) → jalankan
// pertandingan → 1 shout + 1 tweak + 1 substitution → lewati half-time
// (team talk dipilih) → full-time → hasil tersimpan SEKALI.
// Durasi 2×5 menit + kecepatan 4x (pace dasar timeScale 10) membuat
// satu laga penuh selesai dalam ~30 detik nyata.
import { expect, test } from "@playwright/test";

test("coach mode: shout + tweak + substitution + half-time team talk sampai full-time", async ({
  page,
}) => {
  // Laga penuh + kompilasi rute pertama di dev bisa lambat.
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  // 1. Play Center → Quick Match (langkah sama seperti play-center.spec).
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

  // 2. Prematch: konfirmasi Starting XI + team talk, lalu mulai.
  await expect(page).toHaveURL(/\/match\/m-/);
  await expect(page.getByTestId("prematch-screen")).toBeVisible();
  await expect(page.getByText("Starting XI — Arsenal")).toBeVisible();
  await page.getByTestId("prematch-talk-passionate").click();
  await page.getByTestId("prematch-start").click();

  // 3. Pertandingan berjalan; touchline + panel pelatih tampil.
  await expect(page.getByTestId("match-clock")).not.toHaveText("00:00");
  await expect(page.getByTestId("touchline")).toBeVisible();
  await expect(page.getByTestId("coach-panel")).toBeVisible();

  // 4. Pause dulu agar tidak keburu half-time saat mengatur taktik
  // (aliran nyata: pelatih menjeda, memberi instruksi, lalu lanjut).
  await page.getByRole("button", { name: "⏸ Pause" }).click();

  // 5. Shout: Demand More → tercatat di log pelatih.
  await page.getByTestId("coach-tab-tweaks").click();
  await page.getByTestId("shout-demand-more").click();
  await expect(page.getByTestId("coach-log")).toContainText("Shout");

  // 6. Tweak: naikkan pressing → toggle aktif + tercatat.
  await page.getByTestId("tweak-pressing-up").click();
  await expect(page.getByTestId("tweak-pressing-up")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("coach-log")).toContainText(
    "Naikkan pressing",
  );

  // 7. Substitution: ganti 1 pemain dari tab Susunan.
  await page.getByTestId("coach-tab-lineup").click();
  await expect(page.getByTestId("subs-counter")).toHaveText(
    "Pergantian: 0/5",
  );
  // Pemain pertama di XI + pemain cadangan pertama (data-testid dinamis).
  const subOut = page.locator("[data-testid^='sub-out-']").first();
  await subOut.click();
  const subIn = page.locator("[data-testid^='sub-in-']").first();
  await subIn.click();
  await expect(page.getByTestId("subs-counter")).toHaveText(
    "Pergantian: 1/5",
  );
  await expect(page.getByTestId("coach-log")).toContainText("Pergantian");

  // 8. Lanjutkan di 4x; half-time: modal team talk muncul (loop ditahan),
  // pilih talk, laga berlanjut.
  await page.getByRole("button", { name: "▶ Lanjutkan" }).click();
  await page.getByRole("button", { name: "4x", exact: true }).click();
  // Jeda babak tiba ~6 detik nyata setelah lanjut (4x), tapi beri waktu
  // longgar untuk dev-mode / CPU berbagi (default expect hanya 5 detik).
  await expect(page.getByTestId("team-talk-modal")).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText("Team Talk — Jeda Babak")).toBeVisible();
  await page.getByTestId("team-talk-demanding").click();
  await expect(page.getByTestId("team-talk-modal")).toHaveCount(0);
  await expect(page.getByTestId("coach-log")).toContainText(
    "Team talk jeda babak",
  );

  // 9. Full-time: hasil tersimpan sekali. (Di dev-mode + CPU berbagi
  // dengan agen lain, tick simulasi bisa jauh lebih lambat dari jam
  // dinding — beri waktu longgar; di production build ini ~15 detik.)
  await expect(page.getByText("Full-time", { exact: false }).first()).toBeVisible({
    timeout: 180_000,
  });
  await expect(page.getByText("satu matchId = satu hasil")).toBeVisible();
  const matchId = page.url().split("/match/")[1];
  const stored = await page.evaluate(
    () => localStorage.getItem("coachline:match-results"),
  );
  expect(stored, "hasil harus tersimpan").not.toBeNull();
  const results = JSON.parse(stored as string) as { matchId: string }[];
  expect(
    results.filter((r) => r.matchId === matchId),
    "satu matchId = satu hasil",
  ).toHaveLength(1);

  // 9. Refresh: hasil tetap satu (tidak dobel).
  await page.reload();
  await expect(page.getByTestId("prematch-screen")).toBeVisible();
  const storedAfter = await page.evaluate(
    () => localStorage.getItem("coachline:match-results"),
  );
  const resultsAfter = JSON.parse(storedAfter as string) as {
    matchId: string;
  }[];
  expect(
    resultsAfter.filter((r) => r.matchId === matchId),
    "satu matchId = satu hasil, walau halaman di-refresh",
  ).toHaveLength(1);

  expect(pageErrors, "tidak ada pageerror").toEqual([]);
  expect(consoleErrors, "tidak ada console error").toEqual([]);
});
