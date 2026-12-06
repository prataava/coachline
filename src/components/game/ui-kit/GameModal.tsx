// COACHLINE shared UI kit — GameModal (sistem popup/modal terpadu).
//
// Satu-satunya modal bersama di repo. Panel samping kanan (variant="side",
// default, pola FM26/27 — lapangan tetap terlihat di kiri) atau modal
// tengah (variant="center" / "sheet" / "confirm").
//
// Perilaku: render via portal ke document.body; focus trap (Tab berputar
// di dalam panel, fokus kembali ke elemen pemicu saat tutup); scroll lock
// (dihitung bila modal bertumpuk); animasi masuk 300ms fade+scale
// (.cl-overlay-panel di src/app/motion.css) + animasi keluar 180ms
// sebelum unmount; hormat prefers-reduced-motion. Kaca frosted:
// panel memakai .cl-overlay-panel + .gk-dialog-panel (ui-kit.css).
// Escape / klik backdrop / tombol ✕ menutup bila dismissible. Bila
// beberapa modal terbuka, hanya yang paling atas menangani Escape/Tab.
// Panel: max-height 90dvh + scroll internal, max-width min(560px, 92vw).
//
// Props lama `side="right" | "center"` dipertahankan sebagai alias
// deprecated (dipetakan ke variant) supaya konsumen lama tidak pecah.
// Usage:
//   <GameModal open={open} onClose={close} title="Pengaturan" variant="side">
//     …isi…
//   </GameModal>
//   <ConfirmDialog open={open} onConfirm={hapus} onCancel={tutup}
//     title="Hapus Klub?" message="Tindakan ini tidak bisa dibatalkan." />
"use client";

import React from "react";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { GameButton } from "./GameButton";

export type GameModalVariant = "side" | "center" | "sheet" | "confirm";
export type GameModalSize = "sm" | "md" | "lg";

export type GameModalProps = {
  open: boolean;
  onClose: () => void;
  /** Wajib; dipakai sebagai aria-labelledby (id pada heading). */
  title: string;
  /** default "side" */
  variant?: GameModalVariant;
  /** default "md" (kecuali variant="confirm" -> "sm") */
  size?: GameModalSize;
  /** default true; false = gate sistem, tidak bisa ditutup pengguna */
  dismissible?: boolean;
  /** default = dismissible */
  closeOnBackdrop?: boolean;
  /** default = dismissible */
  closeOnEscape?: boolean;
  /** default = dismissible */
  showCloseButton?: boolean;
  /** "close" = tombol ✕ (default), "primary" = aksi primer footer, "none" = jangan pindah fokus */
  initialFocus?: "close" | "primary" | "none";
  testId?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** @deprecated pakai variant="side" | "center" */
  side?: "right" | "center";
};

export type ConfirmDialogProps = {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  message: string;
  /** default "Ya, hapus" */
  confirmLabel?: string;
  /** default "Batal" */
  cancelLabel?: string;
  /** default "danger" */
  tone?: "danger" | "default";
  testId?: string;
  /** data-testid tombol konfirmasi (untuk E2E) */
  confirmTestId?: string;
};

/** Durasi animasi keluar (ms) — harus sama dengan --cl-motion-exit di
 *  src/app/motion.css (.cl-overlay-panel[data-closing="true"]) dan
 *  gk-dialog-out di ui-kit.css. */
const EXIT_MS = 180;

/** Tumpukan modal yang sedang terbuka (id paling atas = paling akhir). */
const modalStack: string[] = [];

/** Penghitung scroll lock + nilai overflow body sebelum modal pertama. */
let openModalCount = 0;
let savedBodyOverflow = "";

function getFocusable(root: HTMLElement): HTMLElement[] {
  // Tanpa filter visibilitas berbasis layout (offsetParent/getClientRects
  // selalu kosong di jsdom) — elemen di dalam panel modal diasumsikan
  // terlihat; selector sudah mengecualikan yang disabled / tabindex -1.
  return [
    ...root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
        'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ];
}

export function GameModal({
  open,
  onClose,
  title,
  variant: variantProp,
  size: sizeProp,
  dismissible = true,
  closeOnBackdrop,
  closeOnEscape,
  showCloseButton,
  initialFocus = "close",
  testId,
  children,
  footer,
  side,
}: GameModalProps) {
  // Alias deprecated: side="right" -> variant "side", side="center" -> "center".
  const variant: GameModalVariant =
    variantProp ?? (side === "center" ? "center" : "side");
  const size: GameModalSize =
    sizeProp ?? (variant === "confirm" ? "sm" : "md");
  const canBackdrop = closeOnBackdrop ?? dismissible;
  const canEscape = closeOnEscape ?? dismissible;
  const showClose = showCloseButton ?? dismissible;

  const titleId = useId();
  const instanceId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const closeTimer = useRef<number | null>(null);
  const [rendered, setRendered] = useState(false);
  const [closing, setClosing] = useState(false);

  // --- Mount / unmount dengan animasi keluar 180ms ---
  useEffect(() => {
    if (open) {
      if (closeTimer.current !== null) {
        window.clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }
      setClosing(false);
      setRendered(true);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setRendered(false);
      setClosing(false);
      // Fokus kembali ke elemen pemicu (bila masih ada di dokumen).
      const trigger = triggerRef.current;
      triggerRef.current = null;
      if (trigger && document.contains(trigger)) trigger.focus({ preventScroll: true });
    }, EXIT_MS);
    return () => {
      if (closeTimer.current !== null) {
        window.clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // --- Tumpukan modal (hanya paling atas menangani Escape/Tab) ---
  useEffect(() => {
    if (!rendered) return;
    modalStack.push(instanceId);
    return () => {
      const i = modalStack.indexOf(instanceId);
      if (i !== -1) modalStack.splice(i, 1);
    };
  }, [rendered, instanceId]);

  // --- Scroll lock (dihitung bila modal bertumpuk) ---
  useEffect(() => {
    if (!rendered) return;
    if (openModalCount === 0) savedBodyOverflow = document.body.style.overflow;
    openModalCount += 1;
    document.body.style.overflow = "hidden";
    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) document.body.style.overflow = savedBodyOverflow;
    };
  }, [rendered]);

  // --- Fokus awal: simpan pemicu, lalu fokus ✕ / aksi primer ---
  useEffect(() => {
    if (!rendered || !open) return;
    const active = document.activeElement;
    triggerRef.current = active instanceof HTMLElement ? active : null;
    if (initialFocus === "none") return;
    const panel = panelRef.current;
    if (!panel) return;
    let target: HTMLElement | null = null;
    if (initialFocus === "primary") {
      // [data-autofocus] didahulukan (tombol konfirmasi ConfirmDialog ada
      // di urutan kedua footer) — query terpisah karena querySelector
      // dengan daftar selector mengembalikan elemen pertama di DOM, bukan
      // selector pertama yang cocok.
      target =
        panel.querySelector<HTMLElement>(".gk-dialog-footer [data-autofocus]") ??
        panel.querySelector<HTMLElement>(
          ".gk-dialog-footer button:not([disabled])",
        );
    }
    if (!target && showClose) {
      target = panel.querySelector<HTMLElement>(".gk-dialog-close");
    }
    if (!target) target = getFocusable(panel)[0] ?? null;
    target?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered]);

  // --- Escape + focus trap (hanya modal paling atas) ---
  const isTopmost = useCallback(
    () => modalStack[modalStack.length - 1] === instanceId,
    [instanceId],
  );

  useEffect(() => {
    if (!rendered) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isTopmost()) return;
      if (e.key === "Escape") {
        if (!canEscape) return;
        // Hentikan handler global (mis. toggle pause Direct Play) supaya
        // Esc hanya menutup modal, bukan sekaligus mengubah state game.
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      // Hentikan handler global (Direct Play preventDefault Tab) supaya
      // Tab tetap menggerakkan fokus di dalam modal.
      e.stopPropagation();
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = getFocusable(panel);
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rendered, canEscape, onClose, isTopmost]);

  if (!rendered || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="gk-dialog-backdrop gk-modal-backdrop cl-overlay-backdrop"
      data-testid={testId}
      data-variant={variant}
      data-closing={closing || undefined}
      onMouseDown={(e) => {
        if (canBackdrop && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="gk-dialog-panel gk-modal-panel cl-overlay-panel"
        data-variant={variant}
        data-size={size}
        data-closing={closing || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="gk-dialog-head gk-modal-head">
          <h2 id={titleId} className="text-lg font-black text-white">
            {title}
          </h2>
          {showClose && (
            <button
              type="button"
              className="gk-dialog-close gk-modal-close"
              aria-label="Tutup"
              onClick={onClose}
            >
              ✕
            </button>
          )}
        </div>
        <div className="mt-3">{children}</div>
        {footer && <div className="gk-dialog-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Wrapper tipis untuk konfirmasi destruktif (hapus/keluar/reset, …).
 *  Copy pesan dipertahankan dari mekanisme inline lama yang digantikannya. */
export function ConfirmDialog({
  open,
  onConfirm,
  onCancel,
  title,
  message,
  confirmLabel = "Ya, hapus",
  cancelLabel = "Batal",
  tone = "danger",
  testId,
  confirmTestId,
}: ConfirmDialogProps) {
  return (
    <GameModal
      open={open}
      onClose={onCancel}
      title={title}
      variant="confirm"
      size="sm"
      initialFocus="primary"
      testId={testId}
      footer={
        <>
          <GameButton variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </GameButton>
          <GameButton
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            data-autofocus
            data-testid={confirmTestId}
          >
            {confirmLabel}
          </GameButton>
        </>
      }
    >
      <p className="text-sm text-zinc-300">{message}</p>
    </GameModal>
  );
}
