# Play Center — COACHLINE Phase 2 Gelombang 1 (agen PLAYCENTER)

Pintu masuk semua pertandingan yang bisa dimainkan (spec §2, §10, §12).

## Halaman

| Rute | Isi |
| --- | --- |
| `/play` | Play Center: 10 kartu mode. Play Now / Quick Match / Career Match aktif; Online Versus, Online Friendly, Online Career, Draft Arena, Tournament, Training Match, Penalty Shootout berlabel jelas "Segera Hadir" / "Dalam Pengembangan" dan TIDAK diklik sebagai fitur. Bagian "Hasil Terakhir" membaca `coachline:match-results`. |
| `/play/quick` | Quick Match 9 langkah (tim kandang → tim tandang → stadion → cuaca → durasi → kesulitan → mode → line-up → START MATCH). Draf tersimpan di `coachline:quick-draft` (refresh aman). Line-up: formasi dari `FORMATIONS` tactical-engine, klik slot untuk ganti pemain, Isi Otomatis, cadangan maks 7. Direct Play ditandai "Segera Hadir" (Gelombang 2) dan tidak bisa dipilih. |
| `/play/career` | Career Match: fixture diturunkan deterministik dari liga karier (lihat `src/lib/play/fixtures.ts` — bukan data karangan: lawan & liga dari DB). Per fixture: **Simulasi** (engine deterministik Phase 1 `simulateMatch`, hasil tersimpan sekali per `fixtureId`), **Coach Match** (masuk match shell), Direct Play "Segera Hadir". Bila belum ada karier: state kosong + link `/creator`. |
| `/match/[id]` | Match shell: papan skor, jam, kanvas 2D top-down, pause, kecepatan 1x/2x/4x, keluar. |

## Kontrak engine (tipe kanonis — bukan mirror lagi)

Tipe kontrak bersama v1 di-re-export dari `@/lib/engine/live/types`
(milik agen ENGINE) di `src/app/play/types.ts` — mirror lokal sudah
dihapus saat engine mendarat (30 Nov 2026). `MatchConfig` Play Center
= `MatchConfig` engine + `source`/`fixtureId`.

Jembatan engine: `src/lib/play/engine-bridge.ts` — membungkus API asli
(`createLiveMatch`/`liveStep`/`getState`/`applyCoachCommand`/
`applyDirectInput`); `registerLiveEngine` dipertahankan sebagai override
(mis. untuk test).

Match shell (`/match/[id]`) membuat pertandingan lewat engine dengan:
pemain DB asli disertakan (`TeamSetup.players` — atribut estimasi dari
DB), taktik `defaultTactics(formasi)`, `timeScale: 10` (pace dasar
Coach Mode: 1 detik nyata = 10 detik pertandingan; tombol 1x/2x/4x
mengalikan `dtMs`). Fallback "engine tidak tersedia" hanya muncul bila
modul engine gagal dimuat (defensif — tidak terjadi saat ini).

## Status integrasi engine live — TERINTEGRASI (30 Nov 2026)

Probe empiris (`npx tsx /tmp/engine-probe.ts`, `durationMinutes: 4`,
seed 7): jam berjalan, pemain + bola bergerak, tembakan/save/offside/
foul/throw-in terjadi, halftime → full-time → ended, laga berakhir
1-1 dengan event `goal`. E2E `tests/e2e/play-center.spec.ts`
memverifikasi satu laga Quick Match 2×5 menit sampai full-time dan
hasil tersimpan (`engine: "live"`).

CATATAN JUJUR — 6 unit test milik agen ENGINE masih gagal saat
integrasi ini dibuat (`tests/unit/live-engine.test.ts` 4 gagal +
`tests/unit/live-setpieces.test.ts` 2 gagal — tembakan jarak dekat
0/10 gol, offside tidak terpicu di skenario uji, stamina tidak
terkuras sesuai ambang, corner tidak tereksekusi di skenario uji).
Itu ranah agen ENGINE, bukan Play Center — tapi artinya kualitas
gol/kejadian di laga nyata bisa di bawah ekspektasi test mereka.
Probe di atas membuktikan laga tetap berjalan dan gol TERJADI di
simulasi penuh; perbaikan ketajaman engine menunggu agen ENGINE.

## Penyimpanan (localStorage)

- `coachline:match-config:<matchId>` — konfigurasi pertandingan
  (refresh di halaman match aman).
- `coachline:match-results` — array hasil; `saveMatchResult` idempotent
  per `matchId` (simpan kedua = `duplicate: true`, tidak menambah entri).
- `coachline:quick-draft` — draf setup Quick Match.

## Yang TIDAK dibuat di sini (milik agen lain)

- `src/lib/engine/live/*` — agen ENGINE.
- `src/app/play/online/*` — agen MULTIPLAYER-DESIGN (skeleton lobby).
  Kartu online di `/play` saat ini non-link dengan label "Segera Hadir".
- Stadion 3D / kontrol Direct Play / Coach Mode touchline — Gelombang 2.
- Halaman Phase 1 (`/`, `/creator`, `/career`, `/squad`, `/players`,
  `/tactics`, `/training`, `/saves`) TIDAK diubah. Nav hanya ditambah
  satu link "Play Center".
