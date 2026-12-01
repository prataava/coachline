// COACHLINE shared UI kit — GameModal.
// Panel overlay yang TIDAK menutupi seluruh layar di landscape: panel samping
// kanan (default) atau panel tengah kecil (side="center"). Dipakai untuk
// Preferences, Dugout, Tactical Tweaks, detail pemain — tanpa meninggalkan
// layar utama (pola FM26/27). Escape / tombol tutup / klik backdrop menutup.
// Usage:
//   <GameModal open={open} onClose={close} title="Pengaturan">
//     …isi…
//   </GameModal>
"use client";

import React from "react";

import { useEffect, type ReactNode } from "react";

export function GameModal({
  open,
  onClose,
  title,
  children,
  side = "right",
  testId,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  side?: "right" | "center";
  testId?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="gk-modal-backdrop"
      data-testid={testId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="gk-modal-panel"
        data-side={side}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="gk-modal-head">
          <h2 className="text-lg font-black text-white">{title}</h2>
          <button
            type="button"
            className="gk-modal-close"
            aria-label="Tutup"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
