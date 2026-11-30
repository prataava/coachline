# COACHLINE — AI Opponent (`src/lib/engine/ai/`)

Otak lawan AI untuk COACHLINE Phase 2 (spec §3). Lawan punya **karakter**
(7 filosofi), **kesulitan yang jujur** (reaksi/keputusan/pressing, bukan
boost statistik), dan **adaptasi in-match** (merespons skor, kelemahan
formasi kita, kelelahan, dan kartu). Modul ini mengonsumsi API publik
engine live — **tidak mengubah satu pun file di `src/lib/engine/live/`**.

## File

| file | isi |
|---|---|
| `types.ts` | tipe bersama: `Philosophy`, `AIModifiers`, `Weakness`, `MatchContext`, `ScoutReport` |
| `philosophies.ts` | 7 filosofi → parameter `Tactics` konkret + narasi In/Out of Possession |
| `clubs.ts` | pemetaan 250 klub → filosofi (riset / estimasi) + fallback reputasi |
| `difficulty.ts` | `difficultyModifiers()` — 6 tingkat, tanpa boost statistik |
| `adaptation.ts` | `detectWeakness()` + `adaptTactics()` (fungsi murni) |
| `scouting.ts` | `scoutReport()` (murni) + `buildScoutReport()` (async, via loader) |
| `index.ts` | barrel export |

UI: `src/components/analysis/OpponentScout.tsx` +
`src/app/play/scout/page.tsx` (pilih 2 klub → laporan scouting).

## 1. Filosofi lawan (7 tipe)

```ts
import { getPhilosophy, philosophyTactics } from "@/lib/engine/ai";

const { philosophy, source } = getPhilosophy("premier-league:manchester-city");
// philosophy.id = "positional-play", source = "riset"
const tactics = philosophyTactics("high-pressing"); // Tactics engine
```

| filosofi | formasi | pressing | garis | tempo | operan | ciri |
|---|---|---|---|---|---|---|
| possession | 4-3-3 | 0.55 | 0.60 | 0.45 | 0.20 (pendek) | build-up pendek, counter-press |
| high-pressing | 4-2-3-1 | 0.95 | 0.75 | 0.70 | 0.45 | tekel agresif, engagement 0.90 |
| counter-attack | 4-4-2 | 0.35 | 0.30 | 0.75 | 0.85 (langsung) | blok menengah, transisi kilat |
| low-block | 5-4-1 | 0.20 | 0.15 | 0.35 | 0.60 | 5 bek, garis sangat rendah |
| direct | 4-4-2 | 0.50 | 0.45 | 0.65 | 0.95 (panjang) | bola panjang, target-man |
| positional-play | 4-3-3 | 0.60 | 0.70 | 0.50 | 0.15 (pendek) | lebar 0.75, offside trap |
| high-line | 4-3-3 | 0.70 | 0.95 | 0.60 | 0.50 | garis hampir di tengah, offside trap |

Ketujuh taktik berbeda satu sama lain di banyak sumbu (diuji pairwise di
`tests/unit/ai-opponent.test.ts`). Pemetaan klub: 250 klub di `clubs.ts`
(`CLUB_PHILOSOPHY_COUNT = 250`); `source: "riset"` = gaya dikenal luas,
`"estimasi"` = simpulan dari reputasi/liga — **UI wajib menampilkan label
"Estimasi game"** untuk yang estimasi. Klub tak dikenal: fallback dari
`Club.reputation` (`fallbackPhilosophy`), selalu estimasi, confidence rendah.

## 2. Difficulty (Beginner → Legendary)

```ts
import { difficultyModifiers } from "@/lib/engine/ai";
const mod = difficultyModifiers("legendary");
// { reactionSeconds: 0.12, positioningErrorMeters: 0.5, decisionNoise: 0.05,
//   decisionQuality: 0.95, pressingCoordination: 0.95,
//   pressingRadiusBonusMeters: 3, gkReactionSeconds: 0.10,
//   anticipation: 0.92, riskAppetite: 0.70,
//   adaptationIntervalMinutes: 5, substitutionAggression: 0.90 }
```

Lima angka pertama **sama persis** dengan `difficultyParams()` di
`src/lib/engine/live/ai-teammate.ts` (reaksi, error, noise, pressBonus,
gkReaction) — pemetaan ke engine bersifat mekanis, lihat §Integrasi.
Enam sisanya adalah dimensi AI yang belum dikonsumsi engine hari ini
(koordinasi pressing, antisipasi, selera risiko, interval adaptasi,
agresivitas pergantian). **Tidak ada satu pun angka yang menaikkan
atribut pemain** — atribut lawan tetap dari DB (estimasi game).

| level | reaksi | error posisi | noise keputusan | koordinasi pressing | interval adaptasi |
|---|---|---|---|---|---|
| beginner | 0.55 dtk | 3.5 m | 0.50 | 0.25 | 15 mnt |
| amateur | 0.45 | 2.8 | 0.40 | 0.40 | 12 mnt |
| semipro | 0.35 | 2.0 | 0.30 | 0.55 | 10 mnt |
| professional | 0.25 | 1.4 | 0.18 | 0.70 | 8 mnt |
| worldclass | 0.18 | 0.9 | 0.10 | 0.85 | 6 mnt |
| legendary | 0.12 | 0.5 | 0.05 | 0.95 | 5 mnt |

## 3. Adaptasi in-match (fungsi murni)

```ts
import { adaptTactics, detectWeakness } from "@/lib/engine/ai";

// Kelemahan kita (struktural + live): full-back tinggi, kalah jumlah di
// tengah, tanpa CDM, sisi kelelahan, 10 orang.
const weaknesses = detectWeakness("4-4-2", ourPlayers, {
  opponentPlayers: oppPlayers,
  ourAttackDir: 1,
});

// Tiap evaluasi: panggil dengan state terbaru.
const commands = adaptTactics(state, philosophy, "professional", {
  opponentTeam: 1,        // AI = away (default)
  ourTeam: 0,             // kita = home (default)
  ourFormation: "4-4-2",
  trigger: "interval",    // "kickoff" | "interval" | "goal" | "red-card" | "halftime"
  lastAdaptationMinute: 55,
  opponentBench: [{ id, position: "MF", stamina: 82, overall: 76 }],
});
```

Perilaku (diuji dengan state sintetis):

- **Tertinggal, menit 60+** → `mentality: attacking` + `tweak urgency
  increase` + `defensiveLine push` + `shout demand-more`; menit 75+ →
  `very-attacking` + formasi `3-4-3`; menit 80+ → `gkJoinAttack: true`.
- **Unggul, menit 75+** → `mentality: defensive` + `tempo decrease` +
  `pressing decrease` + `defensiveLine drop` + `shout calm-down`.
- **Imbang, menit 80+** → `mentality: attacking` + urgensi naik.
- **Kita 10 orang** → AI melebar + pressing naik; **AI 10 orang dan tidak
  tertinggal** → AI bertahan (`5-4-1`).
- **Kelemahan terdeteksi** (severity ≥ 2, dan AI tidak sedang melindungi
  keunggulan di akhir laga): sayap terbuka → `width wider` +
  `passingDirectness direct`; kalah jumlah di tengah → formasi `3-5-2`;
  sisi lelah → `pressing increase` + `tempo increase`; tanpa CDM →
  operan langsung ke tengah.
- **Kartu kuning kita** → `shout get-stuck-in` (target pemain yang sudah
  dikartu).
- **Pergantian** → pemain lawan paling lelah (ambang stamina + gate menit
  diskalakan `substitutionAggression`) diganti pemain bench seposisi.
- **Jeda** (`trigger: "halftime"`) → hanya `teamtalk`: tertinggal =
  `passionate`, unggul = `calm`, imbang = `demanding`.
- **Rate-limit**: pemicu `interval` hanya lolos tiap
  `adaptationIntervalMinutes` menit kesulitan; `goal` / `red-card` /
  `halftime` selalu lolos.

Semua perintah yang dikeluarkan adalah `CoachCommand` yang **valid**
untuk engine (`tweak` / `shout` / `substitution` / `tempo` / `mentality` /
`formation` / `teamtalk` — bentuk payload sama seperti
`applyCoachCommand` di `simulation.ts`). Maksimal 5 perintah per evaluasi.

## 4. Scouting pra-pertandingan

```ts
import { buildScoutReport } from "@/lib/engine/ai";
const report = await buildScoutReport("premier-league:arsenal", "la-liga:real-madrid");
// report.opponentPhilosophy, .keyPlayers (dari skuad DB asli),
// .strengths/.weaknesses (dari rata-rata overall per lini),
// .patterns, .counterTactics, .squadComparison
```

`scoutReport(homeClub, awayClub, homePlayers, awayPlayers)` adalah versi
murni (dipakai test). Pemain kunci = 3 overall tertinggi + penyerang
terbaik; catatan pemain dari atribut estimasi (pace/finishing/vision/
dsb.). Formasi lawan = formasi filosofi — **perkiraan, estimasi game**.

## 5. Titik integrasi — UNTUK AGEN INTEGRASI GELOMBANG 3

> Status: **modul ini BELUM terintegrasi ke engine.** Semua yang di bawah
> ini adalah pekerjaan Gelombang 3 / agen ENGINE — ditulis di sini supaya
> penyambungan bersifat mekanis, bukan riset ulang.

### Langkah 1 — Filosofi lawan saat membuat pertandingan (TANPA ubah engine)

Di match shell (mis. `src/lib/play/match-store.ts` /
`src/app/match/[id]/page.tsx`, tempat `createLiveMatch` dipanggil):

```ts
import { getPhilosophy } from "@/lib/engine/ai";
const { philosophy } = getPhilosophy(config.away.clubId);
const match = createLiveMatch({
  ...config,
  awayTactics: { ...philosophy.tactics }, // <-- TAMBAHKAN INI
});
```

Alasan ini tanpa ubah engine: `createLiveMatch`
(`src/lib/engine/live/simulation.ts:216`, baris 220–223) sudah menggabungkan
`config.awayTactics` ke `m.tactics[1]` bila diisi. `MatchConfig.awayTactics`
sudah ada di kontrak (`types.ts`).

### Langkah 2 — Difficulty lawan (TANPA ubah engine untuk 5 field dasar)

`aiContext()` (`simulation.ts`, sekitar baris 679–693) sudah memakai
`difficultyParams(m.config.difficulty)` untuk tim away — dan angka
`difficultyModifiers()` di modul ini **identik** dengan tabel itu, jadi
kesulitan yang dipilih user di Quick Match sudah mengalir ke AI lawan
hari ini. Tidak ada yang perlu diubah untuk reaksi/error/noise/
pressBonus/gkReaction.

### Langkah 3 — Adaptasi in-match (BUTUH TAMBAHAN ENGINE — pemilik: agen ENGINE)

**Blokir yang ditemukan saat membangun modul ini:**
`applyCoachCommand(m, cmd)` (`simulation.ts:2113`) HANYA menyentuh
`m.tactics[0]` (home). Perintah AI (`tactics[1]`) tidak punya jalur.

Perubahan engine yang dibutuhkan (kecil, terukur):

```ts
// simulation.ts — TAMBAHKAN, cerminan applyCoachCommand untuk tim away:
export function applyOpponentCommand(m: LiveMatch, cmd: CoachCommand): void {
  // Salin isi applyCoachCommand, dengan:
  //   const tac = m.tactics[1];            // bukan [0]
  //   case "formation": recomputeHomePositions(m, 1);  // sudah menerima team
  //   case "substitution": pakai m.bench[1] + attackDir[1] + event team: 1
  //   case "teamtalk": stamina/shout untuk pemain team === 1
}
```

`recomputeHomePositions(m, team)` (`simulation.ts:191`) sudah menerima
parameter `team` — pemakaian untuk tim 1 sudah didukung. Substitusi
away hari ini rusak bila dipaksa lewat `applyCoachCommand` (mencari
bench kedua tim tapi memakai `attackDir[0]` dan event `team: 0`).

**Pemanggil di match shell** (mis. di loop `liveStep` pada
`src/app/match/[id]/page.tsx` atau `src/lib/play/engine-bridge.ts`):

```ts
import { adaptTactics, getPhilosophy } from "@/lib/engine/ai";

// Di dalam loop match (tiap tick / tiap 1 detik nyata):
const state = getState(match);
const minute = Math.floor(state.clockSeconds / 60);
const lastGoalEvent = state.events[state.events.length - 1];
const trigger =
  justScored(state) ? "goal"
  : justSentOff(state) ? "red-card"
  : state.phase === "halftime" ? "halftime"
  : "interval";
const commands = adaptTactics(state, philosophy, difficulty, {
  ourFormation: config.home.formation,
  trigger,
  lastAdaptationMinute,          // simpan di state shell; update bila commands.length > 0
  opponentBench: benchAway.map((p) => ({
    id: p.id, position: p.position, stamina: p.fitness, overall: p.overall,
  })),
});
for (const cmd of commands) applyOpponentCommand(match, cmd);
if (commands.length > 0) lastAdaptationMinute = minute;
```

Catatan: `adaptTactics` sudah me-rate-limit pemicu `interval` sendiri
(berdasarkan `adaptationIntervalMinutes` kesulitan), jadi shell boleh
memanggilnya tiap tick — perintah kosong `[]` berarti "belum saatnya".

### Langkah 4 — Modifier AI lanjutan (BUTUH HOOK ENGINE — opsional, Gelombang 3+)

Enam field `AIModifiers` ini belum punya konsumen di engine:

| field | hook yang dibutuhkan di engine |
|---|---|
| `pressingCoordination` | `offBallTarget()` di `ai-teammate.ts`: jumlah presser + sinkronisasi jebakan pressing diskalakan koordinasi (hari ini hanya `tac.pressing > 0.75 ? 2 : 1`) |
| `anticipation` | `decideWithBall()` / intersepsi: peluang membaca umpan lawan sebelum dilepas |
| `riskAppetite` | ambang xG tembakan + keberanian through pass di `decideWithBall()` (hari ini hanya `tac.urgency`/`mentality`) |
| `adaptationIntervalMinutes` | dipakai `adaptTactics` (sudah) — tidak butuh hook engine |
| `substitutionAggression` | dipakai `adaptTactics` (sudah) — tidak butuh hook engine |
| `decisionQuality` | turunan `1 - decisionNoise` — sudah dikonsumsi lewat `noise` |

### Yang TIDAK bisa diekspresikan engine hari ini (celah jujur)

- **Target sisi spesifik** ("serang sayap kiri"): tidak ada perintah
  per-sisi di `CoachCommand`. `adaptTactics` menerjemahkannya ke
  `width wider` + `passingDirectness direct` (terdekat yang valid).
- **Target pemain individu** ("tekan pemain X yang sudah kuning"):
  diterjemahkan ke `shout get-stuck-in` (tim).
- **Offside trap lawan**: flag `tactics.offsideTrap` ada, tetapi README
  engine menyatakan belum mengubah perilaku garis bertahan.
- **Perintah AI saat mode multiplayer**: `adaptTactics` hanya untuk
  lawan AI; bila lawan manusia, jangan dipanggil.

## Test

`tests/unit/ai-opponent.test.ts` (vitest):

- 7 filosofi menghasilkan taktik yang berbeda satu sama lain (pairwise).
- Adaptasi menyerang saat tertinggal menit 60+; bertahan saat unggul
  menit 75+ (state sintetis).
- Legendary vs Beginner mengubah reaksi/keputusan secara terukur.
- Scout report terbentuk dari klub DB nyata (Arsenal vs Real Madrid —
  pemain kunci berasal dari skuad DB, bukan karangan).
- `detectWeakness`: full-back tinggi, kalah jumlah tengah, tanpa CDM,
  sisi lelah, 10 orang.
- `getPhilosophy`: 250 klub terpetakan; klub tak dikenal → fallback
  estimasi.

Jalankan: `npx vitest run tests/unit/ai-opponent.test.ts`
