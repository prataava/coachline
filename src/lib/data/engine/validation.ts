// COACHLINE — Validasi record (§9 + §10 spec).
//
// Aturan keras: tiap record wajib punya sumber + status verifikasi.
// Tanpa sumber → status "Missing data", bukan fakta. Validasi tidak
// pernah "memperbaiki" data dengan mengarang nilai — ia hanya menandai.

import type {
  GlobalRecord,
  RecordProvenance,
  VerificationStatus,
} from "./types";
import { VERIFICATION_STATUSES } from "./types";

export interface ValidationIssue {
  field: string;
  severity: "error" | "warning";
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  /** True bila record boleh ditampilkan sebagai fakta terverifikasi. */
  presentableAsFact: boolean;
  issues: ValidationIssue[];
  /** Status yang seharusnya dipakai record ini (dikoreksi bila perlu). */
  effectiveStatus: VerificationStatus;
}

function isNonEmpty(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Validasi provenance satu record.
 * - Sumber kosong → error, effectiveStatus "Missing data".
 * - Status tidak dikenal → error.
 * - dateRetrieved kosong padahal sumber ada → warning (tetap tampil,
 *   tapi provenance-nya tidak lengkap).
 * - confidence di luar 0–100 → error.
 */
export function validateProvenance(
  provenance: RecordProvenance,
): ValidationResult {
  const issues: ValidationIssue[] = [];
  const hasSource = isNonEmpty(provenance.source.name);

  if (!hasSource) {
    issues.push({
      field: "provenance.source",
      severity: "error",
      message:
        "Record tanpa sumber: status harus 'Missing data', bukan fakta.",
    });
  }
  if (!VERIFICATION_STATUSES.includes(provenance.verificationStatus)) {
    issues.push({
      field: "provenance.verificationStatus",
      severity: "error",
      message: `Status verifikasi tidak dikenal: ${String(
        provenance.verificationStatus,
      )}.`,
    });
  }
  if (hasSource && !isNonEmpty(provenance.dateRetrieved)) {
    issues.push({
      field: "provenance.dateRetrieved",
      severity: "warning",
      message: "Sumber ada tetapi tanggal pengambilan tidak tercatat.",
    });
  }
  if (
    provenance.confidence !== null &&
    (provenance.confidence < 0 || provenance.confidence > 100)
  ) {
    issues.push({
      field: "provenance.confidence",
      severity: "error",
      message: "Confidence harus 0–100 atau null (belum dinilai).",
    });
  }

  const effectiveStatus: VerificationStatus = !hasSource
    ? "Missing data"
    : provenance.verificationStatus;
  const hasError = issues.some((i) => i.severity === "error");
  return {
    valid: !hasError,
    presentableAsFact:
      !hasError &&
      (effectiveStatus === "Verified" ||
        effectiveStatus === "Official source confirmed" ||
        effectiveStatus === "Provider verified"),
    issues,
    effectiveStatus,
  };
}

/**
 * Validasi satu record global lengkap (provenance + field identitas).
 * Field fakta yang kosong (mis. DOB null) BUKAN error — itu data yang
 * belum diketahui dan harus tampil sebagai "tidak diketahui", bukan
 * diisi karangan. Error hanya untuk: tanpa sumber, status tak dikenal,
 * dan nama/ID kosong.
 */
export function validateRecord(record: GlobalRecord): ValidationResult {
  const base = validateProvenance(record.provenance);
  const issues = [...base.issues];
  if (!isNonEmpty(record.id)) {
    issues.push({
      field: "id",
      severity: "error",
      message: "Record tanpa stable ID.",
    });
  }
  const displayName =
    record.kind === "player"
      ? record.fullName
      : record.kind === "club" || record.kind === "competition"
        ? record.officialName
        : record.officialName;
  if (!isNonEmpty(displayName)) {
    issues.push({
      field: "name",
      severity: "error",
      message: "Record tanpa nama tampilan.",
    });
  }
  const hasError = issues.some((i) => i.severity === "error");
  return {
    valid: !hasError,
    presentableAsFact: base.presentableAsFact && !hasError,
    issues,
    effectiveStatus: base.effectiveStatus,
  };
}

/**
 * Paksa status record menjadi "Missing data" bila sumbernya kosong.
 * Dipakai saat impor provider yang tidak menyertakan sumber — data
 * tetap tersimpan (untuk audit) tapi tidak pernah tampil sebagai fakta.
 */
export function coerceStatusForMissingSource(
  provenance: RecordProvenance,
): RecordProvenance {
  if (isNonEmpty(provenance.source.name)) return provenance;
  return { ...provenance, verificationStatus: "Missing data", confidence: null };
}
