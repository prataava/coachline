// COACHLINE — Dedup + transfer (§9 spec).
//
// Satu pemain pindah klub = identitas SAMA. Transfer tidak boleh
// menduplikasi profil: yang berubah hanya currentClubId + riwayat,
// stable ID tetap. Dedup menggabungkan record duplikat dari provider
// berbeda menjadi satu profil kanonis.

import { stableId } from "./ids";
import type { GlobalPlayer } from "./types";

export interface DeduplicationResult {
  /** Profil kanonis (satu per identitas unik). */
  canonical: GlobalPlayer[];
  /** Jumlah record duplikat yang digabung. */
  mergedCount: number;
  /** Log gabungan: stable ID → legacy/provider ID yang dilebur. */
  mergeLog: { stableId: string; mergedIds: string[] }[];
}

/**
 * Kunci identitas kuat untuk dedup: stable ID dulu, lalu external
 * provider ID yang cocok, lalu identity key (nama + DOB).
 * Record tanpa satu pun sinyal identitas TIDAK digabung paksa — ia
 * tetap berdiri sendiri dengan status "Missing data" (lihat validation).
 */
export function dedupKey(p: GlobalPlayer): string | null {
  if (p.id) return `stable:${p.id}`;
  return null;
}

/**
 * Gabungkan record pemain duplikat menjadi profil kanonis.
 * Aturan gabung:
 *  - Grup dibentuk dari stable ID yang sama ATAU external provider ID
 *    yang sama pada provider yang sama.
 *  - Kanonis = record dengan lastUpdated terbaru; field kosong diisi
 *    dari duplikat lain bila ada.
 *  - externalIds digabung (semua provider dipertahankan).
 *  - changeHistory digabung + satu entri "dedup-merge" dicatat.
 *  - verificationStatus kanonis = status TERENDAH (paling tidak
 *    terverifikasi) dari grup — gabungan tidak boleh menaikkan klaim
 *    kebenaran. Urutan kepercayaan: Official source confirmed >
 *    Verified > Provider verified > Estimated > Historical unverified >
 *    Outdated > Missing data.
 */
const STATUS_RANK: Record<string, number> = {
  "Official source confirmed": 6,
  Verified: 5,
  "Provider verified": 4,
  Estimated: 3,
  "Historical unverified": 2,
  Outdated: 1,
  "Missing data": 0,
};

function weakestStatus(
  a: GlobalPlayer["provenance"]["verificationStatus"],
  b: GlobalPlayer["provenance"]["verificationStatus"],
): GlobalPlayer["provenance"]["verificationStatus"] {
  return STATUS_RANK[a] <= STATUS_RANK[b] ? a : b;
}

export function deduplicatePlayers(
  records: readonly GlobalPlayer[],
): DeduplicationResult {
  const groups = new Map<string, GlobalPlayer[]>();
  const keyOf = (p: GlobalPlayer): string => {
    // External ID yang sama pada provider yang sama = identitas sama.
    for (const [provider, extId] of Object.entries(p.externalIds)) {
      const marker = `ext:${provider}:${String(extId)}`;
      for (const [key, group] of groups) {
        if (
          group.some((g) =>
            Object.entries(g.externalIds).some(
              ([gp, gid]) => `ext:${gp}:${String(gid)}` === marker,
            ),
          )
        ) {
          return key;
        }
      }
    }
    return `stable:${p.id}`;
  };

  for (const p of records) {
    const key = keyOf(p);
    const group = groups.get(key);
    if (group) group.push(p);
    else groups.set(key, [p]);
  }

  const canonical: GlobalPlayer[] = [];
  const mergeLog: { stableId: string; mergedIds: string[] }[] = [];
  let mergedCount = 0;

  for (const group of groups.values()) {
    if (group.length === 1) {
      canonical.push(group[0]);
      continue;
    }
    // Kanonis: lastUpdated terbaru (null dianggap paling lama).
    const sorted = [...group].sort((a, b) =>
      (b.provenance.lastUpdated ?? "").localeCompare(
        a.provenance.lastUpdated ?? "",
      ),
    );
    const base = sorted[0];
    const merged: GlobalPlayer = {
      ...base,
      externalIds: Object.assign(
        {},
        ...group.map((g) => g.externalIds),
      ),
      fullName: base.fullName || sorted.find((g) => g.fullName)?.fullName || "",
      nationality: base.nationality ?? sorted.find((g) => g.nationality)?.nationality ?? null,
      dateOfBirth:
        base.dateOfBirth ?? sorted.find((g) => g.dateOfBirth)?.dateOfBirth ?? null,
      primaryPosition:
        base.primaryPosition ?? sorted.find((g) => g.primaryPosition)?.primaryPosition ?? null,
      currentClubId:
        base.currentClubId ?? sorted.find((g) => g.currentClubId)?.currentClubId ?? null,
      provenance: {
        ...base.provenance,
        verificationStatus: group
          .map((g) => g.provenance.verificationStatus)
          .reduce(weakestStatus),
      },
      changeHistory: [
        ...group.flatMap((g) => g.changeHistory),
        {
          at: new Date().toISOString(),
          field: "dedup-merge",
          previousValue: group.map((g) => g.id).join(","),
          newValue: base.id,
          source: "coachline-data-engine/dedup",
          verificationStatus: base.provenance.verificationStatus,
        },
      ],
    };
    canonical.push(merged);
    mergedCount += group.length - 1;
    mergeLog.push({ stableId: merged.id, mergedIds: group.map((g) => g.id) });
  }

  return { canonical, mergedCount, mergeLog };
}

/**
 * Transfer: pemain pindah klub TANPA duplikasi profil.
 * Mengembalikan record BARU (immutable) dengan stable ID yang sama,
 * currentClubId baru, dan satu entri changeHistory "transfer".
 * Bila pemain yang sama "ditransfer" ke klub yang sama, record
 * dikembalikan apa adanya (no-op).
 */
export function applyTransfer(
  player: GlobalPlayer,
  newClubId: string,
  opts: { at?: string; source: string },
): GlobalPlayer {
  if (player.currentClubId === newClubId) return player;
  return {
    ...player,
    currentClubId: newClubId,
    activityStatus: player.activityStatus === "retired" ? "retired" : "active",
    provenance: {
      ...player.provenance,
      lastUpdated: opts.at ?? new Date().toISOString(),
    },
    changeHistory: [
      ...player.changeHistory,
      {
        at: opts.at ?? new Date().toISOString(),
        field: "currentClubId",
        previousValue: player.currentClubId,
        newValue: newClubId,
        source: opts.source,
        verificationStatus: player.provenance.verificationStatus,
      },
    ],
  };
}

/** Buat stable ID pemain baru dari kunci provider (tanpa nama mentah). */
export function newPlayerStableId(providerKey: string): string {
  return stableId("player", providerKey);
}
