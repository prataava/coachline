// COACHLINE — E2E INTEGRASI-A (Gelombang 3).
// (a) Quick Match pilih Direct Play → START MATCH → /match/direct/[id],
//     pertandingan berjalan (jam maju, fase playing).
// (b) Auto-line-up Arsenal: slot GK = David Raya (kiper), bukan striker.
// (c) Nav aktif segment-aware: di /players, "Play Center" TIDAK aktif,
//     "Pemain" aktif.
// (d) Homepage / mengembalikan HTTP 200 (prod build).
import { expect, test } from "@playwright/test";

test("quick match direct play → /match/direct/[id] dan laga berjalan", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  await page.goto("/play/quick");
  await expect(
    page.getByRole("heading", { name: "Quick Match" }),
  ).toBeVisible();

  // Langkah 1–2: Arsenal vs Liverpool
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

  // Langkah 3–6: default, durasi demo 2×5 menit
  await page.getByTestId("next-step").click(); // → cuaca
  await page.getByTestId("next-step").click(); // → durasi
  await page.getByRole("button", { name: "2 × 5 menit" }).click();
  await page.getByTestId("next-step").click(); // → kesulitan
  await page.getByTestId("next-step").click(); // → mode

  // Langkah 7: Direct Play kini BISA dipilih (bukan lagi "Segera Hadir").
  await expect(
    page.getByRole("button", { name: /Direct Play/ }),
  ).toBeVisible();
  await expect(page.getByText("Segera Hadir")).toHaveCount(0);
  await page.getByRole("button", { name: /Direct Play/ }).click();
  await page.getByTestId("next-step").click(); // → line-up

  // (b) Line-up otomatis: slot 1 (GK) = David Raya, kiper asli.
  await expect(page.getByText("Starting XI: 11/11")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Slot 1 GK: David Raya" }),
  ).toBeVisible();
  // Tidak ada striker di slot GK.
  await expect(
    page.getByRole("button", { name: /Slot 1 GK.*Gyökeres/ }),
  ).toHaveCount(0);
  await page.getByTestId("next-step").click(); // → ringkasan

  // Ringkasan menampilkan mode Direct Play (bukan "Coach Mode").
  await expect(page.getByText("Arsenal vs Liverpool")).toBeVisible();
  await expect(page.getByText(/Direct Play/)).toBeVisible();
  await page.getByTestId("start-match").click();

  // (a) Mendarat di rute Direct Play, bukan /match/[id].
  await expect(page).toHaveURL(/\/match\/direct\/m-/, { timeout: 60000 });
  const root = page.getByTestId("direct-match-root");
  await expect(root).toBeVisible();
  await expect(page.getByTestId("direct-score")).toHaveText("0 – 0");
  // Pertandingan BERJALAN: fase playing dan jam maju.
  await expect(root).toHaveAttribute("data-phase", "playing", {
    timeout: 20000,
  });
  const clock1 = Number(
    (await root.getAttribute("data-clock-seconds")) ?? "0",
  );
  await page.waitForTimeout(3000);
  const clock2 = Number(
    (await root.getAttribute("data-clock-seconds")) ?? "0",
  );
  expect(clock2).toBeGreaterThan(clock1);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("nav aktif segment-aware: /players tidak mengaktifkan Play Center", async ({
  page,
}) => {
  await page.goto("/players");
  await expect(
    page.getByRole("heading", { name: "Database Pemain" }),
  ).toBeVisible();
  const playLink = page.getByRole("link", { name: "Play Center", exact: true });
  const playersLink = page.getByRole("link", { name: "Pemain", exact: true });
  await expect(playLink).not.toHaveClass(/cl-navlink-active/);
  await expect(playLink).not.toHaveAttribute("aria-current", "page");
  await expect(playersLink).toHaveClass(/cl-navlink-active/);
  await expect(playersLink).toHaveAttribute("aria-current", "page");
});

test("homepage / mengembalikan HTTP 200", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  // Root Phase 3 = game entry (bukan homepage website Phase 2): intro
  // cinematic (auto-selesai ≤6 dtk) lalu main menu fullscreen.
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("menu-play")).toBeVisible();
});
