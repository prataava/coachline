// COACHLINE — E2E alur kunci Tahap 1 (verifikasi akhir).
// home → /creator (wizard 4 langkah) → /career (liga + klub + kontrak)
// → /squad (lineup + simpan) → /tactics (formasi + role + simpan)
// → /training (jalankan minggu + laporan) → /saves (simpan + muat)
// → /players (cari + filter + profil).
// Setiap langkah memverifikasi perubahan STATE (localStorage / teks hasil),
// bukan sekadar navigasi. Dijalankan terhadap prod server port 3201.

import { expect, test } from "@playwright/test";

const CAREER_KEY = "coachline:career";

interface CareerLike {
  week: number;
  season: string;
  lineup: Record<string, string | null>;
  bench: string[];
  tactics: { id: string; formationId: string; roles: Record<string, string> }[];
  activeTacticId: string;
  playerDevelopment: Record<string, unknown>;
  contract: { clubId: string };
  manager: { name: string };
}

async function readCareer(page: import("@playwright/test").Page): Promise<CareerLike> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), CAREER_KEY);
  expect(raw, "career harus tersimpan di localStorage").not.toBeNull();
  return JSON.parse(raw as string) as CareerLike;
}

test("alur kunci: creator → career → squad → tactics → training → saves → players", async ({
  page,
}) => {
  // Alur 9 langkah (termasuk canvas avatar 3D + muat indeks 7.977 pemain)
  // melebihi timeout default 30 dtk di VM lambat — budget habis di langkah
  // players padahal aplikasi me-render benar (snapshot error-context:
  // searchbox "Cari nama pemain" sudah tampil). Sama seperti
  // game-shell/matchday-3d yang memakai 180 dtk.
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  // 1. Home — root Phase 3 adalah game entry (intro → main menu),
  // bukan homepage website Phase 2.
  await page.goto("/");
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("menu-play")).toBeVisible();

  // 2. Creator — wizard 4 langkah
  await page.goto("/creator");
  await expect(page.getByRole("heading", { name: "Buat Pelatih" })).toBeVisible();
  // Avatar 3D benar-benar me-render: canvas Three.js ada di halaman.
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 15000 });
  const canvasCount = await page.locator("canvas").count();
  expect(canvasCount, "minimal satu canvas avatar 3D").toBeGreaterThanOrEqual(1);

  // Langkah 1 — Identitas
  await page.getByLabel(/Nama pelatih/).fill("Farhan Verifikasi");
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  // Langkah 2 — Penampilan (canvas tetap ada setelah pindah langkah)
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  // Langkah 3 — Gaya: pilih lisensi Pro + pengalaman supaya reputasi berubah
  await page.getByLabel(/Lisensi kepelatihan/).selectOption("Lisensi Pro");
  await page.getByLabel(/Pengalaman melatih/).selectOption("Pelatih Liga Utama");
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  // Langkah 4 — Review: nama + reputasi tampil, lalu selesai
  await expect(page.getByText("Farhan Verifikasi").first()).toBeVisible();
  await expect(page.getByText(/Reputasi awal/)).toBeVisible();
  await page.getByRole("button", { name: "Lanjut ke Pilih Klub" }).click();
  await expect(page).toHaveURL(/\/career/);
  const draft = await page.evaluate(() => localStorage.getItem("coachline:manager"));
  expect(draft).toContain("Farhan Verifikasi");

  // 3. Career — 13 liga nyata, pilih klub, tandatangani kontrak
  await expect(page.getByRole("heading", { name: "Pilih Karier" })).toBeVisible();
  await expect(page.getByText("Database liga sedang disiapkan")).toHaveCount(0);
  const leagueOptions = await page.locator("#liga option").allTextContents();
  // "Semua liga" + 13 liga nyata
  expect(leagueOptions.length).toBe(14);
  expect(leagueOptions.join(" ")).toContain("Premier League (Inggris)");
  await page.locator("#liga").selectOption("premier-league");
  await expect(page.getByRole("button", { name: /Arsenal/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /Arsenal/ }).first().click();
  await expect(page.getByRole("heading", { name: "Arsenal", exact: true })).toBeVisible();
  await expect(page.getByText(/Gaji per tahun/)).toBeVisible();
  await page.getByRole("button", { name: "Tandatangani Kontrak" }).click();
  await expect(page).toHaveURL(/\/squad/);
  const careerAfterSign = await readCareer(page);
  expect(careerAfterSign.contract.clubId).toBe("premier-league:arsenal");
  expect(careerAfterSign.manager.name).toBe("Farhan Verifikasi");

  // 4. Squad — isi otomatis, simpan, verifikasi state
  await expect(page.getByRole("heading", { name: /Skuad — Arsenal/ })).toBeVisible();
  await page.getByRole("button", { name: /Isi Otomatis/ }).click();
  await expect(page.getByText(/Starter terisi/)).toBeVisible();
  await expect(page.getByText("11/11").first()).toBeVisible();
  await page.getByRole("button", { name: /Simpan Lineup & Cadangan/ }).click();
  await expect(page.getByText(/Lineup & cadangan tersimpan/)).toBeVisible();
  const careerAfterSquad = await readCareer(page);
  const starters = Object.values(careerAfterSquad.lineup).filter(Boolean);
  expect(starters.length).toBe(11);
  expect(new Set(starters).size).toBe(11); // tidak ada pemain ganda

  // 5. Tactics — roster dari loader asli, ganti formasi + role, simpan
  await page.goto("/tactics");
  await expect(page.getByRole("heading", { name: "Taktik", exact: true })).toBeVisible();
  await expect(page.getByText(/Formasi valid/)).toBeVisible();
  // Roster slot: opsi pemain berasal dari loader (klub nyata), bukan manual SIMULASI.
  const playerSelect = page.locator('label:has-text("Pemain") select').first();
  await expect(playerSelect).toBeVisible();
  const playerOptions = await playerSelect.locator("option").allTextContents();
  expect(playerOptions.length, "opsi pemain slot >= 25 (skuad Arsenal 31)").toBeGreaterThanOrEqual(25);
  expect(
    playerOptions.filter((t) => t.includes("SIMULASI")).length,
    "tidak ada opsi pemain manual SIMULASI di roster karier",
  ).toBe(0);
  // Ganti formasi 4-3-3 → 4-4-2
  await page.getByRole("button", { name: "4-4-2", exact: true }).click();
  await expect(page.getByText(/Formasi diubah ke 4-4-2/)).toBeVisible();
  // Ganti role slot 1 ke role lain
  const roleSelect = page.locator('label:has-text("Role") select').first();
  await expect(roleSelect).toBeVisible();
  const roleBefore = await roleSelect.inputValue();
  const roleValues = await roleSelect.locator("option").evaluateAll((opts) =>
    opts.map((o) => (o as HTMLOptionElement).value).filter(Boolean),
  );
  const roleAfter = roleValues.find((v) => v !== roleBefore);
  expect(roleAfter, "ada role alternatif untuk dipilih").toBeTruthy();
  await roleSelect.selectOption(roleAfter as string);
  const careerAfterTactics = await readCareer(page);
  const activeTactic = careerAfterTactics.tactics.find(
    (t) => t.id === careerAfterTactics.activeTacticId,
  );
  expect(activeTactic?.formationId).toBe("4-4-2");
  expect(Object.values(activeTactic?.roles ?? {}).length).toBeGreaterThan(0);

  // 6. Training — jalankan minggu, verifikasi laporan + minggu bertambah
  await page.goto("/training");
  await expect(page.getByRole("heading", { name: "Latihan", exact: true })).toBeVisible();
  const weekBefore = (await readCareer(page)).week;
  await page.getByRole("button", { name: /Jalankan Minggu Latihan/ }).click();
  await expect(page.getByRole("heading", { name: "Laporan Minggu Latihan" })).toBeVisible();
  await expect(page.getByText(new RegExp(`Minggu latihan ${weekBefore} selesai`))).toBeVisible();
  const careerAfterTraining = await readCareer(page);
  expect(careerAfterTraining.week).toBe(Math.min(weekBefore + 1, 52));
  expect(Object.keys(careerAfterTraining.playerDevelopment).length).toBeGreaterThan(0);

  // 7. Saves — simpan slot 1, lalu muat ulang (navigasi ke /squad)
  await page.goto("/saves");
  await expect(page.getByRole("heading", { name: "Save Game" })).toBeVisible();
  const slot1 = page.locator("article", { hasText: "Slot 1" }).first();
  await slot1.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Karier tersimpan di slot 1.")).toBeVisible();
  const savesRaw = await page.evaluate(() => localStorage.getItem("coachline:saves"));
  expect(savesRaw).toContain('"slot":1');
  await slot1.getByRole("button", { name: "Muat", exact: true }).click();
  await expect(page).toHaveURL(/\/squad/);
  await expect(page.getByRole("heading", { name: /Skuad — Arsenal/ })).toBeVisible();

  // 8. Players — cari, filter, buka profil
  await page.goto("/players");
  await expect(page.getByRole("heading", { name: "Database Pemain" })).toBeVisible();
  await expect(page.getByText(/7\.977 pemain terverifikasi/)).toBeVisible();
  await page.getByLabel(/Cari nama pemain/).fill("Haaland");
  await expect(page.getByText(/dari 1 pemain yang cocok/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Erling Haaland/ }).first()).toBeVisible();
  await page.getByLabel(/Cari nama pemain/).fill("");
  await page.getByLabel(/Posisi/).selectOption("FW");
  await expect(page.getByText(/pemain yang cocok/)).toBeVisible();
  const countText = await page.getByText(/pemain yang cocok/).first().textContent();
  expect(countText).not.toContain("dari 0 pemain");
  // Buka profil pemain pertama dari hasil filter
  await page.getByLabel(/Cari nama pemain/).fill("Haaland");
  await page.getByRole("link", { name: /Erling Haaland/ }).first().click();
  await expect(page).toHaveURL(/\/players\/premier-league%3Amanchester-city%3Aerling-haaland/);
  await expect(page.getByRole("heading", { name: "Erling Haaland" })).toBeVisible();

  // 9. Tidak ada error console / page error selama seluruh alur
  expect(pageErrors, `pageerror: ${pageErrors.join(" | ")}`).toEqual([]);
  expect(consoleErrors, `console.error: ${consoleErrors.join(" | ")}`).toEqual([]);
});
