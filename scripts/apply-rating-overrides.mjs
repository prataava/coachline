// COACHLINE — Script SEKALI-PAKAI: terapkan tabel override rating bintang
// (src/lib/data/rating-overrides.ts) ke src/lib/data/database.json.
//
//   node scripts/apply-rating-overrides.mjs
//
// Yang diubah per pemain override: HANYA `overall` + `potential`
// (potential dinaikkan bila masih di bawah overall baru). Nama, posisi,
// klub, id, atribut, market value, dan gaji TIDAK disentuh.
//
// Script ini aman dijalankan ulang (idempotent): pemain yang nilainya
// sudah sama dilewati. GAGAL (exit 1) bila ada id override yang tidak
// ditemukan di database.json, atau bila ada nilai override di luar
// rentang yang diizinkan — jadi tabel yang salah tidak bisa diam-diam
// masuk. Setelah jalan, regenerasi file split dengan `npm run data:split`.
//
// JANGAN pernah menjalankan ini bersamaan dengan merge ulang riset
// (scripts/merge-research-data.ts) — merge menimpa database.json;
// urutan yang benar: merge dulu, lalu script ini.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dbPath = join(root, "src", "lib", "data", "database.json");
const overridesPath = join(root, "src", "lib", "data", "rating-overrides.ts");

const MAX_OVERALL = 91;
const MAX_POTENTIAL = 94;
const MIN_OVERRIDE_OVERALL = 82;

// rating-overrides.ts adalah TypeScript murni (tanpa import runtime),
// jadi tabel bisa dibaca dengan regex sederhana tanpa dependensi build.
const src = readFileSync(overridesPath, "utf-8");
const entryRe =
  /\{\s*id:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*overall:\s*(\d+),\s*potential:\s*(\d+)\s*\}/g;
const overrides = [];
for (const m of src.matchAll(entryRe)) {
  overrides.push({
    id: m[1],
    name: m[2],
    overall: Number(m[3]),
    potential: Number(m[4]),
  });
}
if (overrides.length === 0) {
  console.error("FATAL: tidak ada entri override terbaca dari rating-overrides.ts");
  process.exit(1);
}

const db = JSON.parse(readFileSync(dbPath, "utf-8"));
const byId = new Map(db.players.map((p) => [p.id, p]));

const seen = new Set();
let applied = 0;
let skipped = 0;
for (const o of overrides) {
  if (seen.has(o.id)) {
    console.error(`FATAL: id duplikat di tabel override: ${o.id}`);
    process.exit(1);
  }
  seen.add(o.id);
  if (o.overall < MIN_OVERRIDE_OVERALL || o.overall > MAX_OVERALL) {
    console.error(
      `FATAL: overall override ${o.name} (${o.id}) = ${o.overall}, di luar ${MIN_OVERRIDE_OVERALL}–${MAX_OVERALL}`,
    );
    process.exit(1);
  }
  if (o.potential < o.overall || o.potential > MAX_POTENTIAL) {
    console.error(
      `FATAL: potential override ${o.name} (${o.id}) = ${o.potential}, harus ${o.overall}–${MAX_POTENTIAL}`,
    );
    process.exit(1);
  }
  const player = byId.get(o.id);
  if (!player) {
    console.error(
      `FATAL: id override tidak ada di database.json: ${o.id} (${o.name}) — periksa id dengan grep sebelum memasukkan`,
    );
    process.exit(1);
  }
  if (player.name !== o.name) {
    console.warn(
      `PERINGATAN: nama di DB "${player.name}" != nama tabel "${o.name}" untuk ${o.id} — tetap patch berdasarkan id`,
    );
  }
  if (player.overall === o.overall && player.potential === o.potential) {
    skipped += 1;
    continue;
  }
  console.log(
    `${player.name}: overall ${player.overall} -> ${o.overall}, potential ${player.potential} -> ${o.potential}`,
  );
  player.overall = o.overall;
  player.potential = o.potential;
  applied += 1;
}

writeFileSync(dbPath, `${JSON.stringify(db, null, 2)}\n`, "utf-8");
console.log(
  `Selesai: ${applied} pemain di-patch, ${skipped} sudah sesuai (total override: ${overrides.length}).`,
);
