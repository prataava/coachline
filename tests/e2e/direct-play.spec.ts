// COACHLINE — E2E Direct Play (Gelombang 2).
//
// Membuktikan aksi input NYATA lewat engine live (bukan animasi):
// gerak → posisi berubah; oper → pemilik bola berganti; tembak →
// tembakan tepat sasaran dari aksi input; switch → pemain aktif
// berganti; bertahan → tombol kontekstual berubah; remap → tombol baru
// berfungsi; joystick virtual → gerak; full-time → hasil tersimpan sekali.
//
// Catatan: Quick Match (/play/quick) masih mengarahkan semua mode ke
// /match/[id] dan menandai Direct Play "Segera Hadir" (milik PLAYCENTER,
// tidak disentuh agen ini). Karena itu tes ini membuat konfigurasi lewat
// alur Quick Match yang sudah terbukti, lalu membuka rute Direct Play
// dengan matchId yang sama — rute Direct Play memaksa mode:"direct"
// saat createLiveMatch.
import { expect, test, type Page } from "@playwright/test";

const BASE_TIMEOUT = 240_000;

interface RootAttrs {
  activeId: string;
  activeX: number;
  activeY: number;
  ballOwner: string;
  ballX: number;
  ballY: number;
  attacking: boolean;
  shots: number;
  sot: number;
  scoreHome: number;
  scoreAway: number;
  phase: string;
  /** Detik pertandingan (waktu sim — kebal terhadap rAF yang melambat). */
  clock: number;
}

async function readRoot(page: Page): Promise<RootAttrs> {
  const el = page.getByTestId("direct-match-root");
  const get = async (name: string) =>
    (await el.getAttribute(name)) ?? "";
  return {
    activeId: await get("data-active-id"),
    activeX: Number(await get("data-active-x")) || 0,
    activeY: Number(await get("data-active-y")) || 0,
    ballOwner: await get("data-ball-owner"),
    ballX: Number(await get("data-ball-x")) || 0,
    ballY: Number(await get("data-ball-y")) || 0,
    attacking: (await get("data-attacking")) === "true",
    shots: Number(await get("data-shots")) || 0,
    sot: Number(await get("data-sot")) || 0,
    scoreHome: Number(await get("data-score-home")) || 0,
    scoreAway: Number(await get("data-score-away")) || 0,
    phase: await get("data-phase"),
    clock: Number(await get("data-clock-seconds")) || 0,
  };
}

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
  // Navigasi ke /match/[id] bisa lambat saat rute masih cold-compile
  // di dev server yang sedang padat.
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

test.setTimeout(BASE_TIMEOUT);

test("direct play: gerak, oper, tembak tepat sasaran, switch, bertahan", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  const matchId = await createMatchViaQuick(page);
  await openDirect(page, matchId);

  // Status controller (tidak ada controller di CI — teksnya harus ada).
  await expect(page.getByTestId("gamepad-status")).toContainText(
    "Tidak ada controller",
  );
  // Tampilkan kontrol sentuh agar tombol kontekstual bisa diperiksa
  // (di desktop tombol ini tersembunyi sampai diaktifkan).
  await page
    .getByRole("button", { name: "Tampilkan kontrol sentuh" })
    .click();
  // Menyerang saat kickoff: tombol PASS terlihat.
  await expect(page.getByTestId("direct-btn-pass")).toBeVisible({
    timeout: 10000,
  });

  // 1. GERAK: tahan D 2 detik → posisi x pemain aktif bertambah.
  let before = await readRoot(page);
  const startX = before.activeX;
  await page.keyboard.down("d");
  await page.waitForTimeout(2000);
  await page.keyboard.up("d");
  const afterMove = await readRoot(page);
  expect(
    afterMove.activeX,
    `pemain aktif harus bergerak ke kanan (awal ${startX}, akhir ${afterMove.activeX})`,
  ).toBeGreaterThan(startX + 0.5);

  // 2. OPER: tekan J → pemilik bola berganti.
  before = await readRoot(page);
  const ownerBefore = before.ballOwner;
  await page.keyboard.press("j");
  await expect
    .poll(async () => (await readRoot(page)).ballOwner, {
      timeout: 15000,
    })
    .not.toBe(ownerBefore);

  // 3. TEMBAK TEPAT SASARAN + 4. SWITCH + 5. BERTAHAN (kontekstual).
  // Loop permainan nyata: maju, oper, tembak; bila kehilangan bola,
  // kejar bola dan uji switch saat bertahan.
  let shotOnTarget = false;
  let goalScored = false;
  let switchTested = false;
  let defendButtonsSeen = false;
  let defendWindowsSeen = 0;
  let iterations = 0;
  const startedAt = Date.now();
  // Lanjut sampai SEMUA terbukti (tembakan tepat sasaran/gol + switch +
  // tombol bertahan) atau batas waktu/iterasi habis.
  while (
    Date.now() - startedAt < 240_000 &&
    iterations < 120 &&
    !((shotOnTarget || goalScored) && switchTested && defendButtonsSeen)
  ) {
    iterations += 1;
    const s = await readRoot(page);
    if (s.sot > 0) shotOnTarget = true;
    if (s.scoreHome > 0) goalScored = true;
    // JANGAN break di sini: tembakan/gol saja belum membuktikan switch +
    // bertahan — loop hanya boleh berhenti bila SEMUA terbukti (kondisi
    // while di atas) atau laga selesai. Break dini inilah yang membuat
    // tes ini flaky (V3: shot tercapai lalu gagal di switchTested).
    if (s.phase === "fulltime" || s.phase === "ended") break;

    if (!s.attacking) {
      // BERTAHAN: tombol kontekstual harus berubah (PRESS, bukan PASS).
      // Penguasaan bola bisa berbalik dalam hitungan detik — jadi tunggu
      // (poll) sampai 5 dtk; bila berbalik menyerang, coba lagi pada
      // jendela bertahan berikutnya.
      defendWindowsSeen += 1;
      if (!defendButtonsSeen) {
        try {
          await expect(page.getByTestId("direct-btn-press")).toBeVisible({
            timeout: 5000,
          });
          await expect(page.getByTestId("direct-btn-pass")).toHaveCount(0);
          defendButtonsSeen = true;
        } catch {
          // Berbalik menyerang sebelum PRESS sempat tampil.
        }
      }
      // SWITCH: pemain aktif harus berganti saat Tab ditekan.
      if (!switchTested) {
        const idBefore = s.activeId;
        await page.keyboard.press("Tab");
        await page.waitForTimeout(700);
        const idAfter = (await readRoot(page)).activeId;
        if (idAfter && idAfter !== idBefore) switchTested = true;
      }
      // Kejar bola: gerak ke arah bola.
      const dx = s.ballX - s.activeX;
      const dy = s.ballY - s.activeY;
      const hKey = dx > 1 ? "d" : dx < -1 ? "a" : null;
      const vKey = dy > 1 ? "s" : dy < -1 ? "w" : null;
      if (hKey) await page.keyboard.down(hKey);
      if (vKey) await page.keyboard.down(vKey);
      await page.waitForTimeout(700);
      if (hKey) await page.keyboard.up(hKey);
      if (vKey) await page.keyboard.up(vKey);
      // Coba tekel bila sudah dekat.
      if (Math.hypot(dx, dy) < 4) await page.keyboard.press("x");
    } else if (s.activeX >= 72) {
      // Dekat gawang → TEMBAK (L).
      await page.keyboard.press("l");
      await page.waitForTimeout(1500);
    } else {
      // Maju ke gawang; sesekali oper untuk memajukan bola.
      await page.keyboard.down("d");
      if (s.activeY > 38) await page.keyboard.down("w");
      if (s.activeY < 30) await page.keyboard.down("s");
      await page.waitForTimeout(1100);
      await page.keyboard.up("d");
      await page.keyboard.up("w");
      await page.keyboard.up("s");
      if (iterations % 4 === 0) {
        await page.keyboard.press("j");
        await page.waitForTimeout(900);
      }
    }
  }
  const final = await readRoot(page);
  if (final.sot > 0) shotOnTarget = true;
  if (final.scoreHome > 0) goalScored = true;

  expect(
    shotOnTarget || goalScored,
    `harus ada tembakan tepat sasaran atau gol dari aksi input ` +
      `(sot=${final.sot}, gol kandang=${final.scoreHome}, tembakan=${final.shots}, iterasi=${iterations})`,
  ).toBeTruthy();
  expect(
    switchTested,
    "switch pemain saat bertahan harus mengganti pemain aktif",
  ).toBeTruthy();
  expect(
    defendButtonsSeen,
    `tombol kontekstual bertahan (PRESS) harus pernah tampil ` +
      `(jendela bertahan terlihat ${defendWindowsSeen}x, iterasi=${iterations})`,
  ).toBeTruthy();

  expect(pageErrors, "tidak ada pageerror").toEqual([]);
  expect(consoleErrors, "tidak ada console error").toEqual([]);
});

test("direct play: remap tombol tembak lalu tombol baru berfungsi", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // Remap SHOOT dari L ke P di /play/controls.
  await page.goto("/play/controls");
  await expect(page.getByTestId("mapping-shoot")).toHaveText("L");
  await page.getByTestId("remap-shoot").click();
  await page.keyboard.press("p");
  await expect(page.getByTestId("mapping-shoot")).toHaveText("P");

  // Pertandingan sintetis; tembak dengan tombol baru P — tapi hanya saat
  // menyerang (shoot butuh penguasaan bola; sesudah kickoff bola bisa
  // liar/direbut beberapa detik). Tunggu jendela menyerang, lalu tekan P.
  const matchId = await seedDirectConfig(page, { durationMinutes: 10 });
  await openDirect(page, matchId);
  const remapStarted = Date.now();
  let shotDone = false;
  while (Date.now() - remapStarted < 90000 && !shotDone) {
    const s = await readRoot(page);
    if (s.shots > 0) {
      shotDone = true;
      break;
    }
    if (s.attacking) {
      await page.keyboard.press("p");
      await page.waitForTimeout(1200);
    } else {
      await page.waitForTimeout(1000);
    }
  }
  await expect
    .poll(async () => (await readRoot(page)).shots, { timeout: 5000 })
    .toBeGreaterThan(0);
});

test.describe("direct play mobile (sentuh)", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

  test("direct play: joystick virtual + tombol sentuh di landscape Android", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const matchId = await seedDirectConfig(page, { durationMinutes: 10 });
    await openDirect(page, matchId);

    // Joystick tampil otomatis di perangkat sentuh.
    const stick = page.getByTestId("virtual-joystick");
    await expect(stick).toBeVisible({ timeout: 10000 });

    // Tunggu hingga tim home menguasai bola DAN pemain aktif stabil:
    // operan kickoff sering diperebutkan beberapa detik (bola liar /
    // direbut lawan), jadi jam sim saja tidak cukup — pemain aktif harus
    // sama pada dua sampel berurutan.
    let stable: { id: string; x: number } | null = null;
    const settleStarted = Date.now();
    while (Date.now() - settleStarted < 90000 && !stable) {
      const s1 = await readRoot(page);
      if (s1.attacking && s1.activeId) {
        await page.waitForTimeout(1500);
        const s2 = await readRoot(page);
        if (s2.attacking && s2.activeId === s1.activeId) {
          stable = { id: s2.activeId, x: s2.activeX };
        }
      } else {
        await page.waitForTimeout(1000);
      }
    }
    expect(stable, "pemain aktif harus stabil setelah kickoff").not.toBeNull();
    const settled = await readRoot(page);
    expect(settled.activeId).toBe(stable!.id);

    // Seret joystick ke kanan → pemain aktif bergerak ke kanan.
    // (Bila pembawa bola berganti di tengah drag, ulangi sekali dengan
    // pemain yang baru — pengukurannya harus pada pemain yang sama.)
    const dragRight = async () => {
      const box = await stick.boundingBox();
      expect(box).not.toBeNull();
      const cx = box!.x + box!.width / 2;
      const cy = box!.y + box!.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + 55, cy, { steps: 8 });
      await page.waitForTimeout(1800);
      await page.mouse.up();
    };
    const before = await readRoot(page);
    expect(
      before.activeId,
      "pemain aktif harus stabil setelah kickoff",
    ).toBe(stable!.id);
    await dragRight();
    let after = await readRoot(page);
    if (after.activeId !== before.activeId) {
      const before2 = await readRoot(page);
      await dragRight();
      after = await readRoot(page);
      expect(
        after.activeX,
        `joystick kanan harus menggerakkan pemain (awal ${before2.activeX}, akhir ${after.activeX})`,
      ).toBeGreaterThan(before2.activeX + 0.5);
    } else {
      expect(
        after.activeX,
        `joystick kanan harus menggerakkan pemain (awal ${before.activeX}, akhir ${after.activeX})`,
      ).toBeGreaterThan(before.activeX + 0.5);
    }

    // Tap tombol SHOOT (sentuhan nyata) → tembakan tercatat.
    // Tunggu jendela menyerang (bola bisa hilang saat drag): begitu
    // menyerang, tap SHOOT; ulangi sampai tembakan tercatat (maks 60 dtk).
    const shootBtn = page.getByTestId("direct-btn-shoot");
    let shotDone = false;
    const shootStarted = Date.now();
    while (Date.now() - shootStarted < 60000 && !shotDone) {
      const s = await readRoot(page);
      if (s.shots > 0) {
        shotDone = true;
        break;
      }
      if (s.attacking) {
        const pt = await shootBtn.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        await page.touchscreen.tap(pt.x, pt.y);
        await page.waitForTimeout(1200);
      } else {
        await page.waitForTimeout(1000);
      }
    }
    await expect
      .poll(async () => (await readRoot(page)).shots, { timeout: 5000 })
      .toBeGreaterThan(0);
  });
});

test("direct play: full-time menyimpan hasil sekali (idempotent)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const matchId = await seedDirectConfig(page, { durationMinutes: 2 });
  await openDirect(page, matchId);
  // Percepat 8x: laga 2 menit sim selesai dalam ~20 detik nyata.
  await page.getByRole("button", { name: "8x", exact: true }).click();
  await expect(page.getByText("Full-time", { exact: false }).first()).toBeVisible({
    timeout: 120000,
  });
  await expect(page.getByText("satu matchId = satu hasil")).toBeVisible();

  const countResults = async () => {
    const stored = await page.evaluate(() =>
      localStorage.getItem("coachline:match-results"),
    );
    const results = JSON.parse(stored as string) as { matchId: string }[];
    return results.filter((r) => r.matchId === matchId).length;
  };
  expect(await countResults()).toBe(1);
  await page.reload();
  await expect(page.getByTestId("direct-score")).toBeVisible();
  expect(await countResults()).toBe(1);
});
