// Unit test: GameModal terpadu + ConfirmDialog (Gelombang 3).
// Portal ke document.body, Escape, klik backdrop, focus trap, scroll lock,
// dismissible=false, animasi keluar 180ms, fokus kembali ke pemicu.
//
// Render tanpa @testing-library (tidak ada di repo): react-dom/client +
// act dari React 19 di jsdom (pola tests/unit/ui-kit.test.tsx dan
// src/components/matchday/MatchdayOverlay.test.tsx).
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog, GameModal } from "./GameModal";
import type { ReactElement } from "react";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
  document.body.style.overflow = "";
  vi.useRealTimers();
});

function render(el: ReactElement) {
  if (!root) root = createRoot(container);
  act(() => {
    root!.render(el);
  });
  return container;
}

function click(el: Element | null | undefined) {
  expect(el).not.toBeNull();
  expect(el).not.toBeUndefined();
  act(() => {
    el!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function mousedown(el: Element | null | undefined) {
  expect(el).not.toBeNull();
  expect(el).not.toBeUndefined();
  act(() => {
    el!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  });
}

function keydown(key: string, opts?: { shiftKey?: boolean }) {
  act(() => {
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...opts,
      }),
    );
  });
}

function dialog() {
  return document.querySelector('[role="dialog"]');
}

function closeButton() {
  return document.querySelector(".gk-dialog-close") as HTMLButtonElement | null;
}

describe("GameModal", () => {
  it("tertutup = tidak render; terbuka = portal ke document.body + aria-labelledby", () => {
    const onClose = vi.fn();
    render(
      <GameModal open={false} onClose={onClose} title="Pengaturan">
        Isi
      </GameModal>,
    );
    expect(dialog()).toBeNull();
    render(
      <GameModal open={true} onClose={onClose} title="Pengaturan">
        Isi
      </GameModal>,
    );
    // Portal: dialog BUKAN anak container, melainkan anak document.body.
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.contains(dialog())).toBe(true);
    const d = dialog()!;
    expect(d.getAttribute("aria-modal")).toBe("true");
    const labelledBy = d.getAttribute("aria-labelledby");
    expect(labelledBy).not.toBeNull();
    expect(document.getElementById(labelledBy!)?.textContent).toBe("Pengaturan");
    expect(d.getAttribute("data-variant")).toBe("side");
    expect(d.getAttribute("data-size")).toBe("md");
  });

  it("alias deprecated side='center' dipetakan ke variant='center'", () => {
    render(
      <GameModal open onClose={() => {}} title="Tengah" side="center">
        Isi
      </GameModal>,
    );
    expect(dialog()!.getAttribute("data-variant")).toBe("center");
  });

  it("Escape menutup; tombol ✕ menutup; klik isi panel TIDAK menutup", () => {
    const onClose = vi.fn();
    render(
      <GameModal open onClose={onClose} title="Pengaturan">
        <button type="button" data-testid="isi">
          Isi
        </button>
      </GameModal>,
    );
    mousedown(document.querySelector('[data-testid="isi"]'));
    expect(onClose).not.toHaveBeenCalled();
    keydown("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
    click(closeButton());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("klik backdrop menutup", () => {
    const onClose = vi.fn();
    render(
      <GameModal open onClose={onClose} title="Pengaturan" testId="dlg">
        Isi
      </GameModal>,
    );
    mousedown(document.querySelector('[data-testid="dlg"]'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("fokus awal ke tombol ✕; Tab berputar di dalam panel; Shift+Tab berputar balik", () => {
    render(
      <GameModal
        open
        onClose={() => {}}
        title="Pengaturan"
        footer={
          <button type="button" data-testid="aksi">
            Simpan
          </button>
        }
      >
        <button type="button" data-testid="isi-1">
          Satu
        </button>
        <button type="button" data-testid="isi-2">
          Dua
        </button>
      </GameModal>,
    );
    const close = closeButton()!;
    expect(document.activeElement).toBe(close);
    // Urutan fokus: ✕ -> isi-1 -> isi-2 -> aksi (footer).
    const last = document.querySelector('[data-testid="aksi"]') as HTMLElement;
    last.focus();
    keydown("Tab");
    expect(document.activeElement).toBe(close);
    keydown("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("scroll lock saat buka, restore saat tutup", () => {
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <GameModal open={open} onClose={() => setOpen(false)} title="Pengaturan">
          Isi
        </GameModal>
      );
    }
    render(<Harness />);
    expect(document.body.style.overflow).toBe("hidden");
    click(closeButton());
    // Animasi keluar: dialog masih ada selama 180ms, scroll tetap terkunci.
    expect(dialog()).not.toBeNull();
    expect(document.body.style.overflow).toBe("hidden");
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(dialog()).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("fokus kembali ke elemen pemicu setelah modal ditutup", () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" data-testid="pemicu" onClick={() => setOpen(true)}>
            Buka
          </button>
          <GameModal open={open} onClose={() => setOpen(false)} title="Pengaturan">
            Isi
          </GameModal>
        </div>
      );
    }
    render(<Harness />);
    const trigger = container.querySelector('[data-testid="pemicu"]') as HTMLElement;
    trigger.focus();
    click(trigger);
    expect(document.activeElement).toBe(closeButton());
    click(closeButton());
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(document.activeElement).toBe(trigger);
  });

  it("dismissible=false: Escape + klik backdrop TIDAK menutup, tanpa tombol ✕", () => {
    const onClose = vi.fn();
    render(
      <GameModal open onClose={onClose} title="Terkunci" dismissible={false} testId="dlg">
        Isi
      </GameModal>,
    );
    expect(closeButton()).toBeNull();
    keydown("Escape");
    mousedown(document.querySelector('[data-testid="dlg"]'));
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
  });

  it("variant confirm + size sm; initialFocus primary fokus ke aksi primer", () => {
    render(
      <GameModal
        open
        onClose={() => {}}
        title="Hapus?"
        variant="confirm"
        initialFocus="primary"
        footer={
          <>
            <button type="button">Batal</button>
            <button type="button" data-testid="primer" data-autofocus>
              Ya, hapus
            </button>
          </>
        }
      >
        Yakin?
      </GameModal>,
    );
    const d = dialog()!;
    expect(d.getAttribute("data-variant")).toBe("confirm");
    expect(d.getAttribute("data-size")).toBe("sm");
    expect(document.activeElement).toBe(
      document.querySelector('[data-testid="primer"]'),
    );
  });
});

describe("ConfirmDialog", () => {
  it("konfirmasi + batal memanggil handler yang benar; label default Indonesia", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        onConfirm={onConfirm}
        onCancel={onCancel}
        title="Hapus Klub?"
        message="Yakin menghapus Arsenal? Tindakan ini tidak bisa dibatalkan."
      />,
    );
    expect(dialog()!.textContent).toContain("Yakin menghapus Arsenal?");
    const buttons = [...document.querySelectorAll(".gk-dialog-footer button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Batal", "Ya, hapus"]);
    click(buttons[1]);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    click(buttons[0]);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Escape membatalkan (bukan mengonfirmasi)", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        onConfirm={onConfirm}
        onCancel={onCancel}
        title="Keluar dari Laga?"
        message="Laga akan ditinggalkan."
        confirmLabel="Ya, keluar"
      />,
    );
    keydown("Escape");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
