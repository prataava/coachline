// COACHLINE — Reconciliation (§9 spec).
//
// Bila dua provider bertentangan tentang satu field, engine TIDAK boleh
// diam-diam memilih satu dan membuang yang lain. Hasilnya:
//  - klaim yang bertentangan disimpan SEMUA (provenance per klaim),
//  - record ditandai belum terverifikasi ("Historical unverified" /
//    "Provider verified" dengan conflict flag — lihat status di bawah),
//  - konflik masuk daftar unresolved sampai manusia/provider ketiga
//    memutuskan.

import type { FieldClaim, VerificationStatus } from "./types";

export interface ReconciliationResult {
  /** Nilai yang disepakati, atau null bila ada konflik belum terselesaikan. */
  resolvedValue: string | null;
  /** True bila semua klaim sepakat (atau hanya satu klaim). */
  agreed: boolean;
  /** Klaim yang bertentangan — disimpan apa adanya, tidak dibuang. */
  conflictingClaims: FieldClaim[];
  /** Semua klaim yang masuk, apa adanya. */
  allClaims: FieldClaim[];
  /** Status yang harus dipakai record selama konflik belum selesai. */
  statusWhileUnresolved: VerificationStatus;
}

/**
 * Rekonsiliasi satu field dari beberapa klaim provider.
 * - 0 klaim → tidak ada nilai (Missing data).
 * - 1 klaim → nilai itu, agreed.
 * - Semua klaim bernilai sama (setelah trim) → nilai itu, agreed.
 * - Ada perbedaan → resolvedValue null, agreed false, semua klaim
 *   dipertahankan; status "Historical unverified" bila klaim menyangkut
 *   data historis, sonst "Provider verified" dengan konflik terbuka —
 *   pemanggil memakai `statusWhileUnresolved` dan mencatat konfliknya.
 */
export function reconcileField(
  claims: readonly FieldClaim[],
  opts: { historical?: boolean } = {},
): ReconciliationResult {
  const allClaims = [...claims];
  if (allClaims.length === 0) {
    return {
      resolvedValue: null,
      agreed: false,
      conflictingClaims: [],
      allClaims,
      statusWhileUnresolved: "Missing data",
    };
  }
  const distinct = [...new Set(allClaims.map((c) => c.value.trim()))];
  if (distinct.length === 1) {
    return {
      resolvedValue: distinct[0],
      agreed: true,
      conflictingClaims: [],
      allClaims,
      statusWhileUnresolved: "Verified",
    };
  }
  return {
    resolvedValue: null,
    agreed: false,
    conflictingClaims: allClaims,
    allClaims,
    statusWhileUnresolved: opts.historical
      ? "Historical unverified"
      : "Provider verified",
  };
}

/** Satu konflik terbuka yang menunggu keputusan. */
export interface OpenConflict {
  /** Stable ID entitas yang berkonflik. */
  entityId: string;
  entityKind: string;
  field: string;
  claims: FieldClaim[];
  openedAt: string;
  statusWhileUnresolved: VerificationStatus;
}

export function openConflict(
  entityId: string,
  entityKind: string,
  field: string,
  claims: readonly FieldClaim[],
  opts: { historical?: boolean } = {},
): OpenConflict | null {
  const result = reconcileField(claims, opts);
  if (result.agreed) return null;
  return {
    entityId,
    entityKind,
    field,
    claims: result.conflictingClaims,
    openedAt: new Date().toISOString(),
    statusWhileUnresolved: result.statusWhileUnresolved,
  };
}

/**
 * Menyelesaikan konflik dengan keputusan eksplisit: nilai mana yang
 * dipakai + alasan + sumber penentu (mis. sumber resmi / provider
 * ketiga). Keputusan dicatat — bukan penghapusan diam-diam.
 */
export interface ConflictResolution {
  conflict: OpenConflict;
  chosenValue: string;
  chosenSource: string;
  reason: string;
  resolvedAt: string;
  resolvedBy: string;
}

export function resolveConflict(
  conflict: OpenConflict,
  chosenValue: string,
  opts: { chosenSource: string; reason: string; resolvedBy: string },
): ConflictResolution {
  return {
    conflict,
    chosenValue,
    chosenSource: opts.chosenSource,
    reason: opts.reason,
    resolvedAt: new Date().toISOString(),
    resolvedBy: opts.resolvedBy,
  };
}
