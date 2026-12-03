# COACHLINE — Cakupan Data (DATA-COVERAGE.md)

Dokumen ini mencatat liga mana yang **terverifikasi** dari riset manual,
liga mana yang **belum masuk**, dan aturan nilai game + estimator atribut.
Diperbarui setiap kali `database.json` di-merge ulang.

> **Prinsip:** jangan mengarang pemain/klub. Yang belum terverifikasi =
> **SIMULASI** dan **TIDAK** dimunculkan sebagai pilihan karier. Semua
> overall/atribut/market value/gaji adalah **ESTIMASI GAME** (bukan data
> resmi) — UI wajib melabelinya demikian (speks §4, R2).

Snapshot terakhir: **4 Desember 2026, ±00:35 WIB**
(merge dari `~/workspace/coachline-research/data/*.json` — 13 liga lama
pasca-audit 30 Nov 2026 + 8 liga baru riset 3 Des 2026; diff merge
membuktikan 13 liga lama 0 berubah — 0 klub/pemain lama berubah/hilang,
hanya +8 liga / +132 klub / +3.999 pemain).

## 1. Ringkasan

| | Jumlah |
|---|---|
| Liga terverifikasi | **21** |
| Klub terverifikasi | **382** |
| Pemain terverifikasi | **11.976** |
| Pemain dibuang saat merge (tanpa nama/posisi valid) | **0** |
| Klub tanpa pemain | **0** |
| Klub tanpa sumber | **0** |

Posisi: GK 1.386, DF 3.891, MF 3.727, FW 2.972.
Overall (estimasi game): 46–81. Market value tertinggi (estimasi):
€38,08 juta (Premier League).

## 2. Liga yang terverifikasi

Sumber per pemain/klub tercatat di `provenance` masing-masing record
(`source` + `sourceUrl` + `asOf`); tulang punggung riset adalah halaman
musim klub di Wikipedia (en) + UEFA.com + sumber silang (StatMuse,
Transfermarkt, FBref, dll. — lihat catatan per klub di `provenance`).
Tidak ada rating/atribut di file riset — atribut dibuat terpisah sebagai
estimasi game (lihat §5).

| Liga | Negara | Musim | Klub | Pemain | Sumber file | asOf |
|---|---|---|---|---|---|---|
| Premier League | Inggris | 2026/27 | 20 | 584 | `premier-league-squads-2026-27.json` | 2026-11-30 |
| Bundesliga | Jerman | 2026/27 | 18 | 534 | `bundesliga-squads-2026-27.json` | 2026-11-30 |
| La Liga | Spanyol | 2026/27 | 20 | 559 | `la-liga-squads-2026-27.json` | 2026-09-01 s.d. 2026-11-30 |
| Serie A | Italia | 2026/27 | 20 | 595 | `serie-a-squads-2026-27.json` | 2026-11-30 |
| Ligue 1 | Prancis | 2026/27 | 18 | 501 | `ligue-1-squads-2026-27.json` | 2026-11-30 |
| Primeira Liga | Portugal | 2026/27 | 18 | 573 | `primeira-liga-squads-2026-27.json` | 2026-11-30 |
| Eredivisie | Belanda | 2026/27 | 18 | 532 | `eredivisie-squads-2026-27.json` | 2026-11-30 |
| Campeonato Brasileiro Série A | Brasil | 2026 | 20 | 753 | `brasileirao-squads-2026.json` | 2026-11-30 |
| Saudi Pro League | Arab Saudi | 2026/27 | 18 | 614 | `saudi-pro-league-squads-2026-27.json` | 2026-11-30 |
| MLS | Amerika Serikat | 2026 | 30 | 932 | `mls-squads-2026.json` | 2026-11-30 |
| Liga 1 Indonesia | Indonesia | 2026/27 | 18 | 581 | `liga-indonesia-squads-2026-27.json` | 2026-07-17 s.d. 2026-11-29 |
| J1 League | Jepang | 2026 | 20 | 763 | `j1-league-squads-2026.json` | 2026-11-28 s.d. 2026-11-29 |
| K League 1 | Korea Selatan | 2026 | 12 | 456 | `k-league-1-squads-2026.json` | 2026-11-30 |
| Argentine Primera División | Argentina | 2026 | 30 | 933 | `argentine-primera-division-squads-2026.json` | 2026-12-03 |
| Austrian Bundesliga | Austria | 2026/27 | 12 | 380 | `austrian-bundesliga-squads-2026-27.json` | 2026-12-03 |
| Belgian Pro League | Belgia | 2026/27 | 18 | 526 | `belgian-pro-league-squads-2026-27.json` | 2026-12-03 |
| Danish Superliga | Denmark | 2026/27 | 12 | 343 | `danish-superliga-squads-2026-27.json` | 2026-12-03 |
| Liga MX | Meksiko | 2026/27 | 18 | 619 | `liga-mx-squads-2026-27.json` | 2026-12-03 |
| Scottish Premiership | Skotlandia | 2026/27 | 12 | 330 | `scottish-premiership-squads-2026-27.json` | 2026-12-03 |
| Süper Lig | Turki | 2026/27 | 18 | 505 | `super-lig-squads-2026-27.json` | 2026-12-03 |
| Swiss Super League | Swiss | 2026/27 | 12 | 363 | `swiss-super-league-squads-2026-27.json` | 2026-12-03 |

Catatan per liga:

- **J1 League kini lengkap (20/20 klub, 763 pemain)** — promosi Mito,
  V-Varen Nagasaki, JEF United Chiba; degradasi Yokohama FC, Shonan,
  Albirex Niigata (audit 30 Nov 2026).
- **K League 1 kini lengkap (12/12 klub)** pada snapshot ini.
- **K League 1** memuat Bucheon FC 1995 — **terverifikasi audit
  30 Nov 2026**: Bucheon benar peserta K League 1 2026 (promosi via
  playoff, finis 11, bertahan). Dugaan awal (Bucheon = K League 2) salah.
- **Liga 1 Indonesia** resmi bernama Super League (BRI Super League)
  musim 2026/27; nama liga di database mengikuti field `league` file
  riset ("Liga 1 Indonesia").
- **J1 League** musimnya adalah musim transisi 2026-27
  (7 Agu 2026 – 6 Jun 2027); field `season` mengikuti file riset ("2026").
- **La Liga**: catatan verifikasi per klub (konflik DOB/nomor, klub
  dengan verifikasi terlemah seperti Levante) tersimpan di
  `provenance.source` klub yang bersangkutan ("Catatan verifikasi: …").
- **8 liga baru (merge 4 Des 2026, riset 3 Des 2026):** komposisi liga
  terverifikasi melawan halaman musim Wikipedia masing-masing.
  Belgian Pro League 2026/27 = **18 klub** (bukan 16 — liga mengembang;
  promosi Beveren, La Louvière, Lommel). Liga MX: Mazatlán OUT,
  Atlante IN. Austrian Bundesliga: Austria Lustenau promosi,
  Blau-Weiß Linz degradasi. Argentine Primera División 2026 = 30 klub
  (28 bertahan + promosi Gimnasia (M) dan Estudiantes (RC)).
  Catatan kesenjangan DOB per liga ada di tabel kualitas di bawah;
  detail per klub di `*-COVERAGE.md` tiap liga di
  `~/workspace/coachline-visual2-db/` (Belgia: file menyebut 244 tanpa
  DOB, hitungan file sebenarnya **254** — pakai hitungan file).
  Kedelapan liga baru memakai config game default script (reputasi/
  keuangan/fasilitas basis 55 + jitter) karena belum ada di
  `LEAGUE_GAME_CONFIG` — lihat §4; estimator atribut memberi dorongan
  liga 0 dan pengali market value 0,7 (default) — lihat §5.

### Kualitas data (yang tidak terisi di file riset — dibiarkan kosong, tidak dikarang)

| Liga | Tanpa DOB | Tanpa umur | Tanpa nomor | Tanpa kewarganegaraan |
|---|---|---|---|---|
| Premier League | 1 | 1 | 0 | 0 |
| Bundesliga | 38 | 14 | 5 | 2 |
| La Liga | 208 | 44 | 12 | 32 |
| Serie A | 73 | 27 | 6 | 5 |
| Ligue 1 | 180 | 6 | 4 | 1 |
| Primeira Liga | 465 | 25 | 19 | 2 |
| Eredivisie | 372 | 31 | 9 | 1 |
| Brasileirão | 153 | 153 | 51 | 2 |
| Saudi Pro League | 234 | 234 | 18 | 30 |
| MLS | 494 | 400 | 18 | 25 |
| Liga 1 Indonesia | 18 | 18 | 4 | 1 |
| J1 League | 1 | 0 | 7 | 1 |
| K League 1 | 2 | 2 | 2 | 2 |
| Argentine Primera División | 926 | 849 | 26 | 2 |
| Austrian Bundesliga | 380 | 380 | 7 | 0 |
| Belgian Pro League | 254 | 2 | 2 | 1 |
| Danish Superliga | 79 | 3 | 7 | 2 |
| Liga MX | 23 | 15 | 10 | 69 |
| Scottish Premiership | 20 | 20 | 0 | 0 |
| Süper Lig | 93 | 93 | 0 | 0 |
| Swiss Super League | 11 | 0 | 0 | 0 |
| **Total** | **4.025** | **2.317** | **207** | **178** |

- Umur dihitung dari tanggal lahir per **30 Nov 2026** bila field `age`
  kosong; bila DOB dan umur sama-sama kosong, umur = `null` (tampil
  "tidak tersedia" di UI, jangan dikarang).
- Detail posisi mengikuti sumber (mis. CB/LB/RB/DM/CM/AM/LW/RW/ST, atau
  "LB/RB" bila sumber menyebut dua posisi); bila tidak ada, detail =
  kode posisi umum (GK/DF/MF/FW). Detail posisi bukan data taktis resmi.

### Insiden saat merge (dicatat agar tidak terulang)

- File `serie-a-squads-2026-27.json` **sempat terkontaminasi**: pada
  snapshot merge pertama (21:11 WIB) file itu berisi 40 klub — 20 klub
  Serie A + 20 klub Premier League yang tersalin ke dalamnya. Agen
  riset memperbaiki file tersebut sebelum merge final (sekarang 20 klub
  Serie A, 594 pemain). Sebagai pengaman, merge script kini mencetak
  **PERINGATAN** bila satu nama klub muncul di dua liga berbeda
  (`scripts/merge-research-data.ts`).

## 3. Liga yang BELUM masuk (SIMULASI fallback)

Untuk **Tahap 1, liga yang belum ada di `database.json` TIDAK dimunculkan
sebagai pilihan karier**. Jangan buat klub/pemain fiktif untuk liga-liga
ini. Daftar ini juga dipakai `syncStatus().pendingLeagues` di sample
provider.

**Liga prioritas spek §3 yang belum ada datanya:**

- 2. Bundesliga
- Championship, Segunda División, Serie B, Ligue 2, Liga Portugal 2
- Liga Australia
- Liga-liga Afrika

**Belum ada sama sekali (butuh riset/provider terpisah):**

- Tim nasional (senior putra/putri, U-23, U-21, U-20, U-19) + ranking FIFA
- Kompetisi internasional (Piala Dunia, UCL, UEL, Conference League,
  AFC Champions League, Copa Libertadores, Copa América, Euro, Piala
  Asia, Piala Afrika, Gold Cup, AFF Championship) + piala domestik
- Jadwal pertandingan / fixtures — `getFixtures()` saat ini
  mengembalikan `[]` sampai ada sumber jadwal terverifikasi
- Klasemen, statistik musim per pemain, riwayat transfer, data cedera

**File klub lepas (belum dirangkai menjadi file liga):**
`~/workspace/coachline-research/data/clubs/` berisi 30 file per klub
(Arsenal, Liverpool, Manchester City, Juventus, Milan, dll.) tanpa
field liga — file-file ini **tidak di-merge** karena tidak membawa
pengelompokan liga. Setelah agen riset merangkainya menjadi file
`*-squads-*.json` per liga, file itu langsung ikut merge berikutnya
(lihat §6).

## 4. Aturan nilai game per klub

Nilai-nilai ini **bukan fakta** — ditentukan dari tier liga + statur
klub, dihitung di `scripts/merge-research-data.ts` (bukan dari file
riset). Aturannya:

- **Reputasi (30–97):** basis per liga (Premier League 84, Bundesliga 82,
  La Liga 80, Serie A 78, Ligue 1 76, Primeira Liga 70, Eredivisie 68,
  Brasileirão 66, Saudi Pro League 64, MLS 62, J1 58, K League 1 56,
  Liga Indonesia 48) +
  daftar klub elite (mis. Real Madrid 96, Barcelona 95, Manchester
  City 95, Liverpool 93, Arsenal 92, PSG 92, Inter 90) + jitter
  deterministik −3..+3 untuk klub lain. Liga baru yang belum ada di
  konfigurasi memakai basis default 55 + peringatan di laporan merge.
  **Ke-8 liga baru (Argentina, Austria, Belgia, Denmark, Liga MX,
  Skotlandia, Süper Lig, Swiss) saat ini memakai default 55/55/55**
  (reputasi/keuangan/fasilitas) — nilai kurasi per liga belum ditetapkan,
  bukan karangan; tambahkan ke `LEAGUE_GAME_CONFIG` bila koordinator
  menetapkan basisnya.
- **Keuangan (25–95):** basis per liga (Premier League 74, Bundesliga 72,
  La Liga 70, Serie A/Ligue 1 68, MLS 65, Primeira Liga 62, J1 60,
  K League 1 58, Brasileirão 58, Eredivisie 60, Liga Indonesia 45;
  Saudi Pro League 80 karena daya belanja) +10 untuk klub elite +
  jitter −5..+5.
- **Fasilitas (25–95):** basis per liga (Premier League 76, Bundesliga 74,
  La Liga 72, Serie A/Ligue 1 70, MLS 68, Saudi 66, Primeira Liga 64,
  Eredivisie 64, J1 62, K League 1 60, Brasileirão 60,
  Liga Indonesia 48) + jitter −5..+5.
- **Target dewan:** dari reputasi — ≥90 "Menjuarai liga", 80–89
  "Finis di 4 besar", 70–79 "Finis di papan atas", 60–69 "Finis di
  papan tengah atas", 50–59 "Finis di papan tengah, hindari
  degradasi", <50 "Hindari degradasi". MLS memakai varian playoff
  (≥75 "Lolos ke playoff dan bersaing memperebutkan gelar",
  60–74 "Lolos ke playoff", <60 "Finis di papan tengah").
- **Rival:** label game dari daftar rivalitas yang umum diketahui
  (El Clásico, Derby della Madonnina, Le Classique, El Tráfico, dll.);
  113 klub belum punya rival yang dicatat → `""` (kosong, bukan
  ditebak). Rival boleh menyebut klub di luar database (mis. Lyon →
  AS Saint-Étienne).
- **Stadion:** hanya diisi bila namanya umum diketahui publik
  (daftar di merge script); 11 klub dikosongkan (`""`) karena tidak
  yakin — 6 klub Saudi Pro League (Abha, Al-Diriyah, Al-Faisaly,
  Al-Fayha, Al-Kholood, Neom SC) dan 5 klub baru Liga Indonesia
  (Bhayangkara Presisi Lampung, Dewa United Banten, Garudayaksa,
  Isenmulang Kalteng, Java United). **Jangan menebak stadion.**

## 5. Aturan estimator atribut

Implementasi: `src/lib/data/attributes.ts` (`estimateAttributes`).
Rumus lengkap terdokumentasi di header file itu; ringkasnya:

- **Deterministik** — hash FNV-1a dari ID pemain (`id` =
  `liga:klub:nama`), tanpa `Math.random()`. Panggil dua kali =
  hasil sama.
- **Overall dasar** = 54 + hash 0..1 × 18 (54–72) + dorongan liga
  (Premier League +7, La Liga/Bundesliga +6, Serie A/Ligue 1 +5,
  Primeira Liga +3, Eredivisie/Brasileirão +2, J1/Saudi +1,
  K League 1/MLS 0, Liga Indonesia −6)
  + penyesuaian umur (puncak 26–30: +2; ≤20: −2; ≥34: −3),
  dijepit ke 45–90. **Ke-8 liga baru belum ada di `LEAGUE_STRENGTH` /
  `LEAGUE_VALUE_MULTIPLIER`, jadi memakai default estimator (dorongan
  0, pengali market value 0,7)** — sama seperti liga tanpa config di
  atas; tambahkan bila koordinator menetapkan nilainya.
- **Potential** = overall + bonus umur (<19: +8..12; 19–21: +6;
  22–24: +3; 25–27: +1; 28+: +0), maks. 94.
- **Per atribut** = overall + offset posisi + offset detail +
  jitter hash −5..+5 + efek umur (fisik −1,2/tahun di atas 30,
  +2 bila ≤22; mental +0,5/tahun pengalaman s.d. +4), dijepit 30–99.
  Profil: GK unggul reflexes/handling/diving, bek tackling/marking,
  gelandang passing/vision, penyerang finishing/pace (pemetaan
  drill→atribut mengikuti R1 §6.1 — mis. latihan Passing melatih
  short/long passing + first touch; Pressing melatih tackling +
  work rate + anticipation).
- **Market value (EUR)** = (overall − 42)^2,6 × 1400 × pengali liga
  (PL 1,8; La Liga 1,6; Bundesliga 1,5; Serie A/Ligue 1 1,4; Saudi 1,2;
  MLS 1,0; Primeira Liga 0,9; Eredivisie 0,8; Brasileirão 0,7; J1 0,6;
  K League 0,55; Liga Indonesia 0,25) × faktor umur (puncak 21–27: 1,0; <21: 1,15;
  31–33: 0,7; ≥34: 0,5) × (1 + (potential − overall) × 0,03),
  dibulatkan ke €10.000, maks. €150 juta.
- **Gaji (EUR/tahun)** = market value × (0,05 + hash × 0,04),
  min. €1.000, maks. €25 juta (selalu di bawah market value).
- **Keterbatasan yang jujur:** estimator tidak punya sinyal kualitas
  per pemain (file riset tidak berisi rating/statistik), jadi pemain
  dalam satu liga punya sebaran overall yang mirip — bintang dan
  pemain pelapis tidak terbedakan dari data. Perbedaan nyata antar
  pemain baru akan muncul setelah ada data provider (statistik
  musim) atau penilaian manual. Nilai awal state game: fitness 85,
  morale 70, sharpness 60 (berubah lewat latihan/pertandingan).
- **Override kurasi bintang (Ronde 3, Des 2026):** sebagai koreksi
  atas keterbatasan di atas, 61 pemain bintang kelas dunia mendapat
  overall/potential koreksi dari tabel
  `src/lib/data/rating-overrides.ts`, diterapkan ke database.json
  oleh `scripts/apply-rating-overrides.mjs` (rentang 82–91; tidak ada
  pemain di atas 91). Nilai override adalah ESTIMASI GAME, bukan
  rating resmi — estimator hash di `attributes.ts` TIDAK diubah dan
  tetap menjadi sumber nilai semua pemain lain (maks. 90). Atribut
  per-skill, market value, dan gaji pemain override masih turunan
  estimator lama sehingga bisa terlihat lebih rendah daripada overall
  barunya. Bila database.json di-merge ulang dari riset, jalankan
  ulang script override tersebut (merge menimpa overall kembali ke
  estimator).

## 6. Cara menambah liga baru

1. Tambahkan satu file `*-squads-*.json` ke
   `~/workspace/coachline-research/data/` dengan format:
   `{ league, country, season, clubs: [{ club, source, sourceUrl,
   asOf, players: [{ name, position: GK|DF|MF|FW, detail, number,
   nationality, dob, age }] }] }`.
2. Jalankan dari `~/workspace/coachline`:
   `npx tsx scripts/merge-research-data.ts`
   (membaca ulang SEMUA file liga, memvalidasi, menulis ulang
   `src/lib/data/database.json`, mencetak laporan validasi).
3. Bila liga baru belum ada di `LEAGUE_GAME_CONFIG` (merge script) dan
   `LEAGUE_STRENGTH` / `LEAGUE_VALUE_MULTIPLIER` (attributes.ts),
   tambahkan konfigurasinya + perbarui tabel di dokumen ini.
4. Pemain tanpa nama atau tanpa posisi valid (GK/DF/MF/FW) **dibuang
   dan dicatat** di laporan merge — perbaiki di file riset, jangan di
   database.json (file hasil generate; jangan diedit manual).

## 7. Status provider

- **Aktif: sample provider** (`src/lib/providers/sample-provider.ts`) —
  menyajikan database lokal hasil merge ini. Tanpa key, tanpa jaringan.
- **Stub (belum dikonfigurasi):** API-Football
  (`api-football-provider.ts`) dan Sportmonks
  (`sportmonks-provider.ts`) — semua fungsi mengembalikan data kosong
  dan `syncStatus()` melaporkan `configured: false` + pesan
  "not configured". R2 merekomendasikan API-Football dulu saat key
  tersedia (free tier 100 req/hari, semua liga).
- **Pemilihan provider** hanya lewat env backend `FOOTBALL_PROVIDER`
  (`src/lib/providers/index.ts` — server-side saja). API key tidak
  pernah di frontend/repo/chat (speks §20).
