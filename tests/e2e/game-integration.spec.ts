// COACHLINE — E2E INTEGRATE-A (F0–F4, Gelombang 2B resume).
// (a) Karier legacy (coachline:career) → Continue di MainMenu → panel
//     migrasi satu klik → hub tampil dengan data legacy (key lama utuh).
// (b) Go To Match: Continue memajukan tanggal ke hari pertandingan →
//     tombol aktif → klik → sampai di Play Center (/play).
// (c) Komponen shell ter-render: Splash + Loading saat boot,
//     OrientationGate di portrait TANPA dismiss (B1-A: putar ke
//     landscape untuk lanjut, tidak ada "Lanjutkan dalam Portrait").
// (d) Route lama dibuka dari shell (?shell=1): tanpa Nav website,
//     tombol Back to Title berfungsi kembali ke "/".
// (e) Fixture 5 pekan konsisten antar reload + klasemen manajer tetap
//     0 poin/0 laga sebelum ada hasil nyata yang dimainkan.
import { expect, test } from "@playwright/test";

const LEGACY_CAREER = {
  manager: {
    name: "Pelatih Lama",
    age: 40,
    nationality: "Indonesia",
    gender: "Pria",
    leadership: "Motivator",
    philosophy: "possession",
    experience: "Tanpa Pengalaman",
    license: "Lisensi B",
    reputation: 55,
    outfit: "formal",
    languages: ["Indonesia"],
    skinTone: "#c98f5f",
    hairStyle: "Pendek",
    hairColor: "#171412",
    heightCm: 178,
    build: "Rata-rata",
  },
  contract: {
    clubId: "premier-league:arsenal",
    salaryPerYear: 1000000,
    durationYears: 3,
    leagueTarget: "Juara liga",
    cupTarget: "Semifinal",
    youthTarget: "Mainkan 2 pemain muda",
    bonus: "-",
    releaseClause: "-",
  },
  season: "2026/27",
  lineup: {},
  bench: [],
  tactics: [],
  activeTacticId: null,
  trainingSchedule: { days: [] },
  playerDevelopment: {},
  week: 10,
  log: [{ week: 9, text: "Menang 2–0 atas Chelsea." }],
  settledMatchIds: ["m-1", "m-2"],
  leagueTable: {
    "premier-league:arsenal": {
      clubId: "premier-league:arsenal",
      name: "Arsenal",
      played: 2,
      won: 2,
      drawn: 0,
      lost: 0,
      goalsFor: 4,
      goalsAgainst: 1,
      points: 6,
    },
  },
  boardConfidence: 70,
};

async function seedLegacy(page: import("@playwright/test").Page) {
  await page.goto("/", { waitUntil: "commit" });
  await page.evaluate((career) => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem("coachline:career", JSON.stringify(career));
  }, LEGACY_CAREER);
  await page.reload();
}

async function skipIntro(page: import("@playwright/test").Page) {
  // Boot: splash (700 ms) + loading (fetch liga nyata) → intro.
  await expect(page.getByTestId("intro")).toBeVisible({ timeout: 20000 });
  await page.getByTestId("skip-intro").click();
  // R2 (ROMBAK TOTAL gelombang 2): intro selesai -> layar JUDUL kaca
  // (bukan langsung menu); Enter di judul -> main menu.
  await expect(page.getByTestId("title-screen")).toBeVisible();
  await page.getByTestId("title-enter").click();
  await expect(page.getByTestId("main-menu")).toBeVisible();
}

async function migrateLegacy(page: import("@playwright/test").Page) {
  // Continue (MainMenu) membaca karier legacy → hub menawarkan migrasi.
  await expect(page.getByTestId("menu-continue")).toBeEnabled();
  await expect(page.getByTestId("menu-continue")).toContainText("Pelatih Lama");
  await page.getByTestId("menu-continue").click();
  await expect(
    page.getByTestId("legacy-migration-panel"),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("migration-manager-name")).toHaveText(
    "Pelatih Lama",
  );
  await page.getByTestId("migrate-legacy-career").click();
  await expect(page.getByTestId("career-hub")).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId("hub-club-name")).toHaveText("Arsenal");
  await expect(page.getByTestId("hub-manager-name")).toHaveText("Pelatih Lama");
}

function trackErrors(page: import("@playwright/test").Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  return { consoleErrors, pageErrors };
}

test("(a) legacy career → Continue → migrasi 1 klik → hub dengan data legacy", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { consoleErrors, pageErrors } = trackErrors(page);
  await seedLegacy(page);
  await skipIntro(page);
  await migrateLegacy(page);
  // Key lama TIDAK dihapus oleh migrasi.
  const legacyStillThere = await page.evaluate(
    () => window.localStorage.getItem("coachline:career") !== null,
  );
  expect(legacyStillThere).toBe(true);
  // Karier game baru tersimpan + aktif.
  const gameSaved = await page.evaluate(
    () => window.localStorage.getItem("coachline:game:career:slots") !== null,
  );
  expect(gameSaved).toBe(true);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("(b) Go To Match aktif di hari pertandingan → klik → Play Center", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { consoleErrors, pageErrors } = trackErrors(page);
  await seedLegacy(page);
  await skipIntro(page);
  await migrateLegacy(page);

  // Minggu 10 legacy → tanggal game 2026-09-02 (Rabu): belum matchday.
  await expect(page.getByTestId("hub-go-to-match")).toBeDisabled();
  // Continue memajukan langsung ke hari pertandingan berikutnya.
  await page.getByTestId("hub-continue").click();
  await expect(page.getByTestId("hub-go-to-match")).toBeEnabled({
    timeout: 15000,
  });
  await page.getByTestId("hub-go-to-match").click();
  await expect(page).toHaveURL(/\/play/, { timeout: 15000 });
  // Go To Match dibuka dalam mode shell: tanpa Nav website, ada
  // GameLegacyWrapper + Back to Title kembali ke game entry.
  await expect(page.getByTestId("game-legacy-wrapper")).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Navigasi utama" }),
  ).toHaveCount(0);
  await page.getByTestId("back-to-title").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 20000 });
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("(c) shell ter-render: splash + loading saat boot; orientation gate di portrait", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { consoleErrors, pageErrors } = trackErrors(page);
  await page.goto("/", { waitUntil: "commit" });
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.reload({ waitUntil: "commit" });
  // Splash brand tampil di awal boot.
  await expect(page.getByTestId("splash-screen")).toBeVisible({
    timeout: 5000,
  });
  // Loading dengan progres nyata (fetch liga) tampil sesudah splash.
  await expect(page.getByTestId("loading-screen")).toBeVisible({
    timeout: 10000,
  });
  await expect(page.getByTestId("intro")).toBeVisible({ timeout: 20000 });
  // Root game: tidak ada Nav website di DOM.
  await expect(
    page.getByRole("navigation", { name: "Navigasi utama" }),
  ).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("(c2) portrait → orientation gate tanpa dismiss; putar → gate hilang", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  // Di headless Chromium, screen.orientation.lock() ADA dan resolve
  // (no-op) sehingga gate tidak pernah tampil — itu perilaku benar di
  // perangkat yang lock-nya berhasil, tapi bukan cabang yang diuji di
  // sini. Nonaktifkan API lock agar cabang fallback (instruksi rotasi)
  // teruji deterministik, seperti di browser tanpa lock (mis. iOS Safari).
  await page.addInitScript(() => {
    try {
      Object.defineProperty(window.screen.orientation, "lock", {
        value: undefined,
        configurable: true,
      });
    } catch {
      // Bila tidak bisa di-stub, gate tetap diuji apa adanya.
    }
  });
  const { consoleErrors, pageErrors } = trackErrors(page);
  await page.goto("/", { waitUntil: "commit" });
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.reload({ waitUntil: "commit" });
  await expect(page.getByTestId("orientation-gate")).toBeVisible({
    timeout: 10000,
  });
  // B1-A: TIDAK ADA lagi tombol "Lanjutkan dalam Portrait" — portrait
  // = instruksi putar, tanpa jalan masuk ke game portrait yang rusak.
  await expect(
    page.getByRole("button", { name: "Lanjutkan dalam Portrait" }),
  ).toHaveCount(0);
  // "Coba Lagi" (coba kunci landscape ulang) tetap ada.
  await expect(
    page.getByRole("button", { name: "Coba Lagi" }),
  ).toBeVisible();
  // Putar ke landscape → gate hilang sendiri, intro tampil.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByTestId("orientation-gate")).toHaveCount(0);
  await expect(page.getByTestId("intro")).toBeVisible({ timeout: 20000 });
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("(d) route lama dari shell: tanpa Nav + Back to Title berfungsi", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { consoleErrors, pageErrors } = trackErrors(page);
  await seedLegacy(page);
  await skipIntro(page);
  await migrateLegacy(page);

  // Dari hub → seksi Tactics → buka editor taktik (link ?shell=1).
  // Navigasi /tactics di dev bisa >5 dtk saat rute masih cold-compile
  // di bawah beban paralel (V3 mengukur 4.632 ms single-worker saat VM
  // padat) — jendela toHaveURL default 5 dtk terlalu sempit, bukan bug
  // produk. Anggaran 30 dtk untuk kedua navigasi di tes ini.
  await page.getByTestId("hub-nav-Tactics").click();
  await page.getByRole("link", { name: /Buka Editor Taktik/ }).click();
  await expect(page).toHaveURL(/\/tactics\?shell=1/, { timeout: 30000 });
  await expect(page.getByTestId("game-legacy-wrapper")).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Navigasi utama" }),
  ).toHaveCount(0);
  await page.getByTestId("back-to-title").click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30000 });
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 20000 });

  // Rute lama langsung (tanpa ?shell=1) tetap menampilkan Nav.
  await page.goto("/squad");
  await expect(
    page.getByRole("navigation", { name: "Navigasi utama" }),
  ).toHaveCount(1);
  await expect(page.getByTestId("game-legacy-wrapper")).toBeVisible();
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("(e) fixture 5 pekan konsisten + klasemen manajer hanya berubah dari hasil nyata", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { consoleErrors, pageErrors } = trackErrors(page);
  await seedLegacy(page);
  await skipIntro(page);
  await migrateLegacy(page);

  const fixturesBefore = await page
    .getByTestId("hub-upcoming-fixtures")
    .textContent();
  expect(fixturesBefore).toBeTruthy();
  await page.reload();
  await expect(page.getByTestId("career-hub")).toBeVisible({
    timeout: 20000,
  });
  const fixturesAfter = await page
    .getByTestId("hub-upcoming-fixtures")
    .textContent();
  expect(fixturesAfter).toBe(fixturesBefore);

  // Klasemen manajer: klasemen parsial legacy (6 poin, 2 laga) dibawa
  // sebagai titik awal — dan TIDAK berubah dari simulasi: setelah
  // Continue ke matchday tanpa memainkan laga, poin + laga manajer
  // tetap 6 poin / 2 laga (posisi bisa bergeser karena klub lain
  // memainkan pekannya — yang diuji di sini adalah angka manajer).
  const pointsBefore = await page
    .getByTestId("hub-league-position")
    .textContent();
  expect(pointsBefore).toContain("6 poin");
  expect(pointsBefore).toContain("2 laga dimainkan");
  await page.getByTestId("hub-continue").click();
  await expect(page.getByTestId("hub-go-to-match")).toBeEnabled({
    timeout: 15000,
  });
  const pointsAfter = await page
    .getByTestId("hub-league-position")
    .textContent();
  expect(pointsAfter).toContain("6 poin");
  expect(pointsAfter).toContain("2 laga dimainkan");
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("(g) semua 9 mode membuka layar NYATA di dalam shell (F3)", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const { consoleErrors, pageErrors } = trackErrors(page);
  await page.goto("/", { waitUntil: "commit" });
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.reload();
  await skipIntro(page);
  await page.getByTestId("menu-play").click();
  await expect(page.getByTestId("mode-selector")).toBeVisible();

  // mode id -> penanda layar nyata di dalam shell.
  const modes: [string, string][] = [
    ["manager-career", "career-type-club"],
    ["player-career", "pc-name"],
    ["myclub", "myclub-name"],
    ["quickplay", "quickplay-screen"],
    ["online", "game-online-screen"],
    ["challenge", "challenge-screen"],
    ["training", "training-screen"],
    ["watch", "watch-screen"],
    ["legends", "legends-page"],
  ];
  for (const [modeId, screenTestId] of modes) {
    await page.getByTestId(`mode-${modeId}`).click();
    await expect(page.getByTestId("mode-enter")).toBeVisible();
    await page.getByTestId("mode-enter").click();
    await expect(page.getByTestId(screenTestId)).toBeVisible({
      timeout: 20000,
    });
    // Tidak ada placeholder mati di layar mode mana pun.
    await expect(page.getByTestId("placeholder-screen")).toHaveCount(0);
    await page.getByTestId("game-back").click();
    await expect(page.getByTestId("mode-selector")).toBeVisible({
      timeout: 15000,
    });
  }
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("(f) settings: density Compact mengubah layout + tersimpan setelah reload", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { consoleErrors, pageErrors } = trackErrors(page);
  await page.goto("/", { waitUntil: "commit" });
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.reload();
  await skipIntro(page);
  await page.getByTestId("menu-settings").click();
  await expect(page.getByTestId("settings-screen")).toBeVisible();
  // Kepadatan UI hanya dirender di kategori Tampilan (default = Grafis).
  await page.getByTestId("settings-category-tampilan").click();
  await page.getByTestId("ui-density-compact").click();
  await expect(page.getByTestId("ui-density-current")).toHaveText("compact");
  await expect(page.getByTestId("game-screen")).toHaveAttribute(
    "data-ui-density",
    "compact",
  );
  // Kartu kualitas grafis hanya dirender di kategori Grafis.
  await page.getByTestId("settings-category-grafis").click();
  await page.getByTestId("graphics-mode-low").click();
  await expect(page.getByTestId("graphics-current")).toContainText("low");
  await page.reload();
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 20000 });
  await page.getByTestId("menu-settings").click();
  // Setelah reload kategori kembali ke default (Grafis) — buka Tampilan
  // dulu sebelum membaca nilai kepadatan yang tersimpan.
  await page.getByTestId("settings-category-tampilan").click();
  await expect(page.getByTestId("ui-density-current")).toHaveText("compact");
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
