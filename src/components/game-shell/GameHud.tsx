// COACHLINE — GameHud (UI Restructure, visual2).
// HUD atas ala game konsol: lambang klub + nama klub, nama manajer,
// tanggal musim, anggaran transfer, moral skuad, lonceng inbox.
// Murni presentasi: semua nilai + handler diteruskan lewat props dari
// pemilik layar (CareerHub / wrapper klasik). Testid dipertahankan
// sama seperti titlebar hub lama (hub-club-name, hub-date,
// hub-inbox-bell, hub-unread-badge, hub-continue, hub-go-to-match,
// hub-go-to-match-note) supaya E2E yang ada tetap berlaku.
// Mode "brand" (tanpa data karier) dipakai rel navigasi klasik.
"use client";

import type { ReactNode } from "react";

export interface GameHudProps {
  /** Lambang klub (ClubCrest) — opsional. */
  crest?: ReactNode;
  clubName?: string | null;
  managerName?: string | null;
  /** Label tanggal musim, mis. "Senin, 12 Agu 2026 · Musim 2026/27". */
  dateLabel?: string | null;
  /** Label anggaran transfer, mis. "€ 120 jt". */
  budgetLabel?: string | null;
  /** Label gaji/tahun (sub-teks anggaran). */
  wageLabel?: string | null;
  /** Moral skuad 0–100 — tampil bila ada. */
  morale?: number | null;
  /** Pesan belum dibaca. */
  unread?: number;
  /** Pesan yang butuh respons. */
  responseNeeded?: number;
  onInbox?: () => void;
  /** Aksi Continue (majukan hari). Bila tidak diisi, tombol tidak tampil. */
  onAdvance?: () => void;
  /** Aksi Go To Match. Bila tidak diisi, tombol tidak tampil. */
  onGoToMatch?: () => void;
  /** true = hari pertandingan (tombol aktif). */
  isMatchDay?: boolean;
  /** Label tombol Go To Match. */
  goToMatchLabel?: string;
  /** Title/keterangan tombol Go To Match saat nonaktif. */
  goToMatchTitle?: string;
  /** Catatan di bawah tombol Go To Match (laga berikutnya, dsb). */
  goToMatchNote?: string | null;
  /** Judul layar saat mode brand (rute klasik), mis. "Skuad". */
  screenTitle?: string | null;
  /** Buka/tutup menu samping (hamburger kiri). Bila tidak diisi,
   *  tombol hamburger tidak tampil — bar atas tetap berfungsi. */
  onMenuToggle?: () => void;
  /** Info klub/layar (ikon "i"). Bila tidak diisi, tombol tidak tampil. */
  onInfo?: () => void;
}

export default function GameHud({
  crest,
  clubName,
  managerName,
  dateLabel,
  budgetLabel,
  wageLabel,
  morale,
  unread = 0,
  responseNeeded = 0,
  onInbox,
  onAdvance,
  onGoToMatch,
  isMatchDay = false,
  goToMatchLabel,
  goToMatchTitle,
  goToMatchNote,
  screenTitle,
  onMenuToggle,
  onInfo,
}: GameHudProps) {
  const hasCareer = Boolean(clubName || managerName || dateLabel);
  return (
    <div className="cl2-hud cl-topbar" data-testid="game-hud">
      {/* Hamburger ala FM27: buka/tutup menu samping. */}
      {onMenuToggle ? (
        <button
          type="button"
          className="cl2-hud-menu"
          onClick={onMenuToggle}
          aria-label="Buka menu"
          data-testid="hud-menu-toggle"
        >
          <span aria-hidden>☰</span>
        </button>
      ) : null}

      {/* Identitas klub */}
      <div className="cl2-hud-group cl2-hud-group--grow">
        {crest}
        <div className="min-w-0">
          <p className="cl2-hud-value truncate" data-testid="hub-club-name">
            {clubName ?? (screenTitle ? "COACHLINE" : "Tanpa Klub")}
          </p>
          <p
            className="cl2-hud-sub cl2-hud-date-pill truncate"
            data-testid="hub-date"
          >
            {dateLabel ??
              (screenTitle
                ? `Mode Klasik · ${screenTitle}`
                : "Belum ada karier aktif")}
          </p>
        </div>
        {/* Ikon info ala FM27, di kanan identitas klub. */}
        {onInfo ? (
          <button
            type="button"
            className="cl2-hud-info"
            onClick={onInfo}
            aria-label="Info"
            data-testid="hud-info"
          >
            <span aria-hidden>i</span>
          </button>
        ) : null}
      </div>

      {/* Manajer */}
      {managerName ? (
        <div className="cl2-hud-group">
          <div>
            <p className="cl2-hud-label">Pelatih</p>
            <p className="cl2-hud-value cl2-num truncate" style={{ maxWidth: 180 }}>
              {managerName}
            </p>
          </div>
        </div>
      ) : null}

      {/* Anggaran */}
      {budgetLabel ? (
        <div className="cl2-hud-group">
          <div>
            <p className="cl2-hud-label">Anggaran Transfer</p>
            <p className="cl2-hud-value cl2-num">{budgetLabel}</p>
            {wageLabel ? <p className="cl2-hud-sub">{wageLabel}</p> : null}
          </div>
        </div>
      ) : null}

      {/* Moral skuad */}
      {typeof morale === "number" ? (
        <div className="cl2-hud-group">
          <div>
            <p className="cl2-hud-label">Moral Skuad</p>
            <p className="cl2-hud-value cl2-num">
              {morale}
              <span style={{ fontSize: "0.75rem", color: "var(--cl-text-2)" }}>/100</span>
            </p>
          </div>
        </div>
      ) : null}

      {/* Aksi: inbox + Continue + Go To Match */}
      <div className="cl2-hud-actions">
        {onInbox ? (
          <button
            type="button"
            className="cl2-hud-bell"
            onClick={onInbox}
            aria-label={`Kotak Masuk, ${unread} belum dibaca`}
            data-testid="hub-inbox-bell"
          >
            Inbox
            {unread > 0 && (
              <span className="cl2-hud-badge" data-testid="hub-unread-badge">
                {unread}
              </span>
            )}
            {responseNeeded > 0 && (
              <span className="cl-response-pill">Perlu respons ({responseNeeded})</span>
            )}
          </button>
        ) : null}
        {onAdvance ? (
          <button
            type="button"
            className="cl-btn-primary"
            onClick={onAdvance}
            data-testid="hub-continue"
          >
            Lanjutkan ▸
          </button>
        ) : null}
        {onGoToMatch ? (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              className="cl-btn-primary"
              onClick={onGoToMatch}
              disabled={!isMatchDay}
              title={goToMatchTitle}
              data-testid="hub-go-to-match"
            >
              {goToMatchLabel ?? (isMatchDay ? "Mainkan Laga Hari Ini" : "Laga Berikutnya")}
            </button>
            {!isMatchDay && goToMatchNote ? (
              <p
                className="cl2-hud-note"
                data-testid="hub-go-to-match-note"
              >
                {goToMatchNote}
              </p>
            ) : null}
          </div>
        ) : null}
        {!hasCareer && !onAdvance && !onGoToMatch && !onInbox ? (
          <p className="cl2-hud-sub">Real Football Manager · Musim 2026/27</p>
        ) : null}
      </div>
    </div>
  );
}
