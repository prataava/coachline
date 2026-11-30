# COACHLINE — Live Match Engine (`src/lib/engine/live/`)

Satu match engine untuk **Coach Mode, Direct Play, dan multiplayer**.
Headless (tanpa UI), deterministik, dan teruji. Engine v1
(`../match-engine.ts`, simulasi cepat berbasis rating) **tidak diubah**
dan tetap dipakai Career Simulate.

## Kontrak

Lapangan **105 × 68 m**, `x ∈ [0,105]`, `y ∈ [0,68]`. Home menyerang
`+x` di babak pertama; babak kedua arah serangan bertukar. Gawang: garis
`x=0` / `x=105`, mulut `y ∈ [30.34, 37.66]`, tinggi 2,44 m.

Tipe kontrak ada di `types.ts` (milik ENGINE — jangan duplikasi):
`PlayerState`, `BallState`, `MatchState`, `MatchEvent`, `MatchStats`,
`MatchConfig`, `TeamSetup`, `Tactics`, `CoachCommand`, `DirectInput`,
`LiveInput`, `Difficulty`, `MatchPhase`.

## API

```ts
import {
  createLiveMatch, liveStep, getState,
  applyCoachCommand, applyDirectInput,
} from "@/lib/engine/live";

// 1. Buat pertandingan (sekali)
const match = createLiveMatch({
  home: { clubId, name, lineup: string[11], bench: string[], formation: "4-4-2", players?: Player[] },
  away: { ... },
  tactics: defaultTactics("4-4-2"),   // taktik home
  awayTactics: defaultTactics("4-4-2"),
  difficulty: "professional",          // beginner | amateur | semipro | professional | worldclass | legendary
  durationMinutes: 90,
  stadium: "Stadion Utama",
  weather: "clear",                    // clear | rain | snow | wind
  seed: 12345,                         // seed sama + input sama = hasil sama
  knockout: false,                     // true = seri -> extra time -> adu penalti
  mode: "coach",                       // "coach" | "direct"
  timeScale: 1,                        // 1 = real-time; Coach Mode UI boleh menaikkan
});

// 2. Step tiap frame / interval (dtMs = milidetik nyata sejak step terakhir)
liveStep(match, 100);                              // coach mode
liveStep(match, 100, { direct: input });           // direct play
liveStep(match, 100, { commands: [cmd] });         // coach command via step

// 3. Baca state (snapshot, aman dikirim ke UI / jaringan)
const state: MatchState = getState(match);

// 4. Coach command di luar step
applyCoachCommand(match, { type: "pressing", payload: { value: "increase" } });
applyDirectInput(match, { moveX: 1, moveY: 0, sprint: true, shoot: true });
```

### Pemain

- `TeamSetup.players` (opsional): objek `Player` lengkap (starter +
  bench). Bila diisi, engine memakai **atribut estimasi asli dari DB**.
  Bila tidak diisi, engine membuat pemain sintetis deterministik dari
  hash ID + slot formasi (atribut estimasi dari `estimateAttributes`).
- `lineup`: 11 ID urut slot formasi 0–10 (slot 0 = GK). Formasi diambil
  dari `getFormation()` (`src/lib/engine/tactical-engine.ts`, 12 formasi).

### Determinisme

Satu RNG `mulberry32` per match dari `config.seed`. Tidak ada
`Math.random()` / `Date.now()` di jalur simulasi. Dua match dengan seed
dan input yang sama menghasilkan `getState()` yang identik bit-per-bit
(diuji). Inilah yang memungkinkan multiplayer server-authoritative:
server menjalankan `liveStep` yang sama dan klien hanya mengirim input.

### Coach commands (`applyCoachCommand`)

Semua mengubah perilaku simulasi secara nyata (bukan label):

| type | payload | efek |
|---|---|---|
| `tweak` | `{ urgency?, width?, passingDirectness?, pressing?, defensiveLine?, gkJoinAttack? }` — angka 0–1 atau `"increase"/"decrease"`, `"wider"/"narrower"`, `"direct"/"shorter"`, `"push"/"drop"` | taktik home berubah; AI + posisi langsung merespons |
| `shout` | `{ kind: "get-stuck-in" \| "calm-down" \| "push-up" \| "focus" \| "demand-more" }` | efek 5 menit: tekel lebih agresif / pelanggaran lebih sedikit / garis naik / pressing naik |
| `substitution` | `{ outId, inId }` | pemain bench masuk ke slot yang keluar; stamina dari `fitness` pemain masuk |
| `tempo` | `{ value: number \| "increase" \| "decrease" }` | tempo taktik |
| `pressing` | `{ value: number \| "increase" \| "decrease" }` | intensitas pressing (jumlah presser, radius, sprint) |
| `mentality` | `{ value: "defensive" \| "balanced" \| "attacking" \| "very-attacking" }` | dorongan garis + risiko |
| `formation` | `{ formation: "3-5-2" }` | posisi dasar formasi dihitung ulang |
| `teamtalk` | `{ kind: "calm" \| "passionate" \| "demanding" }` | calm: +3 stamina semua pemain home; passionate: shout demand-more 10 menit; demanding: pressing +0.1 |

### Direct input (`DirectInput`)

```ts
{ moveX: -1..1, moveY: -1..1, sprint: boolean,
  pass?, through?, shoot?, cross?, skill?, tackle?, slide?, switch?: boolean }
```

- Pemain yang dikontrol = pembawa bola tim home, atau (saat bertahan)
  pemain home terdekat bola. `switch` pindah ke rekan terdekat bola.
- `pass`/`through`/`shoot`/`cross`/`skill` hanya saat menguasai bola;
  `tackle`/`slide` hanya saat bertahan dan cukup dekat dengan carrier.
- `skill`: burst kecepatan + biaya stamina, cooldown 3 detik.
- Dalam mode `coach`, direct input diabaikan.

### Difficulty

Memengaruhi **reaksi, error posisi, noise keputusan, radius pressing,
dan reaksi kiper AI lawan** — bukan boost statistik:

| level | reaction | error | noise | gkReaction |
|---|---|---|---|---|
| beginner | 0,55 dtk | 3,5 m | 0,50 | 0,45 dtk |
| amateur | 0,45 | 2,8 | 0,40 | 0,38 |
| semipro | 0,35 | 2,0 | 0,30 | 0,30 |
| professional | 0,25 | 1,4 | 0,18 | 0,22 |
| worldclass | 0,18 | 0,9 | 0,10 | 0,15 |
| legendary | 0,12 | 0,5 | 0,05 | 0,10 |

Tim home memakai baseline professional. Dalam Direct Play, rekan setim
juga memakai parameter difficulty.

### Alur pertandingan

`prematch → playing (babak 1) → halftime (±6 dtk sim) → playing
(babak 2, arah bertukar) → fulltime → ended`. Bila `knockout` dan seri:
`extratime` (2 × min(15 mnt, durasi/6)) lalu `penalties` (5 tendangan
tiap tim + sudden death) lalu `fulltime → ended`. Jam pertandingan
(`clockSeconds`) terus berjalan; `phaseTimer` mengatur jeda antar fase.

### Gol, aturan, set-piece

- **Gol HANYA dari fisika**: bola melewati garis gawang di dalam mulut
  gawang dan di bawah mistar (titik lintasan diinterpolasi antar substep
  agar tembakan 10 cm di dalam tiang tidak disebut keluar). Tidak ada
  skor acak.
- **Offside (IFAB Law 11)**: ditandai saat operan dibuat (garis =
  pemain bertahan kedua dari belakang); pelanggaran dibunyikan saat
  penerima yang ditandai menyentuh bola. Tidak berlaku dari paruh
  sendiri.
- **Foul + kartu**: tekel gagal bisa jadi pelanggaran (peluang naik
  untuk slide tackle, dari belakang, tekel agresif). Kartu kuning/merah
  dari `cardDecision`; kuning kedua = merah; merah = pemain keluar
  lapangan (tim bermain dengan 10 orang). **Advantage**: pelanggaran
  ringan saat korban masih menguasai bola dan maju — permainan lanjut
  2,5 detik; bila kehilangan bola, wasit menarik kembali ke free kick.
- **Bola keluar**: throw-in, corner, goal kick diklasifikasi dari tim
  yang terakhir menyentuh bola. Semua set-piece **benar-benar
  dieksekusi**: setup ±1,6–2,2 detik (pemain bergerak ke posisi —
  penyerang masuk kotak saat corner, tembok saat free kick dekat),
  lalu tendangan/lemparan lewat fisika yang sama dengan open play.
  Penalti: penendang (finishing + setPieces tertinggi) menembak ke
  sudut; kiper dive ke satu sisi (tebakan + reflexes).
- **xG** per tembakan dari jarak, sudut ke gawang, tekanan bek
  terdekat, dan situasi (terbuka/counter/set-piece/header/jarak jauh).
  xG hanya statistik + bahan keputusan AI — tidak menentukan gol.
- **Statistik**: possession (%), shots, shots on target, xG, pass
  accuracy (%), tackles, interceptions, fouls, corners, offsides —
  semuanya dari kejadian simulasi.

### Fisika & pergerakan

- Bola 3D: gravitasi, gesekan tanah, drag udara, efek Magnus dari
  spin, pantulan tanah, angin (cuaca `wind`; hujan/salju mengubah
  gesekan + error operan).
- Pemain: akselerasi dari atribut `acceleration`, kecepatan maksimum
  dari `pace`/`sprintSpeed` **× faktor stamina** (di bawah 30 stamina,
  kecepatan turun sampai −35%), tabrakan antar pemain (dorongan
  proporsional `strength`), perebutan bola lepas (`strength` +
  `balance`).
- Stamina: sprint menguras ±2–3/detik, jogging ±0,45/detik, diam
  memulihkan ±0,9/detik. Stamina rendah juga menambah error operan dan
  tembakan.
- Keputusan AI (22 pemain, staggered tiap `reaction` detik): pembawa
  bola memilih tembak (bila xG cukup) / crossing / through pass /
  operan aman / dribble berdasarkan skor situasi; tanpa bola:
  kembali ke formasi (digeser mengikuti bola + taktik), pressing
  (1–2 pemain terdekat, tiap substep), marking, lari menyambut operan.
  Kiper: posisi di antara bola dan tengah gawang, dive ke titik
  prediksi lintasan saat tembakan tepat sasaran.

## File

| file | isi |
|---|---|
| `types.ts` | tipe kontrak + tipe internal (`SimPlayer`, `LiveMatch`) |
| `rng.ts` | RNG deterministik mulberry32 + helper `clamp`/`attr01` |
| `physics.ts` | fisika bola, pergerakan + stamina, tabrakan, perebutan |
| `rules.ts` | offside, foul, kartu, klasifikasi bola keluar (IFAB) |
| `xg.ts` | model expected goals |
| `ai-teammate.ts` | parameter difficulty + keputusan AI (dengan/tanpa bola, kiper) |
| `simulation.ts` | orkestrator: loop, set-piece, alur laga, shootout, coach/direct input |
| `index.ts` | public API |

## Debug / test-only (`__debug`)

Diekspor dari `index.ts`, **bukan API gameplay**: `setBall`,
`giveBall`, `teleport`, `setScore`, `setClock`, `setHalf`,
`setStamina`, `passTo`, `awardPenalty`, `player`, `players`.
Dipakai unit test untuk menempatkan skenario deterministik — hasil
tetap lewat fisika + aturan setelah penempatan (tidak mengarang gol).

## Batasan yang jujur (per 30 Nov 2026)

- **Cedera (`injury`)**: tipe event ada di kontrak, tetapi belum ada
  mekanisme cedera — tidak pernah di-emit.
- **VAR**: tidak diimplementasikan.
- **Tembok free kick**: pemain bertahan berkumpul di kotak saat free
  kick dekat, tetapi tidak ada barisan tembok (wall) formal yang
  melompat.
- **Blok tembakan**: SUDAH diimplementasikan (30 Nov 2026) — bek di
  jalur tembakan (radius 3,5 m, dot > 0,7) bisa memblok dengan
  probabilitas 0,15 + tackling01 × 0,35; event `"blocked"`, bola
  dibelokkan lepas. Probe 90 menit: 0–3 blok per pertandingan.
- **Offside trap**: flag taktik ada (`tactics.offsideTrap`) tetapi
  belum mengubah perilaku garis bertahan.
- **Tambahan waktu (stoppage time)**: tidak ada; babak berakhir tepat
  di durasi.
- **Handball**: tidak dimodelkan.
- **Kartu untuk protes / time-wasting**: tidak ada.
- **AI lawan belum punya "filosofi" per klub** (possession, low block,
  dsb.) — itu tugas agen AI-OPPONENT Gelombang 2, memakai `Tactics`
  + `difficulty` di sini sebagai fondasi.
- **Multiplayer**: engine deterministik dan siap server-authoritative,
  tetapi transport/jaringan/lobby bukan bagian modul ini.

## Test

`tests/unit/live-*.test.ts` (31 test): fisika bola, determinisme, gol
dari simulasi (Direct Play), offside, corner/throw-in/goal kick,
free kick, penalti, shootout, foul + kartu, extra time, stamina vs
kecepatan, coach command (pressing → lebih banyak tekel/intersep),
substitution, formation change, integrasi pemain asli (Arsenal, DB).
Jalankan: `npx vitest run tests/unit/live-*.test.ts`.
