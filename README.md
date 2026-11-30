# COACHLINE — Real Football Manager & Coach Career Simulator

Website game simulasi kehidupan pelatih sepak bola profesional.
UI default Bahasa Indonesia, landscape-first, dark premium + aksen hijau stadion.

## Status (Tahap 1 — Playable Foundation)

- Manager creator, career + club selection, player DB, squad, tactical editor,
  training system, save game.
- Riset Tahap 0 di `~/workspace/coachline-research/` (kepelatihan FIFA/UEFA/IFAB,
  provider API-Football vs Sportmonks, desain match engine, referensi visual TikTok).
- Data pemain: riset manual musim 2026/27 (pasca bursa musim panas 2026) di
  `~/workspace/coachline-research/data/` — per liga/klub dengan sumber + tanggal.
  Atribut 1–99 adalah **estimasi game**, bukan data resmi. Bagian yang belum
  terverifikasi ditandai **SIMULASI** di UI.

## Teknologi

Next.js 15 + TypeScript + Tailwind, Prisma + PostgreSQL (Neon saat deploy),
deploy Vercel. Repo: prataava/coachline (belum dibuat — push/deploy menunggu
approval user setelah verifikasi).

Tahap 1 berjalan dengan dataset JSON + save di localStorage; skema Prisma di
`prisma/schema.prisma` adalah kontrak data untuk wiring Neon saat deploy.
Tidak ada API key di repo/frontend.

## Perintah

- `npm run dev` — dev server port 3200
- `npm run build` — `prisma generate && next build`
- `npm test` — unit (vitest)
- `npm run test:e2e` — E2E (playwright, prod server port 3201)
- `npm start` — prod server port 3201

Port 3200/3201 sengaja TERPISAH dari MainBareng (3101/3102).

## Struktur

- `src/app/` — rute: `/` home, `/creator`, `/career`, `/squad`, `/players`,
  `/tactics`, `/training`, `/saves`
- `src/lib/engine/` — match, tactical, training, career engine (terpisah)
- `src/lib/data/` — tipe + dataset pemain/klub/liga
- `src/lib/providers/` — provider adapter (sample / api-football / sportmonks)
- `src/lib/store/` — state karier (localStorage Tahap 1)
