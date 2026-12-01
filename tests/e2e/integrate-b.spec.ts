// COACHLINE — E2E INTEGRATE-B (Gelombang 3).
// 1) Draft Arena (seeded) → "Main vs AI" → match shell memakai pemain
//    draft apa adanya (nama benar) + laga berjalan.
// 2) Transisi GameScreen (AnimatePresence) + density Compact/Standard/
//    Expanded + suara (toggle persist + WebAudio bisa resume).
// 3) Tidak ada overflow horizontal di layar game pada 1280×720,
//    1920×1080, dan 844×390 (landscape 390×844).
// 0 console/page error di semua tes.
import { expect, test, type Page } from "@playwright/test";

const SHOTS = `${process.env.HOME ?? ""}/workspace/coachline-phase3/shots/integrate-b`;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function noHorizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth - window.innerWidth;
  });
}

test("Draft (seeded) → Main vs AI: nama draft benar di match shell + laga berjalan", async ({
  page,
}) => {
  // Alur panjang (fetch index 7.977 pemain + reload + setup match vs AI
  // + kompilasi /match di dev): anggaran 30 dtk default tidak cukup —
  // tombol "Buka Draft Arena" disabled sampai hydration selesai, dan
  // klik menunggu tombol enabled. Bukan bug produk.
  test.setTimeout(180_000);
  const errors = collectErrors(page);

  // Seed satu skuad draft tersimpan dari database nyata (tanpa 11 klik UI).
  const res = await page.request.get("/data/players-index.json");
  expect(res.ok()).toBeTruthy();
  const index = (await res.json()) as {
    players: Array<{
      id: string;
      name: string;
      clubId: string | null;
      leagueId: string | null;
      position: string;
      detail: string;
      number: number | null;
      nationality: string;
      age: number | null;
      overall: number;
    }>;
  };
  const slots: string[] = ["GK", "DF", "DF", "DF", "DF", "MF", "MF", "MF", "MF", "FW", "FW"];
  const used = new Set<string>();
  const picks: Array<{ slotIndex: number; playerId: string }> = [];
  const players: Array<Record<string, unknown>> = [];
  for (let i = 0; i < slots.length; i++) {
    const cand = index.players
      .filter((p) => p.position === slots[i] && !used.has(p.id))
      .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name))[0];
    expect(cand, `tidak ada pemain ${slots[i]} di index`).toBeTruthy();
    used.add(cand!.id);
    picks.push({ slotIndex: i, playerId: cand!.id });
    players.push({
      id: cand!.id,
      name: cand!.name,
      clubId: cand!.clubId,
      leagueId: cand!.leagueId,
      position: cand!.position,
      detail: cand!.detail,
      number: cand!.number,
      nationality: cand!.nationality,
      age: cand!.age,
      overall: cand!.overall,
    });
  }
  const gkName = players[0].name as string;
  await page.goto("/game/online");
  await page.evaluate(
    ({ picks: pk, players: pl }) => {
      const record = {
        id: "draft-e2e-1",
        name: "Draft E2E",
        formationId: "4-4-2",
        picks: pk,
        players: pl,
        avgOverall: 80,
        createdAt: new Date().toISOString(),
      };
      window.localStorage.setItem(
        "coachline:game:draft:squads",
        JSON.stringify([record]),
      );
    },
    { picks, players },
  );
  await page.reload();
  await page.getByTestId("draft-arena-open").click();
  await expect(page.getByTestId("draft-arena")).toBeVisible();
  await expect(page.getByTestId("draft-saved-list")).toContainText("Draft E2E");

  await page.getByTestId("draft-play-vs-ai").first().click();
  await expect(page).toHaveURL(/\/match\/m-/, { timeout: 60000 });
  const prematch = page.getByTestId("prematch-screen");
  await expect(prematch).toBeVisible({ timeout: 30000 });
  await expect(prematch).toContainText("Draft E2E");
  // Kiper draft tampil dengan nama asli — bukan ID / pemain sintetis.
  await expect(prematch).toContainText(gkName);
  await expect(prematch).not.toContainText("draft-");

  await expect(page.getByTestId("prematch-start")).toBeEnabled({ timeout: 30000 });
  await page.getByTestId("prematch-start").click();
  await expect.poll(
    async () => page.getByTestId("match-clock").innerText(),
    { timeout: 30000 },
  ).not.toContain("00:00");
  expect(errors).toEqual([]);
});

test("Transisi + density + suara di GameScreen", async ({ page }) => {
  // Anggaran 30 dtk default tidak cukup: 34,6 dtk di server hangat (V3)
  // — alur panjang (intro 6 dtk + settings ×3 density + reload + intro
  // ulang). Anggaran 300 dtk mengikuti preseden Draft Arena.
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto("/");
  // Intro selesai otomatis (≤6 dtk) → main menu. Anggaran 30 dtk:
  // kompilasi awal / + splash + loading + intro 6 dtk melebihi 15 dtk
  // di dev server VM ini (gagal di 122 saat server dingin).
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 30000 });

  // Transisi menu → settings → kembali → mode selector → kembali.
  await page.getByTestId("menu-settings").click();
  await expect(page.getByTestId("settings-screen")).toBeVisible();
  await expect(page.getByTestId("game-screen")).toHaveAttribute("data-screen", "settings");

  // Density: ketiga nilai mengubah kelas root + padding nyata.
  // Kepadatan UI hanya dirender di kategori Tampilan (default = Grafis).
  // Padding NYATA-nya hidup di tile menu utama: aturan CSS .cl-density-*
  // hanya menyasar .cl-menu-tile dkk — padding layar Settings sendiri
  // tetap 16px di semua density — jadi tiap nilai diukur di main menu
  // (kembali → ukur tile → masuk Settings lagi).
  const paddings: Record<string, string> = {};
  for (const d of ["compact", "standard", "expanded"] as const) {
    await page.getByTestId("settings-category-tampilan").click();
    await page.getByTestId(`ui-density-${d}`).click();
    await expect(page.getByTestId("ui-density-current")).toHaveText(d);
    await expect(page.getByTestId("game-screen")).toHaveAttribute(
      "data-ui-density",
      d,
    );
    await page.getByTestId("game-back").click();
    await expect(page.getByTestId("main-menu")).toBeVisible();
    paddings[d] = await page
      .locator(".cl-menu-tile")
      .first()
      .evaluate((el) => getComputedStyle(el).paddingTop);
    await page.getByTestId("menu-settings").click();
    await expect(page.getByTestId("settings-screen")).toBeVisible();
  }
  expect(paddings.compact).not.toBe(paddings.expanded);
  // Kembali ke standard agar tidak mengubah preferensi pengguna uji berikut.
  // Settings di-mount ulang tiap dibuka — kategori kembali ke Grafis.
  await page.getByTestId("settings-category-tampilan").click();
  await page.getByTestId("ui-density-standard").click();

  // Suara: toggle OFF → tersimpan (reload tetap OFF) → ON lagi.
  // Toggle suara hanya dirender di kategori Suara.
  await page.getByTestId("settings-category-suara").click();
  const toggle = page.getByTestId("sound-toggle");
  const initial = await toggle.getAttribute("aria-checked");
  if (initial === "true") {
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  }
  await page.reload();
  // Intro diputar ulang setelah reload (6 dtk) — anggaran sama.
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 30000 });
  await page.getByTestId("menu-settings").click();
  // Setelah reload kategori kembali ke default (Grafis).
  await page.getByTestId("settings-category-suara").click();
  await expect(page.getByTestId("sound-toggle")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByTestId("sound-toggle").click();
  await expect(page.getByTestId("sound-toggle")).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // WebAudio: setelah gestur pengguna, AudioContext bisa running
  // (prasyarat playSound di sound.ts — tanpa ini semua efek bisu).
  const audioState = await page.evaluate(async () => {
    const ctx = new AudioContext();
    await ctx.resume();
    const state = ctx.state;
    await ctx.close();
    return state;
  });
  expect(audioState).toBe("running");

  // Transisi kembali → menu → mode selector → kembali.
  await page.getByTestId("game-back").click();
  await expect(page.getByTestId("main-menu")).toBeVisible();
  await page.getByTestId("menu-play").click();
  await expect(page.getByTestId("mode-selector")).toBeVisible();
  await page.getByTestId("game-back").click();
  await expect(page.getByTestId("main-menu")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Landscape: tidak ada overflow horizontal di layar game", async ({
  page,
}) => {
  // 12 navigasi (3 viewport × 4 rute): goto "/" pernah timeout di 30 dtk
  // saat dev server padat (V3) — padahal overflow sendiri terbukti 0 di
  // 50+ shot. Anggaran navigasi 60 dtk + budget tes 300 dtk.
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  const viewports = [
    { width: 1280, height: 720, label: "1280x720" },
    { width: 1920, height: 1080, label: "1920x1080" },
    { width: 844, height: 390, label: "844x390-landscape" },
  ];
  const routes = [
    { path: "/", wait: "main-menu" },
    { path: "/game/legends", wait: "legends-page" },
    { path: "/game/online", wait: "game-online-screen" },
    { path: "/play/quick", wait: "next-step" },
  ];
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const route of routes) {
      await page.goto(route.path, { timeout: 60000 });
      // Halaman root menampilkan intro dulu — tunggu main menu.
      await expect(page.getByTestId(route.wait)).toBeVisible({
        timeout: 30000,
      });
      const overflow = await noHorizontalOverflow(page);
      expect(
        overflow,
        `${route.path} overflow horizontal ${overflow}px pada ${vp.label}`,
      ).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: `${SHOTS}/${vp.label}${route.path.replaceAll("/", "_") || "_root"}.png`,
      });
    }
  }
  expect(errors).toEqual([]);
});
