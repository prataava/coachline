// COACHLINE — E2E Analysis + Career Settlement (Phase 2).
// 1. Quick Match sampai full-time → /analysis/match/[id] → statistik
//    laporan cocok dengan statistik engine di halaman match.
// 2. Career Simulate → settlement tercatat TEPAT SEKALI di career
//    (klasemen + ledger), dan buka ulang laporan tidak mendobel.
import { expect, test } from "@playwright/test";

// Alur E2E panjang (quick match sampai full-time + replay): beri timeout
// besar di level file — termasuk setup context yang bisa lambat saat
// server/mesin sedang sibuk.
test.setTimeout(300000);

async function startQuickMatch(page: import("@playwright/test").Page) {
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
  // Navigasi ke /match bisa lambat saat server dingin (kompilasi route) —
  // beri waktu lebih dari default 5 detik.
  await expect(page).toHaveURL(/\/match\/m-/, { timeout: 60000 });
  // Layar pra-pertandingan (Coach Mode): konfirmasi Starting XI + team
  // talk. JANGAN pilih team talk — replay deterministik di laporan
  // analisis mengasumsikan tidak ada perintah pelatih selama laga.
  await expect(page.getByTestId("prematch-screen")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByTestId("engine-pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await page.getByTestId("prematch-start").click();
  await expect(page.getByTestId("match-score")).toHaveText("0 – 0", {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "4x", exact: true }).click();
  // Jeda half-time: modal team talk MENAHAN simulasi sampai pengguna
  // memilih/melewati. Lewati TANPA team talk — replay deterministik di
  // laporan mengasumsikan tidak ada perintah pelatih selama laga.
  await expect(page.getByTestId("team-talk-modal")).toBeVisible({
    timeout: 60000,
  });
  await page.getByTestId("team-talk-skip").click();
  await expect(page.getByText("Full-time", { exact: false }).first()).toBeVisible({
    timeout: 60000,
  });
}

/**
 * Baca statistik engine dari MatchdayStatsPanel di halaman match.
 * Panel Wave B tidak lagi memakai <dt>/<dd>: statistik tampil sebagai
 * PairBar di tile "Statistik Laga" (dropdown) — tiap baris memuat label
 * + nilai kandang/tandang + baris display. Display dipakai bila berupa
 * pasangan persis format laporan analisis ("0.57 – 0.16" untuk xG,
 * "50% – 50%" untuk penguasaan); "Tepat sasaran" hanya ada di display
 * baris Tembakan.
 */
async function readMatchPageStats(page: import("@playwright/test").Page) {
  // Pindah ke tile Statistik Laga (tile default = Ringkasan).
  await page.getByTestId("matchday-stats-tile").click();
  await page.getByRole("option", { name: "Statistik Laga" }).click();
  const readPanel = () =>
    page.evaluate(() => {
      const panel = document.querySelector(
        '[data-testid="matchday-stats-panel"]',
      );
      const out: Record<string, string> = {};
      if (!panel) return out;
      for (const header of Array.from(
        panel.querySelectorAll(
          ".flex.items-center.justify-between.text-sm",
        ),
      )) {
        const spans = header.querySelectorAll(":scope > span");
        if (spans.length !== 3) continue;
        const label = spans[1].textContent?.trim() ?? "";
        const home = spans[0].textContent?.trim() ?? "";
        const away = spans[2].textContent?.trim() ?? "";
        if (!label || home === "" || away === "") continue;
        const display =
          header.parentElement?.querySelector("p")?.textContent?.trim() ?? "";
        // Pasangan "X – Y" (dengan % / desimal opsional) = format laporan.
        out[label] = /^[\d.,]+%?\s*–\s*[\d.,]+%?$/.test(display)
          ? display
          : `${home} – ${away}`;
        if (label === "Tembakan") {
          const m = /Tepat sasaran\s+(\d+)\s*–\s*(\d+)/.exec(display);
          if (m) out["Tepat sasaran"] = `${m[1]} – ${m[2]}`;
        }
      }
      return out;
    });
  // Tile berganti lewat state React — tunggu baris Tembakan tampil.
  let stats: Record<string, string> = {};
  await expect
    .poll(
      async () => {
        stats = await readPanel();
        return stats["Tembakan"] ?? "";
      },
      { timeout: 30000 },
    )
    .not.toBe("");
  return stats;
}

test("analysis: quick match full-time → laporan cocok dengan statistik engine", async ({
  page,
}) => {
  // Alur panjang: quick match sampai full-time + replay deterministik.
  test.setTimeout(300000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  await startQuickMatch(page);
  const matchId = page.url().split("/match/")[1];
  const engineScore = await page.getByTestId("match-score").textContent();
  const engineStats = await readMatchPageStats(page);
  // Statistik engine yang ditampilkan halaman match.
  expect(engineStats["Tembakan"]).toBeDefined();
  expect(engineStats["xG"]).toBeDefined();
  expect(engineStats["Penguasaan"]).toBeDefined();

  // Buka laporan analisis (replay deterministik berjalan di halaman).
  // Halaman analisis Wave B bertab (Ringkasan / Analysis / Ratings /
  // Stats / Team Meeting) — tiap seksi hanya dirender di tabnya.
  await page.goto(`/analysis/match/${matchId}`);
  await expect(page.getByTestId("analysis-tabs")).toBeVisible({
    timeout: 120000,
  });
  await page.getByTestId("analysis-tabs-stats").click();
  await expect(page.getByTestId("analysis-stats")).toBeVisible({
    timeout: 120000,
  });

  // Skor laporan = skor engine.
  await expect(page.getByTestId("analysis-score")).toHaveText(
    engineScore ?? "",
  );
  // Statistik laporan = statistik engine (format "X – Y" dipecah home/away).
  const split = (v: string) => v.split("–").map((x) => x.trim());
  const [shotsH, shotsA] = split(engineStats["Tembakan"]);
  await expect(
    page.getByTestId("analysis-stat-shots-home"),
  ).toHaveText(shotsH);
  await expect(page.getByTestId("analysis-stat-shots-away")).toHaveText(
    shotsA,
  );
  const [xgH, xgA] = split(engineStats["xG"]);
  await expect(page.getByTestId("analysis-stat-xg-home")).toHaveText(xgH);
  await expect(page.getByTestId("analysis-stat-xg-away")).toHaveText(xgA);
  const [possH, possA] = split(engineStats["Penguasaan"]);
  await expect(
    page.getByTestId("analysis-stat-possession-home"),
  ).toHaveText(possH);
  await expect(
    page.getByTestId("analysis-stat-possession-away"),
  ).toHaveText(possA);
  const [sotH, sotA] = split(engineStats["Tepat sasaran"]);
  await expect(
    page.getByTestId("analysis-stat-shots-on-target-home"),
  ).toHaveText(sotH);
  await expect(
    page.getByTestId("analysis-stat-shots-on-target-away"),
  ).toHaveText(sotA);

  // Sumber data jujur: replay terverifikasi.
  await expect(page.getByTestId("analysis-source")).toContainText(
    "replay deterministik",
  );
  // Rating pemain tampil dan dalam format 1 desimal (tab Ratings).
  await page.getByTestId("analysis-tabs-ratings").click();
  await expect(page.getByTestId("analysis-ratings")).toBeVisible();
  const ratingTexts = await page
    .getByTestId("analysis-ratings")
    .locator("[data-testid^='analysis-rating-']")
    .allTextContents();
  expect(ratingTexts.length).toBeGreaterThan(0);
  for (const t of ratingTexts) {
    const v = Number(t);
    expect(v).toBeGreaterThanOrEqual(4.0);
    expect(v).toBeLessThanOrEqual(10.0);
  }
  // Heatmap (tab Analysis) + highlight (tab Ringkasan) tampil.
  await page.getByTestId("analysis-tabs-analysis").click();
  await expect(page.getByTestId("analysis-heatmap")).toBeVisible();
  await page.getByTestId("analysis-tabs-ringkasan").click();
  await expect(page.getByTestId("analysis-highlights")).toBeVisible();

  // Kunjungan kedua: detail sudah ter-cache, tetap cocok.
  await page.goto(`/analysis/match/${matchId}`);
  await expect(page.getByTestId("analysis-tabs")).toBeVisible({
    timeout: 30000,
  });
  await page.getByTestId("analysis-tabs-stats").click();
  await expect(page.getByTestId("analysis-stats")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByTestId("analysis-score")).toHaveText(
    engineScore ?? "",
  );

  expect(pageErrors, "tidak ada pageerror").toEqual([]);
  expect(consoleErrors, "tidak ada console error").toEqual([]);
});

test("settlement: career simulate tercatat tepat sekali, buka ulang laporan tidak mendobel", async ({
  page,
}) => {
  test.setTimeout(300000);
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  // Seed career Arsenal (minimal, valid) — SEKALI saja: addInitScript
  // berjalan di setiap navigasi, jadi guard mencegah seed ulang yang
  // akan menghapus hasil pertandingan yang sudah tersimpan.
  await page.addInitScript(() => {
    if (localStorage.getItem("coachline:career-seeded") === "1") return;
    const career = {
      manager: {
        name: "Test Manager",
        age: 40,
        nationality: "Indonesia",
        gender: "Pria",
        leadership: "Taktisi",
        philosophy: "possession",
        experience: "Pemula",
        license: "Lisensi B",
        reputation: 50,
        outfit: "formal",
        languages: ["Indonesia"],
        skinTone: "sawo matang",
        hairStyle: "pendek",
        hairColor: "hitam",
        heightCm: 175,
        build: "Atletis",
      },
      contract: {
        clubId: "premier-league:arsenal",
        salaryPerYear: 100000,
        durationYears: 2,
        leagueTarget: "Finis 4 besar",
        cupTarget: "Perempat final",
        youthTarget: "1 debutan",
        bonus: "—",
        releaseClause: "—",
      },
      season: "2026/27",
      lineup: {},
      bench: [],
      tactics: [],
      activeTacticId: null,
      trainingSchedule: {
        Senin: [],
        Selasa: [],
        Rabu: [],
        Kamis: [],
        Jumat: [],
        Sabtu: [],
        Minggu: [],
      },
      playerDevelopment: {},
      week: 1,
      log: [],
    };
    localStorage.setItem("coachline:career", JSON.stringify(career));
    localStorage.removeItem("coachline:match-results");
    localStorage.setItem("coachline:career-seeded", "1");
  });

  await page.goto("/play/career");
  await expect(
    page.getByRole("heading", { name: "Career Match" }),
  ).toBeVisible();
  // Simulasi fixture pertama. Tunggu LABEL TOMBOL berubah menjadi
  // "Sudah dimainkan" — BUKAN getByText("Sudah dimainkan") karena teks
  // itu juga ada di paragraf intro halaman ("hasil yang sudah
  // dimainkan..."), sehingga expect akan lolos instan sebelum simulasi
  // selesai dan pembacaan localStorage balapan dengan handleSimulate
  // (gagal di mesin cepat, lolos kebetulan di mesin lambat).
  await page
    .getByRole("button", { name: "Simulasi", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Sudah dimainkan" }).first(),
  ).toBeVisible({
    timeout: 30000,
  });

  const readCareer = () =>
    page.evaluate(() => {
      const raw = localStorage.getItem("coachline:career");
      return raw ? JSON.parse(raw) : null;
    });
  const readResults = () =>
    page.evaluate(() => {
      const raw = localStorage.getItem("coachline:match-results");
      return raw ? JSON.parse(raw) : [];
    });

  const career1 = await readCareer();
  expect(career1.settledMatchIds, "satu matchId di ledger").toHaveLength(1);
  const matchId = career1.settledMatchIds[0];
  const table = career1.leagueTable["premier-league:arsenal"];
  expect(table, "baris klasemen klub manajer ada").toBeDefined();
  expect(table.played).toBe(1);
  expect(table.points).toBeGreaterThanOrEqual(0);
  expect(table.points).toBeLessThanOrEqual(3);
  expect(
    table.goalsFor + table.goalsAgainst,
    "gol klasemen cocok dengan skor",
  ).toBeGreaterThanOrEqual(0);
  expect(career1.log.length).toBeGreaterThanOrEqual(1);

  // Skor klasemen cocok dengan hasil tersimpan.
  const results = await readResults();
  const mine = results.find((r: { matchId: string }) => r.matchId === matchId);
  expect(mine).toBeDefined();
  const isHome = mine.homeName === "Arsenal";
  const gf = isHome ? mine.score[0] : mine.score[1];
  const ga = isHome ? mine.score[1] : mine.score[0];
  expect(table.goalsFor).toBe(gf);
  expect(table.goalsAgainst).toBe(ga);

  // Buka laporan pertandingan simulasi → score-only + status settlement.
  await page.goto(`/analysis/match/${matchId}`);
  await expect(page.getByTestId("analysis-score")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByTestId("analysis-score")).toHaveText(
    `${mine.score[0]} – ${mine.score[1]}`,
  );
  await expect(page.getByTestId("analysis-settlement")).toContainText(
    "Tercatat sekali",
  );

  // Buka ulang laporan + reload career page: settlement TIDAK bertambah.
  await page.goto(`/analysis/match/${matchId}`);
  await expect(page.getByTestId("analysis-score")).toBeVisible();
  await page.goto("/play/career");
  await expect(
    page.getByRole("heading", { name: "Career Match" }),
  ).toBeVisible();
  const career2 = await readCareer();
  expect(career2.settledMatchIds).toHaveLength(1);
  expect(career2.leagueTable["premier-league:arsenal"].played).toBe(1);
  expect(career2.leagueTable["premier-league:arsenal"].points).toBe(
    table.points,
  );

  // Data Hub menampilkan riwayat pertandingan ini.
  await page.goto("/analysis/hub");
  await expect(page.getByText("Data Hub").first()).toBeVisible();
  await expect(
    page.getByText(`${mine.score[0]} – ${mine.score[1]}`),
  ).toBeVisible();

  expect(pageErrors, "tidak ada pageerror").toEqual([]);
});
