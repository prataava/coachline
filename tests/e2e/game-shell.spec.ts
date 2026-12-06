// COACHLINE Phase 3 — E2E game shell (INTRO-MENU).
// Alur: intro tampil → Skip Intro → main menu fullscreen → PLAY →
// mode selector tampil → pilih Manager Career → layar career-wizard
// (atau loading jujur) → back konsisten. 0 console/page error.
import { expect, test } from "@playwright/test";

test("game shell: intro -> skip -> menu -> PLAY -> modes -> manager career -> back", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  // 1. Pengguna baru: intro tampil (localStorage bersih).
  await page.goto("/");
  await expect(page.getByTestId("intro")).toBeVisible();
  await expect(page.getByTestId("skip-intro")).toBeVisible();

  // 2. Skip Intro -> layar judul kaca -> Enter -> main menu fullscreen.
  await page.getByTestId("skip-intro").click();
  await expect(page.getByTestId("title-screen")).toBeVisible();
  await page.getByTestId("title-enter").click();
  const menu = page.getByTestId("main-menu");
  await expect(menu).toBeVisible();
  await expect(page.getByTestId("menu-play")).toBeVisible();
  // CONTINUE jujur disabled bila belum ada save + alasan ditampilkan.
  await expect(page.getByTestId("menu-continue")).toBeDisabled();
  await expect(page.getByTestId("continue-note")).toBeVisible();
  // Tidak ada chrome website di root game.
  await expect(page.getByRole("navigation", { name: "Navigasi utama" })).toHaveCount(0);

  // 3. PLAY -> mode selector tampil (9 mode).
  await page.getByTestId("menu-play").click();
  await expect(page.getByTestId("mode-selector")).toBeVisible();
  for (const id of [
    "manager-career",
    "player-career",
    "myclub",
    "quickplay",
    "online",
    "challenge",
    "training",
    "watch",
    "legends",
  ]) {
    await expect(page.getByTestId(`mode-${id}`)).toBeVisible();
  }

  // 4. Online kini membuka layar NYATA di dalam shell (INTEGRATE-A F3):
  // Draft Arena lokal + Private Room; vs pemain nyata tetap jujur
  // "Segera Hadir — Butuh Server" di dalam layar online itu sendiri.
  await page.getByTestId("mode-online").click();
  await expect(page.getByTestId("mode-enter")).toBeVisible();
  await page.getByTestId("mode-enter").click();
  await expect(page.getByTestId("game-online-screen")).toBeVisible();
  await expect(page.getByTestId("placeholder-screen")).toHaveCount(0);
  await page.getByTestId("game-back").click();
  await expect(page.getByTestId("mode-selector")).toBeVisible();

  // 5. Manager Career -> layar career-wizard NYATA di dalam shell
  // (INTEGRATE-A F3 — bukan lagi placeholder; wizard 13 langkah).
  await page.getByTestId("mode-manager-career").click();
  await expect(page.getByTestId("mode-enter")).toBeVisible();
  await page.getByTestId("mode-enter").click();
  await expect(page.getByTestId("career-type-club")).toBeVisible();
  await expect(page.getByTestId("placeholder-screen")).toHaveCount(0);

  // 6. Back konsisten: wizard -> modes -> menu.
  await page.getByTestId("game-back").click();
  await expect(page.getByTestId("mode-selector")).toBeVisible();
  await page.getByTestId("game-back").click();
  await expect(page.getByTestId("main-menu")).toBeVisible();

  // 7. Pengguna lama: intro di-skip otomatis (seen-intro tersimpan).
  await page.reload();
  await expect(page.getByTestId("intro")).toHaveCount(0);
  await expect(page.getByTestId("main-menu")).toBeVisible();

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("game shell: visual check — screenshots intro/menu/modes", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.getByTestId("intro")).toBeVisible();
  // Tunggu fase stadium (lampu + pemain + sorakan) sebelum memotret.
  // Intro selesai otomatis di 6.000 ms — jeda 3.000 ms memberi margin
  // agar klik Skip mendarat sebelum intro habis (screenshot di VM
  // lambat bisa makan ~1 dtk; jeda 4.200 ms sebelumnya mepet).
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "/tmp/coachline-p3-shots/intro.png" });
  // Lewati intro via Escape (Intro menangani keydown Escape) — bukan
  // klik tombol Skip: di VM lambat, screenshot bisa makan waktu
  // sehingga intro 6 detik keburu selesai dan tombolnya ter-detach
  // sebelum klik mendarat. Escape aman di kedua kondisi: bila intro
  // masih tampil ia di-skip; bila sudah selesai, menu sudah terlihat.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("main-menu")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/tmp/coachline-p3-shots/menu.png" });
  await page.getByTestId("menu-play").click();
  await expect(page.getByTestId("mode-selector")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/tmp/coachline-p3-shots/modes.png" });
});

test("game shell: keyboard navigasi mode selector", async ({ page }) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  await page.goto("/");
  await page.getByTestId("skip-intro").click();
  await page.getByTestId("title-enter").click();
  await page.getByTestId("menu-play").click();
  await expect(page.getByTestId("mode-selector")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("mode-player-career")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("mode-manager-career")).toHaveAttribute(
    "aria-selected",
    "true",
  );

  expect(pageErrors).toEqual([]);
});
