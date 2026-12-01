// COACHLINE Phase 3 — E2E Layar Online game (ONLINE-HONEST).
// 1) Semua mode tampil "Segera Hadir" + tidak ada tombol main palsu.
// 2) Private Room: kode CL-XXXXXX (pratinjau) + cek kode jujur.
// 3) Draft Arena: draft 11 pemain → skuad tersimpan → reload → tetap ada.
// 0 console/page error di semua tes.
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/game/online");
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

test("layar Online: 8 mode tampil jujur, tanpa tombol matchmaking palsu", async ({
  page,
}) => {
  const errors = collectErrors(page);

  await expect(page.getByTestId("game-online-screen")).toBeVisible();
  await expect(page.getByTestId("online-server-notice")).toContainText(
    "Multiplayer online belum tersedia",
  );

  const modes = [
    "friendly",
    "versus",
    "league",
    "career",
    "draft",
    "private-room",
    "matchmaking",
    "tournament",
  ];
  for (const slug of modes) {
    await expect(page.getByTestId(`online-mode-${slug}`)).toBeVisible();
  }

  // 6 mode vs pemain nyata berlabel "Segera Hadir — Butuh Server".
  await expect(
    page
      .getByTestId("online-mode-list")
      .getByText("Segera Hadir — Butuh Server"),
  ).toHaveCount(6);
  // Draft Arena bisa dimainkan lokal; Private Room hanya pratinjau.
  await expect(
    page.getByTestId("online-mode-badge-draft"),
  ).toContainText("Bisa Dimainkan Lokal");
  await expect(
    page.getByTestId("online-mode-badge-private-room"),
  ).toContainText("Pratinjau Lokal");

  // TIDAK ADA tombol matchmaking / main palsu di layar ini.
  // Catatan: kartu Public Matchmaking secara jujur mendeskripsikan
  // "Cari lawan seimbang berdasarkan rating Elo" dalam teks prosa —
  // jadi pemeriksaan teks harus exact (bukan substring), dan yang
  // menentukan adalah tidak ada TOMBOL dengan nama-nama ini.
  await expect(page.getByText("Cari Lawan", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("Mulai Matchmaking", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Main Sekarang", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cari Lawan" })).toHaveCount(0);
  // Tidak ada bot yang disamarkan sebagai pemain online.
  await expect(page.getByText("pemain online", { exact: false })).toHaveCount(0);

  expect(errors).toEqual([]);
});

test("Private Room: kode CL-XXXXXX pratinjau + cek kode jujur soal server", async ({
  page,
}) => {
  const errors = collectErrors(page);

  await page.getByTestId("private-room-open").click();
  await expect(page.getByTestId("private-room")).toBeVisible();

  await page.getByTestId("room-generate").click();
  const code = await page.getByTestId("room-code");
  await expect(code).toBeVisible();
  const text = (await code.textContent()) ?? "";
  expect(text).toMatch(/^CL-[A-HJ-NP-Z2-9]{6}$/);
  // Bukan format MainBareng.
  expect(text.startsWith("MBR-")).toBe(false);
  await expect(page.getByTestId("private-room")).toContainText(
    "Room ini TIDAK aktif",
  );

  // Cek kode yang baru dibuat: format valid, tapi jujur tidak bisa diverifikasi.
  await page.getByTestId("room-check-input").fill(text);
  await page.getByTestId("room-check-btn").click();
  await expect(page.getByTestId("room-check-result")).toContainText(
    "tidak ada server lobby",
  );

  // Format salah ditolak dengan jelas.
  await page.getByTestId("room-check-input").fill("MBR-ABCDEF");
  await page.getByTestId("room-check-btn").click();
  await expect(page.getByTestId("room-check-result")).toContainText(
    "Format tidak valid",
  );

  expect(errors).toEqual([]);
});

test("Draft Arena: draft 11 pemain → simpan → reload → skuad tetap ada", async ({
  page,
}) => {
  // Alur panjang (11 pick UI + simpan + reload + setup match vs AI +
  // kompilasi /match di dev): anggaran 30 dtk default tidak cukup —
  // artefak error-context V2 membuktikan navigasi + prematch SUDAH
  // ter-render saat timeout 30 dtk membunuh tes. Bukan bug produk.
  test.setTimeout(300_000);
  const errors = collectErrors(page);

  await page.getByTestId("draft-arena-open").click();
  await expect(page.getByTestId("draft-arena")).toBeVisible();
  await expect(page.getByTestId("draft-start")).toBeVisible();

  await page.getByTestId("draft-start").click();
  await expect(page.getByTestId("draft-progress")).toContainText(
    "Starting XI: 0/11",
  );

  // 11 pick: tiap kali ambil pemain pertama yang tersedia untuk slot
  // aktif (auto-advance ke slot kosong berikutnya setelah tiap pick).
  for (let i = 0; i < 11; i++) {
    const first = page.getByTestId("draft-player-pick").first();
    await expect(first).toBeVisible({ timeout: 15000 });
    await first.click();
  }

  await expect(page.getByTestId("draft-complete")).toBeVisible();
  await expect(page.getByTestId("draft-save")).toBeVisible();

  await page.getByTestId("draft-save").click();
  await expect(page.getByTestId("draft-saved-list")).toContainText("Draft XI");

  // Reload: skuad tersimpan tetap ada (localStorage coachline:game:draft:squads).
  await page.reload();
  await expect(page.getByTestId("draft-arena")).toBeVisible();
  await expect(page.getByTestId("draft-saved-list")).toContainText("Draft XI");
  // Tombol "Main vs AI" memainkan skuad draft apa adanya di match shell
  // utama (INTEGRATE-B) — bukan lagi sekadar tautan ke Quick Match.
  const playBtn = page.getByTestId("draft-play-vs-ai").first();
  await expect(playBtn).toBeVisible();
  await playBtn.click();
  await expect(page).toHaveURL(/\/match\/m-/, { timeout: 60000 });
  const prematch = page.getByTestId("prematch-screen");
  await expect(prematch).toBeVisible({ timeout: 30000 });
  await expect(prematch).toContainText("Draft XI");
  // Nama pemain draft yang benar — bukan pemain sintetis bernama ID.
  await expect(prematch).not.toContainText("draft-");

  expect(errors).toEqual([]);
});
