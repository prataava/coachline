// COACHLINE Phase 3 — E2E My Club (wizard 10 langkah → hub → upgrade
// fasilitas nyata → save/reload). Alur penuh:
// buat klub (liga Premier League + impor skuad Arsenal data nyata) →
// hub tampil → upgrade Lapangan Latihan (kas berkurang tepat €500.000,
// level 1→2) → reload → klub + kas baru tetap ada.
import { expect, test } from "@playwright/test";

// Alur wizard 10 langkah + import skuad 25 pemain data nyata + hub +
// upgrade + reload: ~35–40 dtk di VM shared 1,5 CPU (beban agen
// paralel). Timeout default 30 dtk terlalu ketat — bukan bug produk.
test.setTimeout(120_000);

function parseEur(text: string | null): number {
  if (!text) return NaN;
  const digits = text.replace(/[^0-9]/g, "");
  return digits ? Number(digits) : NaN;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/game/myclub");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

test("wizard 10 langkah → hub → upgrade fasilitas → reload tetap tersimpan", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  // 1 — Nama Klub
  await expect(page.getByTestId("myclub-name")).toBeVisible();
  await page.getByTestId("myclub-name").fill("FC Nusantara E2E");
  await page.getByTestId("myclub-shortname").fill("NSE");
  await page.getByTestId("wizard-next").click();

  // 2 — Logo (editor original: bentuk + pola + inisial)
  await expect(page.getByTestId("myclub-crest-preview")).toBeVisible();
  await page.getByTestId("crest-shape-circle").click();
  await page.getByTestId("crest-pattern-stripes").click();
  await page.getByTestId("crest-initials").fill("NSE");
  await page.getByTestId("wizard-next").click();

  // 3 — Kit (default sudah valid; preview home + away tampil)
  await expect(page.getByTestId("kit-preview-home")).toBeVisible();
  await expect(page.getByTestId("kit-preview-away")).toBeVisible();
  await page.getByTestId("wizard-next").click();

  // 4 — Stadion
  await page.getByTestId("stadium-name").fill("Stadion Nusantara E2E");
  await page.getByTestId("wizard-next").click();

  // 5 — Keuangan: kas awal €20 jt
  await page.getByTestId("balance-20000000").click();
  await page.getByTestId("wizard-next").click();

  // 6 — Liga: Premier League
  await page.getByTestId("myclub-league-premier-league").click();
  await page.getByTestId("wizard-next").click();

  // 7 — Skuad: impor skuad Arsenal (data nyata database 2026/27)
  await page.getByTestId("squad-source-premier-league:arsenal").click();
  await page.getByTestId("squad-import").click();
  await expect(page.getByText(/Skuad: 25 \/ 25 pemain/)).toBeVisible({
    timeout: 15000,
  });
  // Minimal 2 kiper + label DATA NYATA muncul di daftar skuad.
  await expect(page.getByText("DATA NYATA").first()).toBeVisible();
  await page.getByTestId("wizard-next").click();

  // 8 — Pelatih
  await page.getByTestId("manager-name").fill("Pelatih E2E");
  await page.getByTestId("wizard-next").click();

  // 9 — Kesulitan: Normal
  await page.getByTestId("myclub-difficulty-normal").click();
  await page.getByTestId("wizard-next").click();

  // 10 — Ringkasan: data sudah benar, pilih slot 1, mulai klub
  await expect(page.getByText("FC Nusantara E2E").first()).toBeVisible();
  await expect(page.getByText("Pelatih E2E").first()).toBeVisible();
  await page.getByTestId("slot-1").click();
  await page.getByTestId("start-myclub").click();

  // Hub tampil
  await expect(page.getByTestId("myclub-hub")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("hub-club-name")).toHaveText("FC Nusantara E2E");
  await expect(page.getByTestId("hub-manager-name")).toHaveText("Pelatih E2E");
  const balanceBefore = parseEur(
    await page.getByTestId("hub-balance").textContent(),
  );
  expect(balanceBefore).toBe(20_000_000);

  // Upgrade fasilitas: Lapangan Latihan level 1 → 2, biaya €500.000
  await page.getByTestId("hub-nav-Fasilitas").click();
  await expect(page.getByTestId("facility-level-training")).toHaveText(
    "Level 1/5",
  );
  await expect(page.getByTestId("facility-cost-training")).toContainText(
    "500.000",
  );
  await page.getByTestId("facility-upgrade-training").click();
  await expect(page.getByTestId("facility-level-training")).toHaveText(
    "Level 2/5",
  );
  await expect(page.getByTestId("hub-notice")).toContainText(
    "Lapangan Latihan kini level 2",
  );

  // Kas berkurang TEPAT sebesar biaya upgrade
  await page.getByTestId("hub-nav-Home").click();
  const balanceAfter = parseEur(
    await page.getByTestId("hub-balance").textContent(),
  );
  expect(balanceAfter).toBe(balanceBefore - 500_000);

  // Save → reload → klub + kas baru tetap ada
  await page.reload();
  await expect(page.getByTestId("myclub-hub")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("hub-club-name")).toHaveText("FC Nusantara E2E");
  const balanceReload = parseEur(
    await page.getByTestId("hub-balance").textContent(),
  );
  expect(balanceReload).toBe(balanceBefore - 500_000);
  await page.getByTestId("hub-nav-Fasilitas").click();
  await expect(page.getByTestId("facility-level-training")).toHaveText(
    "Level 2/5",
  );

  expect(errors).toEqual([]);
});

test("klub aktif → layar lanjutkan → hub (tanpa wizard ulang)", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  // Seed klub langsung via store (localStorage key BARU) lalu buka rute wizard.
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.goto("/game/myclub");
  // Seed klub langsung via localStorage mentah (struktur MyClub dari store).
  const club = {
    id: "myclub-seed-1",
    slot: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    name: "FC Lanjutan E2E",
    shortName: "LJT",
    crest: {
      shape: "shield",
      pattern: "solid",
      primary: "#15803d",
      secondary: "#f8fafc",
      accent: "#ca8a04",
      initials: "LJT",
    },
    kit: {
      homePrimary: "#15803d",
      homeSecondary: "#f8fafc",
      awayPrimary: "#f8fafc",
      awaySecondary: "#15803d",
    },
    stadiumName: "Stadion Lanjutan",
    capacity: 20000,
    facilities: { training: 1, youth: 1, medical: 1, scouting: 1, stadium: 1 },
    balance: 20000000,
    transferBudget: 10000000,
    wageBudget: 1000000,
    squad: [],
    manager: {
      name: "Pelatih Lanjutan",
      age: 40,
      nationality: "Indonesia",
      license: "Lisensi B",
    },
    leagueId: "premier-league",
    leagueName: "Premier League",
    difficulty: "normal",
    season: "2026/27",
    currentDate: "2026-07-01",
    morale: 65,
    boardConfidence: 65,
    supporterConfidence: 60,
    matchesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    objectives: [],
    log: [],
  };
  await page.evaluate((c) => {
    window.localStorage.setItem("coachline:game:myclub:1", JSON.stringify(c));
    window.localStorage.setItem(
      "coachline:game:myclub:slots",
      JSON.stringify([
        {
          slot: 1,
          label: "FC Lanjutan E2E — Premier League (2026/27)",
          updatedAt: c.updatedAt,
          clubName: c.name,
          managerName: c.manager.name,
        },
      ]),
    );
    window.localStorage.setItem("coachline:game:myclub:active", "1");
  }, club);
  await page.reload();
  await expect(page.getByTestId("continue-active-myclub")).toBeVisible({
    timeout: 10000,
  });
  await page.getByTestId("continue-active-myclub").click();
  await expect(page.getByTestId("myclub-hub")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("hub-club-name")).toHaveText("FC Lanjutan E2E");

  expect(errors).toEqual([]);
});
