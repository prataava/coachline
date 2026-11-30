// COACHLINE — Model identitas autentik (§5–§7 + §10 spec).
//
// EMPAT hal berbeda — JANGAN dipertukarkan:
//  1. bendera negara (FlagAsset) — simbol negara.
//  2. lambang federasi (FederationCrestAsset) — mis. lambang PSSI.
//  3. logo tim nasional (NationalTeamCrestAsset) — lencana timnas.
//  4. logo kompetisi (CompetitionLogoAsset) — mis. logo Premier League.
// Masing-masing punya tipe aset sendiri (`kind` berbeda) sehingga UI
// tidak bisa menampilkan bendera di tempat lambang federasi.
//
// Lisensi (§10): bila hak belum jelas → status "license-unclear" +
// placeholder original bersih. JANGAN logo generate-AI mirip crest
// resmi, JANGAN logo palsu yang menyerupai crest resmi.

import type { LicenseStatus, VerificationStatus } from "../engine/types";

/** Jenis aset visual — berbeda per identitas. */
export type IdentityAssetKind =
  | "club-crest"
  | "flag"
  | "federation-crest"
  | "national-team-crest"
  | "competition-logo";

export interface IdentityAssetBase {
  kind: IdentityAssetKind;
  /** URL sumber resmi / provider berlisensi. null = belum ada sumber sah. */
  sourceUrl: string | null;
  /** Nama sumber (mis. "Situs resmi klub", "API-Football"). */
  sourceName: string | null;
  licenseStatus: LicenseStatus;
  verificationStatus: VerificationStatus;
}

/** Placeholder original COACHLINE — monogram inisial, bukan tiruan crest. */
export interface OriginalPlaceholderAsset {
  kind: "placeholder-original";
  /** Inisial untuk monogram, mis. "FCB" → tampil "FC". */
  initials: string;
  /** Warna latar placeholder (hex, warna netral / warna klub bila diketahui). */
  backgroundColor: string;
  textColor: string;
  note: string;
}

export function originalPlaceholder(
  name: string,
  backgroundColor = "#1c2b1f",
): OriginalPlaceholderAsset {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const initials = words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return {
    kind: "placeholder-original",
    initials: initials || "?",
    backgroundColor,
    textColor: "#e8f0e8",
    note:
      "Placeholder original COACHLINE — crest resmi belum terverifikasi " +
      "lisensinya, jadi tidak ditampilkan crest apa pun yang menyerupai aslinya.",
  };
}

/** Satu versi crest klub: current / previous / vintage (per periode). */
export type CrestVersionKind = "current" | "previous" | "vintage";

export interface ClubCrestVersion extends IdentityAssetBase {
  kind: "club-crest";
  version: CrestVersionKind;
  /** Periode berlaku, mis. "2015–sekarang". null bila tak diketahui. */
  validFrom: string | null;
  validTo: string | null;
  /** Bila lisensi belum jelas, tampilkan placeholder ini, BUKAN crest. */
  placeholder: OriginalPlaceholderAsset;
}

export interface ClubIdentity {
  /** Stable ID klub (primary key — bukan nama). */
  stableId: string;
  /** Legacy ID database lama (untuk mapping, bukan key baru). */
  legacyId: string | null;
  officialName: string;
  shortName: string | null;
  country: string | null;
  leagueId: string | null;
  foundedYear: number | null;
  stadium: string | null;
  colors: string[];
  nickname: string | null;
  officialWebsite: string | null;
  /** Sumber data identitas ini. */
  dataSource: string | null;
  verificationStatus: VerificationStatus;
  /** Versi crest per periode — jangan pakai logo lama untuk identitas saat ini. */
  crests: ClubCrestVersion[];
  /** Crest yang aktif saat ini (bila ada + berlisensi), atau null. */
  currentCrest: ClubCrestVersion | null;
}

/** Status lisensi crest klub — "unknown" bila belum diverifikasi (jujur). */
export type ClubCrestLicenseStatus = LicenseStatus;

export interface FederationIdentity {
  stableId: string;
  officialName: string;
  shortName: string | null;
  country: string | null;
  fifaCode: string | null;
  confederation: string | null;
  foundedYear: number | null;
  officialWebsite: string | null;
  /** Lambang federasi — BUKAN bendera negara. */
  crest: IdentityAssetBase | null;
  verificationStatus: VerificationStatus;
}

export interface NationalTeamIdentity {
  stableId: string;
  /** Nama timnas, mis. "Timnas Indonesia". */
  officialName: string;
  nationStableId: string | null;
  federationStableId: string | null;
  fifaCode: string | null;
  confederation: string | null;
  /** Bendera negara — asetnya sendiri, bukan lambang federasi. */
  flag: IdentityAssetBase | null;
  /** Logo/lencana tim nasional — berbeda dari bendera & lambang federasi. */
  teamCrest: IdentityAssetBase | null;
  headCoach: string | null;
  verificationStatus: VerificationStatus;
}

export type CompetitionIdentityType =
  | "league"
  | "domestic-cup"
  | "continental"
  | "international";

export interface CompetitionIdentity {
  stableId: string;
  legacyId: string | null;
  officialName: string;
  shortName: string | null;
  country: string | null;
  confederation: string | null;
  type: CompetitionIdentityType;
  currentSeason: string | null;
  tier: number | null;
  officialWebsite: string | null;
  /** Logo kompetisi — berbeda dari logo klub/federasi/bendera. */
  logo: IdentityAssetBase | null;
  verificationStatus: VerificationStatus;
}
