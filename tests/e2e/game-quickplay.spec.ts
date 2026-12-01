// COACHLINE Phase 3 — E2E Quick Play + Watch Match (QUICKPLAY-WATCH).
// /game/quickplay → pilih mode → 2 klub nyata → opsi → line-up (12
// formasi) → START MATCH ke match shell Phase 2 (engine live) →
// full-time → hasil tersimpan → /analysis/match/[id] tampil statistik
// (bukan score-only) → /game/watch: daftar laga → replay / highlights /
// tactical / statistik / rating pemain dari data tersimpan.
// Tanpa laga tersimpan, Watch Match menampilkan state kosong yang jujur.
import { expect, test, type Page } from "@playwright/test";

function errorWatchers(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  return { consoleErrors, pageErrors };
}

function assertNoErrors(
  watchers: ReturnType<typeof errorWatchers>,
) {
  expect(watchers.pageErrors, "tidak ada pageerror").toEqual([]);
  expect(watchers.consoleErrors, "tidak ada console error").toEqual([]);
}

/**
 * Klik tombol mode sampai benar-benar terpilih (aria-pressed=true).
 * Perlu retry: klik yang mendarat SEBELUM hydration React selesai hilang
 * tanpa jejak (tidak ada handler terpasang) — di VM bersama yang lambat
 * ini nyata terjadi (test direct/shootout gagal karena klik shootout
 * hilang, mode tetap friendly). Ulangi sampai state berubah.
 */
async function clickMode(page: Page, modeTestId: string) {
  const btn = page.getByTestId(modeTestId);
  for (let attempt = 0; attempt < 6; attempt++) {
    await btn.click();
    try {
      await expect(btn).toHaveAttribute("aria-pressed", "true", {
        timeout: 2_000,
      });
      return;
    } catch {
      // Klik hilang sebelum hydration — ulangi.
    }
  }
  await expect(btn).toHaveAttribute("aria-pressed", "true");
}

/**
 * Klik "Lanjut →" sampai langkah berikutnya tampil (judul langkah).
 * Alasan sama dengan clickMode: klik pre-hydration hilang tanpa jejak.
 */
async function clickNext(page: Page, nextStepHeading: string) {
  for (let attempt = 0; attempt < 6; attempt++) {
    await page.getByTestId("qp-next").click();
    try {
      await expect(
        page.getByRole("heading", { name: nextStepHeading }),
      ).toBeVisible({ timeout: 2_000 });
      return;
    } catch {
      // Klik hilang sebelum hydration — ulangi.
    }
  }
  await expect(
    page.getByRole("heading", { name: nextStepHeading }),
  ).toBeVisible();
}

/** Setup Quick Play sampai ringkasan (mode sudah dipilih di langkah 1). */
async function setupQuickPlay(
  page: Page,
  modeTestId: string,
) {
  await page.goto("/game/quickplay");
  await expect(
    page.getByRole("heading", { name: "Quick Play" }),
  ).toBeVisible();
  await expect(page.getByTestId("quickplay-screen")).toBeVisible();
  await clickMode(page, modeTestId);
  await clickNext(page, "Langkah 2 — Pilih tim kandang");

  await page.getByTestId("club-search-home").fill("Arsenal");
  await page
    .getByTestId("club-option-home-premier-league:arsenal")
    .click();
  await expect(page.getByText("Terpilih: Arsenal")).toBeVisible();
  await clickNext(page, "Langkah 3 — Pilih tim tandang");

  await page.getByTestId("club-search-away").fill("Liverpool");
  await page
    .getByTestId("club-option-away-premier-league:liverpool")
    .click();
  await expect(page.getByText("Terpilih: Liverpool")).toBeVisible();
  await clickNext(page, "Langkah 4 — Opsi laga");

  // Stadion terisi otomatis dari kandang; durasi demo 2 × 5 menit.
  await page.getByRole("button", { name: /2 × 5 menit/ }).click();
  await clickNext(page, "Langkah 5 — Atur line-up");
}

/** Dari ringkasan: line-up auto 11/11 → START MATCH → URL match shell. */
async function startFromSummary(page: Page) {
  await expect(page.getByText("Starting XI: 11/11")).toBeVisible();
  // 12 formasi tersedia di pemilih formasi (GameSelect).
  await page.getByTestId("qp-formation").click();
  await expect(
    page.locator(".gk-select-list [role='option']"),
  ).toHaveCount(12);
  await page.keyboard.press("Escape");
  await clickNext(page, "Langkah 6 — Siap bertanding"); // → ringkasan
  await expect(page.getByText("Arsenal vs Liverpool")).toBeVisible();
  await page.getByTestId("qp-start").click();
}

/**
 * Jalankan laga coach mode di match shell sampai full-time.
 * Mengembalikan matchId dari URL.
 */
async function playToFullTime(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/match\/m-/);
  await expect(page.getByTestId("engine-pending")).toHaveCount(0);
  await expect(page.getByTestId("prematch-screen")).toBeVisible();
  await page.getByTestId("prematch-start").click();
  await expect(page.getByTestId("match-score")).toHaveText("0 – 0");
  await expect(page.getByTestId("pitch-canvas")).toBeVisible();
  await expect(page.getByTestId("match-clock")).not.toHaveText("00:00", {
    timeout: 10_000,
  });

  // Percepat ke 4x. Di half-time, modal team talk (Coach Mode) menahan
  // laga — lewati tanpa team talk; bila laga sudah full-time duluan,
  // langsung lanjut.
  await page.getByRole("button", { name: "4x", exact: true }).click();
  const talk = page.getByTestId("team-talk-modal");
  const fullTime = page.getByText("Full-time", { exact: false }).first();
  await expect(talk.or(fullTime)).toBeVisible({ timeout: 120_000 });
  if (await talk.isVisible()) {
    await page.getByTestId("team-talk-skip").click();
  }
  await expect(fullTime).toBeVisible({ timeout: 180_000 });
  await expect(
    page.getByText("satu matchId = satu hasil"),
  ).toBeVisible();

  const matchId = page.url().split("/match/")[1];
  const stored = await page.evaluate(() =>
    localStorage.getItem("coachline:match-results"),
  );
  expect(stored, "hasil harus tersimpan").not.toBeNull();
  const results = JSON.parse(stored as string) as {
    matchId: string;
    homeName: string;
    awayName: string;
    engine: string;
  }[];
  const mine = results.find((r) => r.matchId === matchId);
  expect(mine, "hasil match ini harus ada").toBeDefined();
  expect(mine?.homeName).toBe("Arsenal");
  expect(mine?.awayName).toBe("Liverpool");
  expect(mine?.engine).toBe("live");
  return matchId;
}

test("quick play: friendly match sampai full-time + analisis tampil statistik", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const watchers = errorWatchers(page);

  await setupQuickPlay(page, "qp-mode-friendly");
  await startFromSummary(page);
  const matchId = await playToFullTime(page);

  // Laporan analisis: statistik lengkap (bukan score-only).
  // Halaman analisis Wave B bertab — tiap seksi hanya dirender di
  // tabnya: Ringkasan (timeline), Stats (analysis-stats), Ratings.
  await page.goto(`/analysis/match/${matchId}`);
  await expect(page.getByTestId("analysis-tabs")).toBeVisible({
    timeout: 180_000,
  });
  // Tab Ringkasan (default): timeline gol hanya dirender bila ada gol
  // (halaman analisis Phase 2, read-only): laga 0–0 menampilkan pesan
  // "Tidak ada gol" sebagai gantinya.
  await expect(
    page
      .getByTestId("analysis-timeline")
      .or(page.getByText("Tidak ada gol di pertandingan ini.")),
  ).toBeVisible();
  // Tab Stats: analysis-stats hanya dirender saat tab === "stats"
  // (default tab = "ringkasan").
  await page.getByTestId("analysis-tabs-stats").click();
  await expect(page.getByTestId("analysis-stats")).toBeVisible({
    timeout: 180_000,
  });
  await expect(page.getByTestId("analysis-source")).not.toContainText(
    "hanya skor tersimpan",
  );
  // Tab Ratings: rating pemain hanya dirender di tab Ratings.
  await page.getByTestId("analysis-tabs-ratings").click();
  await expect(page.getByTestId("analysis-ratings")).toBeVisible();

  assertNoErrors(watchers);
});

test("quick play: direct play routing ke /match/direct + shootout jujur", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const watchers = errorWatchers(page);

  // Shootout: catatan jujur tampil — adu penalti mandiri belum ada di
  // engine; mode ini = laga singkat knockout.
  await page.goto("/game/quickplay");
  await expect(
    page.getByRole("heading", { name: "Quick Play" }),
  ).toBeVisible();
  await clickMode(page, "qp-mode-shootout");
  await expect(page.getByTestId("qp-shootout-note")).toBeVisible();
  await expect(
    page.getByTestId("qp-mode-shootout"),
  ).toContainText("Knockout");

  // Direct Play: START MATCH mengarah ke match shell direct.
  await clickMode(page, "qp-mode-direct");
  await expect(page.getByTestId("qp-shootout-note")).toHaveCount(0);
  await clickNext(page, "Langkah 2 — Pilih tim kandang");
  await page.getByTestId("club-search-home").fill("Arsenal");
  await page
    .getByTestId("club-option-home-premier-league:arsenal")
    .click();
  await clickNext(page, "Langkah 3 — Pilih tim tandang");
  await page.getByTestId("club-search-away").fill("Liverpool");
  await page
    .getByTestId("club-option-away-premier-league:liverpool")
    .click();
  await clickNext(page, "Langkah 4 — Opsi laga");
  await page.getByRole("button", { name: /2 × 5 menit/ }).click();
  await clickNext(page, "Langkah 5 — Atur line-up");
  await expect(page.getByText("Starting XI: 11/11")).toBeVisible();
  await clickNext(page, "Langkah 6 — Siap bertanding");
  await expect(page.getByText("Arsenal vs Liverpool")).toBeVisible();
  await page.getByTestId("qp-start").click();
  await expect(page).toHaveURL(/\/match\/direct\/m-/);
  // Halaman Direct Play Phase 2 TIDAK punya prematch-screen seperti
  // Coach Mode (read-only): ia langsung me-render match root dengan
  // fase "Pra-pertandingan" + skor 0 – 0. Aserti testid direct yang ada.
  await expect(page.getByTestId("direct-match-root")).toBeVisible();
  await expect(page.getByTestId("direct-score")).toHaveText("0 – 0");
  // Label fase "Pra-pertandingan" bersifat sementara — Direct Play
  // auto-start tanpa gerbang prematch, fase cepat berubah ke "Berlangsung".
  // Sebagai gantinya: pemain yang dikendalikan tampil (engine live jalan).
  await expect(page.getByTestId("direct-active-player")).toBeVisible();
  await expect(page.getByTestId("direct-clock")).toBeVisible();

  assertNoErrors(watchers);
});

test("watch match: daftar laga → replay/highlights/statistik/pemain tampil", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const watchers = errorWatchers(page);

  // Mainkan satu laga dulu lewat Quick Play agar ada data tersimpan.
  await setupQuickPlay(page, "qp-mode-friendly");
  await startFromSummary(page);
  const matchId = await playToFullTime(page);

  await page.goto("/game/watch");
  await expect(
    page.getByRole("heading", { name: "Watch Match" }),
  ).toBeVisible();
  await expect(page.getByTestId("watch-screen")).toBeVisible();
  const item = page.getByTestId(`watch-match-${matchId}`);
  await expect(item).toBeVisible();
  await expect(item).toContainText("Arsenal");
  await expect(item).toContainText("Liverpool");
  await item.click();

  // Replay deterministik direkonstruksi + skor diverifikasi; detail tampil.
  await expect(page.getByTestId("watch-detail")).toBeVisible({
    timeout: 180_000,
  });
  await expect(page.getByTestId("watch-title")).toContainText("Arsenal");
  await expect(page.getByTestId("watch-source")).toBeVisible();
  await expect(page.getByTestId("watch-score-only")).toHaveCount(0);

  // Tab Replay: scrub ke full-time, skor akhir tampil.
  await expect(page.getByTestId("watch-replay")).toBeVisible();
  await page.getByTestId("watch-minute").fill("10");
  // Label scrub ("Menit 10 — skor …") — bukan getByText("Menit 10") yang
  // ambigu: paragraf "Timeline event sampai menit 10" juga mengandungnya.
  await expect(page.getByTestId("watch-minute-label")).toContainText(
    "Menit 10",
  );

  // Tab Highlights: gol/timeline tampil (atau pesan jujur bila tanpa gol).
  await page.getByTestId("watch-tab-highlights").click();
  await expect(page.getByTestId("watch-highlights")).toBeVisible();
  await expect(page.getByText("Timeline Gol")).toBeVisible();

  // Tab Tactical: formasi + zona aksi + heatmap.
  await page.getByTestId("watch-tab-tactical").click();
  await expect(page.getByTestId("watch-tactical")).toBeVisible();
  await expect(page.getByText("Zona Aksi (perkiraan)")).toBeVisible();
  await expect(page.getByText("Heatmap (perkiraan)")).toBeVisible();

  // Tab Statistik: tabel statistik tampil.
  // "Penguasaan bola" muncul dua kali di tab ini (label VsBar
  // .wt-vs-label + sel <td> tabel) — sasar label VsBar-nya.
  await page.getByTestId("watch-tab-stats").click();
  await expect(page.getByTestId("watch-stats")).toBeVisible();
  await expect(
    page
      .getByTestId("watch-stats")
      .locator(".wt-vs-label", { hasText: "Penguasaan bola" }),
  ).toBeVisible();

  // Tab Player Performance: tabel rating tampil.
  await page.getByTestId("watch-tab-players").click();
  await expect(page.getByTestId("watch-players")).toBeVisible();
  await expect(page.getByText("Rating", { exact: true })).toBeVisible();

  assertNoErrors(watchers);
});

test("watch match: tanpa laga tersimpan = state kosong jujur", async ({
  page,
}) => {
  const watchers = errorWatchers(page);

  await page.goto("/game/watch");
  await expect(
    page.getByRole("heading", { name: "Watch Match" }),
  ).toBeVisible();
  await expect(page.getByTestId("watch-empty")).toBeVisible();
  await expect(
    page.getByText("Belum ada pertandingan tersimpan."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Buka Quick Play/ }),
  ).toBeVisible();
  await expect(page.getByTestId("watch-no-selection")).toBeVisible();

  assertNoErrors(watchers);
});
