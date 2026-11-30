// COACHLINE — Match shell: memuat skuad pertandingan (INTEGRATE-B, Gelombang 3).
//
// Masalah yang diperbaiki: kedua match shell membangun ulang pemain dari
// `getPlayersByClub(config.*.clubId)`. Klub historis (Legends, clubId
// `hist-*`) tidak ada di database modern dan skuad draft lintas-klub
// (Online) bukan satu klub — jadi pemain eksplisit diganti pemain
// sintetis bernama ID oleh engine (lihat synthPlayer di
// src/lib/engine/live/simulation.ts: nama = ID). Itu tidak jujur, jadi
// kedua agen (Legends + Online) tidak mengakali.
//
// Kontrak baru (tanpa mengubah engine / loader / database):
// - Bila `TeamSetup.players` menutupi SELURUH lineup + bench, pemain itu
//   dipakai apa adanya (nama benar, tanpa pemain sintetis, tanpa fetch
//   database sama sekali).
// - Bila hanya sebagian tertutup (atau tidak ada pemain eksplisit),
//   perilaku LAMA dipertahankan: skuad dimuat per klub via
//   getPlayersByClub; pemain eksplisit yang ada tetap dipakai, dan ID
//   yang tidak ada di skuad klub dicoba via getPlayerById (mis. pemain
//   pindah klub / konfigurasi lama) sebelum akhirnya dibiarkan kosong
//   seperti dulu (engine mensintesis dari ID — perilaku lama).
// - Urutan hasil selalu lineup lalu bench, sesuai `setup`.

import { getPlayerById, getPlayersByClub } from "@/lib/data/loader";
import type { MatchConfig, TeamSetup } from "@/app/play/types";
import type { Player } from "@/lib/data/types";

/** ID pemain yang dibutuhkan sebuah tim: lineup lalu bench. */
export function neededPlayerIds(setup: TeamSetup): string[] {
  return [...setup.lineup, ...setup.bench];
}

/**
 * Pemain eksplisit yang menutupi SELURUH lineup + bench (dalam urutan
 * lineup lalu bench), atau null bila cakupan tidak lengkap. Murni —
 * tidak menyentuh I/O, bisa diuji tanpa browser/database.
 */
export function explicitPlayersFor(setup: TeamSetup): Player[] | null {
  const explicit = setup.players ?? [];
  if (explicit.length === 0) return null;
  const byId = new Map(explicit.map((p) => [p.id, p]));
  const out: Player[] = [];
  for (const id of neededPlayerIds(setup)) {
    const p = byId.get(id);
    if (!p) return null;
    out.push(p);
  }
  return out;
}

/**
 * Muat skuad satu tim: pemain eksplisit dulu, lalu skuad klub, lalu
 * getPlayerById untuk ID yang masih hilang. ID yang tetap tidak
 * ditemukan dibiarkan kosong (perilaku lama — engine mensintesis).
 */
export async function loadTeamSquad(setup: TeamSetup): Promise<Player[]> {
  const complete = explicitPlayersFor(setup);
  if (complete) return complete;
  const explicitById = new Map(
    (setup.players ?? []).map((p) => [p.id, p]),
  );
  const clubSquad = await getPlayersByClub(setup.clubId).catch(() => []);
  const clubById = new Map(clubSquad.map((p) => [p.id, p]));
  const out: Player[] = [];
  for (const id of neededPlayerIds(setup)) {
    const p = explicitById.get(id) ?? clubById.get(id);
    if (p) {
      out.push(p);
      continue;
    }
    // ID tidak ada di skuad klub (mis. konfigurasi lama / pemain pindah
    // klub): coba database global sebelum menyerah seperti dulu.
    const global = await getPlayerById(id).catch(() => undefined);
    if (global) out.push(global);
  }
  return out;
}

/** Muat kedua skuad pertandingan (home + away) secara paralel. */
export async function loadMatchSquads(config: MatchConfig): Promise<{
  home: Player[];
  away: Player[];
}> {
  const [home, away] = await Promise.all([
    loadTeamSquad(config.home),
    loadTeamSquad(config.away),
  ]);
  return { home, away };
}

/** Ambil pemain dari skuad berdasarkan ID (urut sesuai `ids`), lewati yang hilang. */
export function playersForIds(squad: Player[], ids: string[]): Player[] {
  const byId = new Map(squad.map((p) => [p.id, p]));
  return ids
    .map((id) => byId.get(id))
    .filter((p): p is Player => p !== undefined);
}
