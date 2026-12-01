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
  // Navigasi client-side ke /career bisa >5 dtk di dev saat rute +
  // indeks liga masih dimuat (terbukti flaky antar-run: lolos di run
  // sebelumnya, gagal di 5 dtk di run berikut tanpa perubahan apa pun)
  // — jendela 30 dtk, pola yang sama seperti :227 di tes ini.
  await expect(page).toHaveURL(/\/career/, { timeout: 30000 });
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
  // Jendela 30 dtk — lihat komentar di :79: navigasi ke /squad memuat
  // indeks pemain dan berulang kali melewati 5 dtk default di dev.
  await expect(page).toHaveURL(/\/squad/, { timeout: 30000 });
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
  // Wave B mengganti <select> native dengan GameSelect (dropdown custom:
  // tombol .gk-select-btn + listbox [role="option"]) — tidak ada lagi
  // <select> native di halaman ini, jadi locator lama tidak akan pernah
  // cocok. Buka dropdown lalu baca opsi dari listbox (V3 probe: 44 opsi
  // roster nyata, 0 SIMULASI).
  const playerSelect = page
    .locator(".gk-select", { has: page.locator('span:text-is("Pemain")') })
    .first();
  await expect(playerSelect.locator(".gk-select-btn")).toBeVisible();
  await playerSelect.locator(".gk-select-btn").click();
  const playerListbox = playerSelect.locator('[role="listbox"]');
  await expect(playerListbox).toBeVisible();
  const playerOptions = await playerListbox
    .locator('[role="option"]')
    .allTextContents();
  expect(playerOptions.length, "opsi pemain slot >= 25 (skuad Arsenal 31)").toBeGreaterThanOrEqual(25);
  expect(
    playerOptions.filter((t) => t.includes("SIMULASI")).length,
    "tidak ada opsi pemain manual SIMULASI di roster karier",
  ).toBe(0);
  // Pilih satu opsi roster nyata (opsi pertama setelah "— Kosong —"):
  // membuktikan opsi benar-benar bisa dipilih lewat GameSelect, bukan
  // sekadar tampil di daftar.
  await playerListbox.locator('[role="option"]').nth(1).click();
  await expect(playerListbox).toHaveCount(0); // dropdown menutup setelah pilih
  const careerAfterPick = await readCareer(page);
  const slotAfter = careerAfterPick.lineup["0"] ?? careerAfterPick.lineup[0];
  expect(slotAfter, "slot 1 harus terisi pemain roster setelah dipilih").toBeTruthy();
  expect(
    String(slotAfter),
    "pemain terpilih harus ID roster nyata (bukan SIMULASI/manual)",
  ).not.toContain("SIMULASI");
  // Ganti formasi 4-3-3 → 4-4-2
  await page.getByRole("button", { name: "4-4-2", exact: true }).click();
  await expect(page.getByText(/Formasi diubah ke 4-4-2/)).toBeVisible();
  // Ganti role slot 1 ke role lain — Role juga GameSelect, bukan <select>.
  const roleSelect = page
    .locator(".gk-select", { has: page.locator('span:text-is("Role")') })
    .first();
  await expect(roleSelect.locator(".gk-select-btn")).toBeVisible();
  const roleBefore = (
    (await roleSelect.locator(".gk-select-btn span").first().textContent()) ?? ""
  ).trim();
  await roleSelect.locator(".gk-select-btn").click();
  const roleListbox = roleSelect.locator('[role="listbox"]');
  await expect(roleListbox).toBeVisible();
  const roleOptionTexts = await roleListbox
    .locator('[role="option"]')
    .allTextContents();
  const roleAfterIndex = roleOptionTexts.findIndex(
    (t) => t.trim() !== roleBefore,
  );
  expect(roleAfterIndex, "ada role alternatif untuk dipilih").toBeGreaterThanOrEqual(0);
  await roleListbox.locator('[role="option"]').nth(roleAfterIndex).click();
  await expect(roleListbox).toHaveCount(0); // dropdown menutup setelah pilih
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
  // Jendela 30 dtk — navigasi ke /squad, alasan yang sama seperti :96.
  await expect(page).toHaveURL(/\/squad/, { timeout: 30000 });
  await expect(page.getByRole("heading", { name: /Skuad — Arsenal/ })).toBeVisible();

  // 8. Players — cari, filter, buka profil
  await page.goto("/players");
  await expect(page.getByRole("heading", { name: "Database Pemain" })).toBeVisible();
  await expect(page.getByText(/7\.977 pemain terverifikasi/)).toBeVisible();
  await page.getByLabel(/Cari nama pemain/).fill("Haaland");
  await expect(page.getByText(/dari 1 pemain yang cocok/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Erling Haaland/ }).first()).toBeVisible();
  await page.getByLabel(/Cari nama pemain/).fill("");
  // Filter Posisi juga GameSelect (bukan <select> native): buka dropdown
  // lalu pilih "Penyerang (FW)" — penyebab gagal yang sama seperti
  // langkah taktik di atas (V3 hanya sampai langkah 5, jadi ini baru
  // terlihat setelah langkah 5 diperbaiki).
  const posisiSelect = page
    .locator(".gk-select", { has: page.locator('span:text-is("Posisi")') })
    .first();
  await expect(posisiSelect.locator(".gk-select-btn")).toBeVisible();
  await posisiSelect.locator(".gk-select-btn").click();
  await expect(posisiSelect.locator('[role="listbox"]')).toBeVisible();
  await posisiSelect
    .locator('[role="option"]', { hasText: "Penyerang (FW)" })
    .click();
  await expect(posisiSelect.locator('[role="listbox"]')).toHaveCount(0);
  await expect(page.getByText(/pemain yang cocok/)).toBeVisible();
  const countText = await page.getByText(/pemain yang cocok/).first().textContent();
  expect(countText).not.toContain("dari 0 pemain");
  // Buka profil pemain pertama dari hasil filter
  await page.getByLabel(/Cari nama pemain/).fill("Haaland");
  await page.getByRole("link", { name: /Erling Haaland/ }).first().click();
  // Rute detail /players/[id] bisa >5 dtk saat cold-compile di dev
  // (terbukti: gagal di 5 dtk saat rute belum pernah dibuka, lolos
  // setelah rute dihangatkan) — jendela 30 dtk, pola yang sama seperti
  // game-integration (d). Aseresi URL-nya tidak berubah.
  await expect(page).toHaveURL(/\/players\/premier-league%3Amanchester-city%3Aerling-haaland/, { timeout: 30000 });
  await expect(page.getByRole("heading", { name: "Erling Haaland" })).toBeVisible();

  // 9. Tidak ada error console / page error selama seluruh alur
  expect(pageErrors, `pageerror: ${pageErrors.join(" | ")}`).toEqual([]);
  expect(consoleErrors, `console.error: ${consoleErrors.join(" | ")}`).toEqual([]);
});
