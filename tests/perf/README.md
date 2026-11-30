# COACHLINE — Performance probes (`tests/perf/`)

Probe performa §15 (FPS / frame time / long frames / memori / draw calls).
Jalankan terhadap **server produksi dari salinan terisolasi** — jangan
dari working copy bersama (build di sana mengganggu agen lain).

## Jalankan

```bash
# 1. Salin repo ke direktori terisolasi (di luar /tmp — tmpfs VM hanya 512 MB)
rm -rf ~/workspace/coachline-phase3/perf-build/copy
cp -a ~/workspace/coachline ~/workspace/coachline-phase3/perf-build/copy
rm -rf ~/workspace/coachline-phase3/perf-build/copy/.next
ln -s ~/workspace/coachline/node_modules ~/workspace/coachline-phase3/perf-build/copy/node_modules

# 2. Build + jalankan prod di port unik (3211)
cd ~/workspace/coachline-phase3/perf-build/copy
npx next build
npx next start -p 3211   # biarkan jalan di satu terminal

# 3. Probe (dari working copy, di terminal lain)
cd ~/workspace/coachline
npx playwright test --config tests/perf/playwright.perf.config.ts
```

## Ambang batas

- **HARD** (selalu): median frame time ≤ 66 ms, p95 ≤ 250 ms, tanpa
  pageerror. Gagal = regresi nyata (di bawah 15 FPS).
- **STRICT** (`PERF_STRICT=1`): median ≤ 33 ms di Medium — hanya untuk
  perangkat GPU nyata. Di VM SwiftShader (software GL) angka Medium
  biasanya 25–45 ms, jadi STRICT merah di VM adalah **hasil yang
  diharapkan**, bukan alasan melonggarkan ambang. Laporkan apa adanya
  di `~/workspace/coachline-phase3/perf-report.md`.

## Unit test settings

```bash
npx vitest run tests/perf/game-graphics-settings.test.ts
```

(File ini sengaja di `tests/perf/` — bukan `tests/unit/` — agar seluruh
milik agen PERF berada di satu tempat; jalankan eksplisit seperti di atas.)
