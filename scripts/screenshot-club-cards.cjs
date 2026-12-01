// Screenshot + audit kartu klub wizard Quick Play (/game/quickplay, Langkah 2 & 3).
// Dijalankan terhadap server prod lokal http://localhost:3201 (sudah berjalan).
const { chromium } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const OUT = "/home/hatch/workspace/coachline-phase3/VIDEO-REBUILD/screenshots-club-cards";
fs.mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "1920x1080", width: 1920, height: 1080 },
  { name: "1280x720", width: 1280, height: 720 },
  { name: "844x390", width: 844, height: 390 },
];

async function clickNext(page, heading) {
  for (let i = 0; i < 6; i++) {
    await page.getByTestId("qp-next").click();
    try {
      await expectHeading(page, heading);
      return;
    } catch { /* klik pre-hydration hilang — ulangi */ }
  }
  await expectHeading(page, heading);
}
async function expectHeading(page, heading) {
  await page.getByRole("heading", { name: heading }).waitFor({ timeout: 2000 });
}

async function selectLeague(page, testId) {
  // GameSelect: klik tombol pemilih, lalu klik option "Premier League".
  await page.getByTestId(testId).click();
  await page.locator(".gk-select-list [role='option']", { hasText: "Premier League" }).first().click();
  await page.waitForTimeout(400);
}

async function auditCards(page, label) {
  return await page.evaluate((label) => {
    const doc = document.documentElement;
    const hOverflow = doc.scrollWidth > window.innerWidth + 1;
    const cards = [...document.querySelectorAll(".qp-club")];
    const grid = document.querySelector(".qp-clubs");
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0;
    const rows = cards.map((card) => {
      const name = card.querySelector(".qp-club-name");
      const meta = card.querySelector(".qp-club-meta");
      const cs = (el) => getComputedStyle(el);
      const clipped = (el) => el ? el.scrollWidth > el.clientWidth + 1 : null;
      return {
        name: name ? name.textContent : null,
        nameFull: name ? !clipped(name) : null,
        nameEllipsis: name ? cs(name).textOverflow : null,
        meta: meta ? meta.textContent : null,
        metaFull: meta ? !clipped(meta) : null,
        metaEllipsis: meta ? cs(meta).textOverflow : null,
      };
    });
    return { label, hOverflow, docScrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, cols, cardCount: cards.length, rows };
  }, label);
}

(async () => {
  const browser = await chromium.launch();
  const results = [];
  for (const size of SIZES) {
    const page = await browser.newPage({ viewport: { width: size.width, height: size.height } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("http://localhost:3201/game/quickplay");
    await page.getByRole("heading", { name: "Quick Play" }).waitFor({ timeout: 15000 });
    await page.getByTestId("quickplay-screen").waitFor();
    // Pilih mode Friendly (retry seperti spec E2E).
    const modeBtn = page.getByTestId("qp-mode-friendly");
    for (let i = 0; i < 6; i++) {
      await modeBtn.click();
      try { await page.waitForFunction(() => document.querySelector('[data-testid="qp-mode-friendly"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 2000 }); break; } catch {}
    }
    await clickNext(page, "Langkah 2 — Pilih tim kandang");
    await selectLeague(page, "club-league-home");
    await page.waitForTimeout(500);
    await page.locator(".qp-clubs").screenshot({ path: path.join(OUT, `step2-${size.name}.png`) });
    await page.screenshot({ path: path.join(OUT, `step2-full-${size.name}.png`) });
    const a2 = await auditCards(page, `step2-${size.name}`);
    results.push(a2);

    // Pilih Arsenal (kandang) -> Langkah 3, filter Premier League lagi.
    await page.getByTestId("club-search-home").fill("Arsenal");
    await page.getByTestId("club-option-home-premier-league:arsenal").click();
    await page.getByText("Terpilih: Arsenal").waitFor({ timeout: 5000 });
    await clickNext(page, "Langkah 3 — Pilih tim tandang");
    await selectLeague(page, "club-league-away");
    await page.waitForTimeout(500);
    await page.locator(".qp-clubs").screenshot({ path: path.join(OUT, `step3-${size.name}.png`) });
    await page.screenshot({ path: path.join(OUT, `step3-full-${size.name}.png`) });
    const a3 = await auditCards(page, `step3-${size.name}`);
    results.push(a3);
    console.log(size.name, "pageerrors:", errors);
    await page.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, "audit.json"), JSON.stringify(results, null, 2));
  for (const r of results) {
    const clippedNames = r.rows.filter((x) => x.nameFull === false).map((x) => x.name);
    const clippedMeta = r.rows.filter((x) => x.metaFull === false).map((x) => x.meta);
    console.log(`${r.label}: cards=${r.cardCount} cols=${r.cols} hOverflow=${r.hOverflow} scrollW=${r.docScrollWidth} innerW=${r.innerWidth}`);
    console.log(`  nama terpotong (ellipsis): ${JSON.stringify(clippedNames)}`);
    console.log(`  meta terpotong (ellipsis): ${JSON.stringify(clippedMeta)}`);
    console.log(`  contoh nama panjang: ${JSON.stringify(r.rows.filter((x) => x.name && x.name.length >= 18).map((x) => [x.name, x.nameFull]))}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
