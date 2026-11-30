// COACHLINE — Global Football Data Engine: tipe inti (§9 spec global database).
//
// Prinsip keras:
//  - Internal ID stabil adalah primary key. NAMA BUKAN primary key — nama
//    bisa berubah (ejaan, transliterasi, sponsor) dan dua orang bisa
//    bernama sama. Lihat ids.ts untuk pembuatan ID.
//  - Setiap record WAJIB membawa sumber + status verifikasi. Tanpa sumber
//    record berstatus "Missing data" — tidak pernah disajikan sebagai fakta.
//  - Atribut game (rating 1–99, nilai pasar, gaji) adalah ESTIMASI GAME,
//    bukan fakta — dipisah keras di profile.ts dan wajib dilabeli di UI.

/** Status verifikasi record — persis §9 spec. */
export type VerificationStatus =
  | "Verified"
  | "Provider verified"
  | "Official source confirmed"
  | "Estimated"
  | "Historical unverified"
  | "Missing data"
  | "Outdated";

export const VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  "Verified",
  "Provider verified",
  "Official source confirmed",
  "Estimated",
  "Historical unverified",
  "Missing data",
  "Outdated",
];

/** Tingkat keyakinan 0–100. null = belum dinilai (bukan 0). */
export type ConfidenceLevel = number | null;

/**
 * Status lisensi aset visual (crest, logo, foto).
 * - "verified": hak pakai sudah dikonfirmasi (sumber resmi / provider berlisensi).
 * - "license-unclear": hak belum jelas — JANGAN distribusikan publik,
 *   pakai placeholder original bersih.
 * - "unknown": belum diperiksa sama sekali — jujur, jangan klaim resmi.
 * - "placeholder-original": aset placeholder original buatan COACHLINE.
 * - "not-applicable": entitas ini tidak punya aset visual terkait.
 */
export type LicenseStatus =
  | "verified"
  | "license-unclear"
  | "unknown"
  | "placeholder-original"
  | "not-applicable";

export const LICENSE_STATUSES: readonly LicenseStatus[] = [
  "verified",
  "license-unclear",
  "unknown",
  "placeholder-original",
  "not-applicable",
];

/** Sumber data eksternal yang dikenal engine. "manual-research" = riset manual COACHLINE. */
export type DataSourceKind =
  | "api-football"
  | "sportmonks"
  | "football-data-org"
  | "fifa"
  | "uefa"
  | "afc"
  | "league-official"
  | "club-official"
  | "federation-official"
  | "rsssf"
  | "manual-research"
  | "other";

export interface DataSource {
  kind: DataSourceKind;
  /** Nama sumber yang bisa dibaca manusia, mis. "API-Football". */
  name: string;
  /** URL sumber bila ada (halaman resmi / endpoint dokumentasi). */
  url?: string;
  /** Catatan cakupan / keterbatasan sumber ini. */
  note?: string;
}

/** Provenance lengkap satu record — dibawa setiap entitas Global*. */
export interface RecordProvenance {
  source: DataSource;
  /** ID record di sisi provider (bila ada). Bukan primary key internal. */
  externalProviderId?: string | number;
  /** Tanggal record pertama kali diambil, YYYY-MM-DD. */
  dateRetrieved: string | null;
  /** Terakhir diperbarui, ISO 8601. */
  lastUpdated: string | null;
  verificationStatus: VerificationStatus;
  confidence: ConfidenceLevel;
  licenseStatus: LicenseStatus;
}

export type EntityKind = "player" | "club" | "competition" | "nation";

/** Satu entri histori perubahan (audit trail sinkronisasi). */
export interface ChangeHistoryEntry {
  at: string;
  field: string;
  previousValue: string | null;
  newValue: string | null;
  source: string;
  verificationStatus: VerificationStatus;
}

export interface GlobalEntityBase {
  /** Internal ID stabil — primary key. Format: <prefix>-<8 hex>. */
  id: string;
  kind: EntityKind;
  provenance: RecordProvenance;
  /** Riwayat perubahan nilai field (audit trail). */
  changeHistory: ChangeHistoryEntry[];
}

/** Kategori pemain global (§1 spec): aktif / wonderkid / legenda / historis. */
export type GlobalPlayerCategory =
  | "active"
  | "young-talent"
  | "legend"
  | "historical";

export type PlayerActivityStatus =
  | "active"
  | "on-loan"
  | "free-agent"
  | "no-club"
  | "academy"
  | "retired";

export interface GlobalPlayer extends GlobalEntityBase {
  kind: "player";
  /** Nama lengkap resmi. Bukan key — hanya label tampilan. */
  fullName: string;
  /** ID provider eksternal lain (mis. API-Football id, Sportmonks id). */
  externalIds: Record<string, string | number>;
  category: GlobalPlayerCategory;
  activityStatus: PlayerActivityStatus;
  /** Klub saat ini (stable club ID) atau null bila tanpa klub / pensiun. */
  currentClubId: string | null;
  nationality: string | null;
  dateOfBirth: string | null;
  /** Posisi utama, mis. "ST", "CB". Fakta bila bersumber, null bila tak diketahui. */
  primaryPosition: string | null;
}

export interface GlobalClub extends GlobalEntityBase {
  kind: "club";
  officialName: string;
  country: string | null;
  /** Stable competition ID liga tempat klub bermain saat ini. */
  leagueId: string | null;
  stadium: string | null;
  foundedYear: number | null;
}

export type CompetitionType =
  | "league"
  | "domestic-cup"
  | "continental"
  | "international"
  | "friendly";

export interface GlobalCompetition extends GlobalEntityBase {
  kind: "competition";
  officialName: string;
  country: string | null;
  confederation: string | null;
  type: CompetitionType;
  currentSeason: string | null;
  tier: number | null;
}

export interface GlobalNation extends GlobalEntityBase {
  kind: "nation";
  officialName: string;
  /** Kode FIFA 3 huruf, mis. "IDN". Bukan primary key (kode bisa berubah). */
  fifaCode: string | null;
  confederation: string | null;
  /** Nama federasi, mis. "PSSI". */
  federationName: string | null;
}

export type GlobalRecord =
  | GlobalPlayer
  | GlobalClub
  | GlobalCompetition
  | GlobalNation;

/** Satu klaim dari satu provider tentang satu field — dipakai reconciliation. */
export interface FieldClaim {
  field: string;
  value: string;
  source: string;
  retrievedAt: string | null;
}
