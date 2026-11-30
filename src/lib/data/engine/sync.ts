// COACHLINE — Sync store + provider adapter (§9 spec).
//
// SyncStore adalah penyimpanan in-memory engine: menampung record
// global, konflik reconciliation yang belum selesai, dan menghasilkan
// snapshot status untuk admin data dashboard. Ini BUKAN database
// produksi — persistensi (Supabase/Neon/dsb.) diputuskan di Gelombang 3.
//
// Sinkronisasi provider NYATA saat ini SPEC-ONLY: tidak ada kunci API
// yang dikonfigurasi (API-Football / Sportmonks / football-data.org
// semuanya butuh kunci yang dipasang user sendiri), sehingga
// NoopProviderAdapter selalu mengembalikan "not-configured" — jujur,
// bukan sinkronisasi palsu.

import type {
  GlobalRecord,
  VerificationStatus,
} from "./types";
import { VERIFICATION_STATUSES } from "./types";
import { validateRecord } from "./validation";
import type { OpenConflict } from "./reconciliation";

export type ProviderSyncStatus =
  | "not-configured"
  | "ok"
  | "partial"
  | "failed";

export interface ProviderSyncResult {
  provider: string;
  status: ProviderSyncStatus;
  fetched: number;
  upserted: number;
  conflicts: number;
  message: string;
  at: string;
}

/**
 * Kontrak adapter provider. Implementasi nyata (API-Football dsb.)
 * mengimplementasikan interface ini; sampai ada kunci + implementasi,
 * pakai NoopProviderAdapter.
 */
export interface DataProviderAdapter {
  readonly providerName: string;
  /** Sinkronisasi satu batch. Tanpa kunci → "not-configured". */
  sync(store: SyncStore): Promise<ProviderSyncResult>;
}

/** Adapter stub jujur: tidak ada kunci API → tidak ada sinkronisasi. */
export class NoopProviderAdapter implements DataProviderAdapter {
  readonly providerName: string;
  constructor(providerName: string) {
    this.providerName = providerName;
  }
  async sync(_store: SyncStore): Promise<ProviderSyncResult> {
    return {
      provider: this.providerName,
      status: "not-configured",
      fetched: 0,
      upserted: 0,
      conflicts: 0,
      message:
        `Sinkronisasi ${this.providerName} belum dikonfigurasi: kunci API ` +
        "tidak tersedia (spec-only). Pasang kunci di environment sendiri " +
        "untuk mengaktifkan sync nyata.",
      at: new Date().toISOString(),
    };
  }
}

export interface SyncSnapshot {
  generatedAt: string;
  totalRecords: number;
  byKind: Record<string, number>;
  byStatus: Record<VerificationStatus, number>;
  bySource: Record<string, number>;
  /** Record tanpa sumber / berstatus Missing data. */
  missingData: { id: string; kind: string; label: string }[];
  /** Konflik reconciliation yang belum terselesaikan. */
  unresolvedConflicts: OpenConflict[];
  /** Record terakhir diperbarui (ISO) atau null bila kosong. */
  lastUpdated: string | null;
}

function displayLabel(r: GlobalRecord): string {
  switch (r.kind) {
    case "player":
      return r.fullName;
    case "club":
    case "competition":
    case "nation":
      return r.officialName;
  }
}

export class SyncStore {
  private readonly records = new Map<string, GlobalRecord>();
  private readonly conflicts: OpenConflict[] = [];

  upsert(record: GlobalRecord): void {
    const validation = validateRecord(record);
    const effective = validation.effectiveStatus;
    const stored: GlobalRecord = {
      ...record,
      provenance: { ...record.provenance, verificationStatus: effective },
    } as GlobalRecord;
    this.records.set(stored.id, stored);
  }

  get(id: string): GlobalRecord | undefined {
    return this.records.get(id);
  }

  addConflict(conflict: OpenConflict): void {
    this.conflicts.push(conflict);
  }

  resolveConflictAt(index: number): OpenConflict | undefined {
    return this.conflicts.splice(index, 1)[0];
  }

  get size(): number {
    return this.records.size;
  }

  snapshot(): SyncSnapshot {
    const byKind: Record<string, number> = {};
    const byStatus = Object.fromEntries(
      VERIFICATION_STATUSES.map((s) => [s, 0]),
    ) as Record<VerificationStatus, number>;
    const bySource: Record<string, number> = {};
    const missingData: SyncSnapshot["missingData"] = [];
    let lastUpdated: string | null = null;

    for (const record of this.records.values()) {
      byKind[record.kind] = (byKind[record.kind] ?? 0) + 1;
      byStatus[record.provenance.verificationStatus] += 1;
      const sourceName = record.provenance.source.name || "(tanpa sumber)";
      bySource[sourceName] = (bySource[sourceName] ?? 0) + 1;
      if (record.provenance.verificationStatus === "Missing data") {
        missingData.push({
          id: record.id,
          kind: record.kind,
          label: displayLabel(record),
        });
      }
      const updated = record.provenance.lastUpdated;
      if (updated && (!lastUpdated || updated > lastUpdated)) {
        lastUpdated = updated;
      }
    }

    return {
      generatedAt: new Date().toISOString(),
      totalRecords: this.records.size,
      byKind,
      byStatus,
      bySource,
      missingData,
      unresolvedConflicts: [...this.conflicts],
      lastUpdated,
    };
  }
}
