// COACHLINE — E2E Play Center (Gelombang 1).
// /play → Quick Match → pilih 2 klub → atur line-up → START MATCH →
// halaman match menjalankan ENGINE LIVE: jam berjalan, skor/kejadian
// dari MatchState, full-time lalu hasil tersimpan (satu matchId =
// satu hasil). Durasi 2×5 menit + kecepatan 4x (pace dasar timeScale
// 10) membuat satu laga penuh selesai dalam ~15 detik nyata.
import { expect, test } from "@playwright/test";

test("play center: quick match sampai full-time di engine live", async ({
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

  // 1. Play Center
  await page.goto("/play");
  await expect(
    page.getByRole("heading", { name: "Play Center" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Quick Match/ })).toBeVisible();
  // Mode yang belum ada ditandai Segera Hadir, bukan diklaim berfungsi.
  await expect(page.getByText("Online Versus")).toBeVisible();
  await expect(page.getByText("Segera Hadir").first()).toBeVisible();

  // 2. Quick Match — langkah 1: tim kandang
  await page.getByRole("link", { name: /Quick Match/ }).first().click();
  await expect(
    page.getByRole("heading", { name: "Quick Match" }),
  ).toBeVisible();
  await page.getByTestId("club-search-home").fill("Arsenal");
  await page
    .getByTestId("club-option-home-premier-league:arsenal")
    .click();
  await expect(page.getByText("Terpilih: Arsenal")).toBeVisible();
  await page.getByTestId("next-step").click();

  // 3. Langkah 2: tim tandang
  await page.getByTestId("club-search-away").fill("Liverpool");
  await page
    .getByTestId("club-option-away-premier-league:liverpool")
    .click();
  await expect(page.getByText("Terpilih: Liverpool")).toBeVisible();
  await page.getByTestId("next-step").click();

  // 4. Langkah 3–4: stadion default, cuaca default
  await page.getByTestId("next-step").click(); // → cuaca
  await page.getByTestId("next-step").click(); // → durasi
  // Langkah 5: durasi demo 2×5 menit
  await page.getByRole("button", { name: "2 × 5 menit" }).click();
  await page.getByTestId("next-step").click(); // → kesulitan
  await page.getByTestId("next-step").click(); // → mode
  await page.getByTestId("next-step").click(); // → line-up

  // 5. Langkah 8: line-up terisi otomatis 11/11
  await expect(page.getByText("Starting XI: 11/11")).toBeVisible();
  await page.getByTestId("next-step").click();

  // 6. Langkah 9: ringkasan + START MATCH
  await expect(page.getByText("Arsenal vs Liverpool")).toBeVisible();
  await page.getByTestId("start-match").click();

  // 7. Match shell: prematch (konfirmasi XI + team talk) lalu engine live
  // berjalan (bukan state pending).
  await expect(page).toHaveURL(/\/match\/m-/);
  await expect(page.getByTestId("engine-pending")).toHaveCount(0);
  await expect(page.getByTestId("prematch-screen")).toBeVisible();
  await page.getByTestId("prematch-start").click();
  await expect(page.getByTestId("match-score")).toHaveText("0 – 0");
  await expect(page.getByTestId("pitch-canvas")).toBeVisible();
  // Jam pertandingan BERJALAN (bukan 00:00 statis).
  await expect(page.getByTestId("match-clock")).not.toHaveText("00:00", {
    timeout: 10000,
  });

  // 8. Percepat ke 4x. Di half-time, modal team talk (Coach Mode)
  // menahan laga — lewati tanpa team talk, lalu tunggu full-time
  // (2×5 menit sim ≈ 15 detik nyata di production).
  await page.getByRole("button", { name: "4x", exact: true }).click();
  await expect(page.getByTestId("team-talk-modal")).toBeVisible({
    timeout: 120_000,
  });
  await page.getByTestId("team-talk-skip").click();
  await expect(page.getByText("Full-time", { exact: false }).first()).toBeVisible({
    timeout: 180_000,
  });
  await expect(page.getByText("satu matchId = satu hasil")).toBeVisible();

  // 9. Hasil tersimpan di localStorage dengan matchId dari URL.
  const matchId = page.url().split("/match/")[1];
  const stored = await page.evaluate(
    () => localStorage.getItem("coachline:match-results"),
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

  // 10. Refresh: konfigurasi tetap ada (kembali ke layar prematch),
  // hasil tetap satu (tidak dobel).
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

test("career match tanpa karier menampilkan state kosong yang benar", async ({
  page,
}) => {
  await page.goto("/play/career");
  await expect(
    page.getByRole("heading", { name: "Career Match" }),
  ).toBeVisible();
  await expect(page.getByText("Belum ada karier aktif")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Buat Pelatih →", exact: true }),
  ).toBeVisible();
});

test("career match dengan karier: simulasi tersimpan sekali, coach match jalan", async ({
  page,
}) => {
  // Seed karier minimal (Arsenal, pekan 1) langsung ke localStorage.
  await page.goto("/play");
  await page.evaluate(() => {
    const career = {
      manager: {
        name: "Pelatih Uji",
        age: 40,
        nationality: "Indonesia",
        gender: "Pria",
        leadership: "Taktisi",
        philosophy: "possession",
        experience: "Pelatih Liga Utama",
        license: "Lisensi Pro",
        reputation: 70,
        outfit: "formal",
        languages: ["Indonesia"],
        skinTone: "sawo matang",
        hairStyle: "pendek",
        hairColor: "hitam",
        heightCm: 175,
        build: "Rata-rata",
      },
      contract: {
        clubId: "premier-league:arsenal",
        salaryPerYear: 1000000,
        durationYears: 2,
        leagueTarget: "Finis 4 besar",
        cupTarget: "Perempat final",
        youthTarget: "Mainkan 3 pemain muda",
        bonus: "Bonus juara",
        releaseClause: "Tidak ada",
      },
      season: "2026/27",
      lineup: {},
      bench: [],
      tactics: [],
      activeTacticId: null,
      trainingSchedule: {},
      playerDevelopment: {},
      week: 1,
      log: [],
    };
    localStorage.setItem("coachline:career", JSON.stringify(career));
  });

  await page.goto("/play/career");
  await expect(page.getByText("Arsenal — 2026/27")).toBeVisible();
  await expect(page.getByText("Pekan 1").first()).toBeVisible();

  // Simulasi fixture pekan 1 (tombol pertama) → hasil muncul + terkunci.
  await page
    .getByRole("button", { name: "Simulasi", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Sudah dimainkan", exact: true }).first(),
  ).toBeVisible({ timeout: 15000 });
  const stored = await page.evaluate(
    () => localStorage.getItem("coachline:match-results"),
  );
  const results = JSON.parse(stored as string) as {
    fixtureId?: string;
    engine: string;
  }[];
  expect(
    results.filter((r) => r.fixtureId && r.engine === "simulated"),
    "satu fixture tersimulasi tersimpan sekali",
  ).toHaveLength(1);

  // Coach Match pada fixture lain (pekan 2 — pekan 1 sudah dimainkan) →
  // masuk match shell engine live.
  await page
    .getByRole("button", { name: "Coach Match", exact: true })
    .nth(1)
    .click();
  await expect(page).toHaveURL(/\/match\/m-/);
  await expect(page.getByTestId("prematch-screen")).toBeVisible();
  await page.getByTestId("prematch-start").click();
  await expect(page.getByTestId("match-clock")).not.toHaveText("00:00", {
    timeout: 10000,
  });
});
