// COACHLINE — Rombak Total (Agen 2: Lapangan + Laga Live 2D).
//
// Gaya kaca untuk layar laga live. Token dibaca dari var(--cl-*) dengan
// FALLBACK yang nilainya SAMA PERSIS dengan brief Agen 1 — bukan token
// baru dan bukan nilai berbeda:
//
//   --cl-bg #05080f · --cl-panel rgba(14,25,48,.72)
//   --cl-border rgba(255,255,255,.14) · --cl-accent #22c55e
//   --cl-text #f1f5f9 · --cl-text-2 #8fa3c0
//
// Bila Agen 1 sudah mendaratkan token + kelas .cl-glass/.cl-glass-card/
// .cl-topbar/.cl-dense-table/.cl-tabstrip/.cl-section-label di
// globals.css, var() di sini otomatis memakai nilai itu; kelas literal
// .cl-glass tetap dipasang di komponen supaya definisi global (bila ada)
// ikut berlaku. Inline style di sini hanya jaring pengaman agar kaca
// tetap tampil sebelum token global mendarat — dan harus DIHAPUS/rapikan
// bila nilainya bertentangan dengan token global final.
import type { CSSProperties } from "react";

/** Kelas kaca Agen 1 (dipakai apa adanya; definisi global bila ada). */
export const CL_GLASS = "cl-glass";
export const CL_GLASS_CARD = "cl-glass-card";
export const CL_TOPBAR = "cl-topbar";
export const CL_DENSE_TABLE = "cl-dense-table";
export const CL_TABSTRIP = "cl-tabstrip";
export const CL_SECTION_LABEL = "cl-section-label";

/** Panel kaca frosted: translusen + blur + border terang 1px. */
export const glassPanelStyle: CSSProperties = {
  background: "var(--cl-panel, rgba(14, 25, 48, 0.72))",
  border: "1px solid var(--cl-border, rgba(255, 255, 255, 0.14))",
  backdropFilter: "blur(14px)",
  WebkitBackdropFilter: "blur(14px)",
  boxShadow: "0 12px 32px -16px rgba(0, 0, 0, 0.7)",
};

/** Kartu kaca (panel + radius + highlight tepi atas). */
export const glassCardStyle: CSSProperties = {
  ...glassPanelStyle,
  borderRadius: 16,
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 12px 32px -16px rgba(0, 0, 0, 0.7)",
};

/** Bar atas kaca (scoreboard). */
export const glassTopbarStyle: CSSProperties = {
  ...glassPanelStyle,
  borderRadius: 16,
};

/** Label seksi kecil caps ala FM27. */
export const sectionLabelStyle: CSSProperties = {
  color: "var(--cl-text-2, #8fa3c0)",
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
};

/** Aksen hijau stadion (identitas COACHLINE). */
export const accentStyle: CSSProperties = {
  background: "var(--cl-accent, #22c55e)",
  color: "#052e16",
};
