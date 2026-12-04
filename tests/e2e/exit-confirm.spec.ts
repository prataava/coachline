// COACHLINE — E2E Konfirmasi Keluar dua langkah (in-app).
//
// Membuktikan tombol "Keluar" berfungsi tanpa window.confirm — yang bisa
// mengembalikan false tanpa aksi user (auto-dismiss / iframe tanpa
// allow-modals / dialog berulang) sehingga tombol terlihat mati total:
// - r1 /match/[id]: klik Keluar → tombol jadi "Yakin keluar?" → klik lagi → /play.
// - r2 /match/direct/[id]: sama dari toolbar.
// - r2 jeda: overlay "Jeda" kini punya tombol Keluar sendiri; dua klik → /play.
// - Meta-line stadion (QuickPlay): nama stadion panjang terpotong maks 2 baris.
import { expect, test, type Page } from "@playwright/test";

const BASE_TIMEOUT = 240_000;

/** Alur Quick Match sampai START MATCH; kembalikan matchId. */
async function createMatchViaQuick(page: Page): Promise<string> {
  await page.goto("/play/quick");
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
  await page.getByRole("button", { name: "Beginner" }).click();
  await page.getByTestId("next-step").click(); // → mode
  await page.getByTestId("next-step").click(); // → line-up
  await expect(page.getByText("Starting XI: 11/11")).toBeVisible();
  await page.getByTestId("next-step").click(); // → ringkasan
  await expect(page.getByText("Arsenal vs Liverpool")).toBeVisible();
  await page.getByTestId("start-match").click();
  await expect(page).toHaveURL(/\/match\/m-/, { timeout: 60000 });
  const matchId = page.url().split("/match/")[1];
  expect(matchId.startsWith("m-")).toBeTruthy();
  return matchId;
}

/** Seed konfigurasi Direct Play sintetis langsung ke localStorage. */
async function seedDirectConfig(
  page: Page,
  opts: { durationMinutes: number; seed?: number },
): Promise<string> {
  const matchId = `m-direct-e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const tactics = {
    formation: "4-4-2",
    mentality: "balanced",
    tempo: 0.5,
    width: 0.5,
    passingDirectness: 0.4,
    pressing: 0.5,
    defensiveLine: 0.5,
    lineOfEngagement: 0.5,
    tackling: "normal",
    offsideTrap: false,
    counterPress: false,
    counterAttack: false,
    gkJoinAttack: false,
    urgency: 0.5,
  };
  const team = (clubId: string, name: string) => ({
    clubId,
    name,
    lineup: Array.from({ length: 11 }, (_, i) => `${clubId}-p${i}`),
    bench: [],
    formation: "4-4-2",
  });
  const config = {
    home: team("premier-league:arsenal", "Arsenal"),
    away: team("premier-league:liverpool", "Liverpool"),
    tactics,
    awayTactics: tactics,
    difficulty: "beginner",
    durationMinutes: opts.durationMinutes,
    stadium: "Stadion Utama",
    weather: "clear",
    seed: opts.seed ?? 7,
    mode: "direct",
    source: "quick",
  };
  await page.goto("/play");
  const args: [string, unknown] = [matchId, config];
  await page.evaluate(([id, cfg]: [string, unknown]) => {
    localStorage.setItem(`coachline:match-config:${id}`, JSON.stringify(cfg));
  }, args);
  return matchId;
}

async function openDirect(page: Page, matchId: string) {
  await page.goto(`/match/direct/${matchId}`);
  await expect(page.getByTestId("direct-pitch-canvas")).toBeVisible();
  await expect(page.getByTestId("direct-score")).toBeVisible();
  // Jam berjalan (bukan 00:00 statis).
  await expect(page.getByTestId("direct-clock")).not.toHaveText("00:00", {
    timeout: 15000,
  });
}

/** Klik mode sampai aria-pressed true (klik pre-hydration bisa hilang). */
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

/** Klik "Lanjut →" sampai langkah berikutnya tampil (judul langkah). */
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

test.setTimeout(BASE_TIMEOUT);

test("r1: Keluar dua langkah → /play", async ({ page }) => {
  await createMatchViaQuick(page);
  // Prematch: konfirmasi Starting XI + team talk, lalu mulai.
  await expect(page.getByTestId("prematch-screen")).toBeVisible();
  await page.getByTestId("prematch-talk-passionate").click();
  await page.getByTestId("prematch-start").click();
  await expect(page.getByTestId("match-clock")).not.toHaveText("00:00");

  // Klik pertama: tombol berubah jadi "Yakin keluar?", belum navigasi.
  await page
    .getByRole("button", { name: "Keluar", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Yakin keluar?" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/match\/m-/);

  // Klik kedua: navigasi ke /play.
  await page.getByRole("button", { name: "Yakin keluar?" }).click();
  await expect(page).toHaveURL(/\/play/, { timeout: 15000 });
});

test("r2: Keluar dua langkah dari toolbar → /play", async ({ page }) => {
  const matchId = await seedDirectConfig(page, { durationMinutes: 10 });
  await openDirect(page, matchId);

  await page
    .getByRole("button", { name: "Keluar", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Yakin keluar?" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/match\/direct\//);

  await page.getByRole("button", { name: "Yakin keluar?" }).click();
  await expect(page).toHaveURL(/\/play/, { timeout: 15000 });
});

test("r2: Keluar dari overlay jeda → /play", async ({ page }) => {
  const matchId = await seedDirectConfig(page, { durationMinutes: 10 });
  await openDirect(page, matchId);

  // Jeda lewat tombol pause; overlay "Jeda" muncul dengan tombol Keluar.
  await page.getByTestId("direct-pause").click();
  const overlay = page.locator(".fixed.inset-0.z-30");
  await expect(overlay.getByText("Jeda", { exact: true })).toBeVisible();
  await expect(
    overlay.getByRole("button", { name: "Keluar", exact: true }),
  ).toBeVisible();

  // Klik pertama di overlay: konfirmasi; klik kedua: navigasi ke /play.
  await overlay
    .getByRole("button", { name: "Keluar", exact: true })
    .click();
  await expect(
    overlay.getByRole("button", { name: "Yakin keluar?" }),
  ).toBeVisible();
  await overlay.getByRole("button", { name: "Yakin keluar?" }).click();
  await expect(page).toHaveURL(/\/play/, { timeout: 15000 });
});

test("quickplay: meta stadion wrap maks 2 baris", async ({ page }) => {
  // Layar QuickPlayScreen (dengan .qp-club-meta) ada di /game/quickplay,
  // bukan di wizard /play/quick — dan daftar klub baru tampil di
  // Langkah 2 setelah mode dipilih.
  await page.goto("/game/quickplay");
  await expect(
    page.getByRole("heading", { name: "Quick Play" }),
  ).toBeVisible();
  await expect(page.getByTestId("quickplay-screen")).toBeVisible();
  await clickMode(page, "qp-mode-friendly");
  await clickNext(page, "Langkah 2 — Pilih tim kandang");

  // Daftar klub dimuat asinkron (database besar) — cari dulu agar kartu
  // klub tampil, baru periksa meta-nya.
  await page.getByTestId("club-search-home").fill("Arsenal");
  const meta = page.locator(".qp-club-meta").first();
  await expect(meta).toBeVisible({ timeout: 30000 });
  // Kartu klub pertama: meta "stadion · liga" tidak lagi nowrap/ellipsis
  // satu baris — CSS clamp membatasi maks 2 baris. (Catatan: Chrome
  // menghitung display -webkit-box sebagai "flow-root" saat line-clamp
  // aktif, jadi yang dibuktikan adalah properti clamp-nya sendiri.)
  const styles = await meta.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      whiteSpace: cs.whiteSpace,
      lineClamp: cs.getPropertyValue("-webkit-line-clamp"),
      boxOrient: cs.getPropertyValue("-webkit-box-orient"),
      overflow: cs.overflow,
    };
  });
  expect(styles.whiteSpace).toBe("normal");
  expect(styles.lineClamp).toBe("2");
  expect(styles.boxOrient).toBe("vertical");
  expect(styles.overflow).toBe("hidden");
});
