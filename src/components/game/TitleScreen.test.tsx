// COACHLINE — unit test TitleScreen kaca (ROMBAK TOTAL, Agen T).
// Konsep title-glass: 3 kartu kaca, tab bawah (Beranda/Skuad/Taktik/
// Pasar Transfer/Profil), sudut kanan Pengaturan+Profil (TANPA pil
// gem), Lanjutkan jujur disabled tanpa save, tab hub tanpa save
// membuka panel info (bukan layar palsu), klik latar/Enter → onEnter.
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TitleScreen from "./TitleScreen";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// TitleScreen (seperti komponen Next lain) tidak mengimpor React —
// jsx: preserve + runtime otomatis Next. Di bawah vitest/esbuild,
// JSX-nya dikompilasi ke React.createElement, jadi sediakan React
// sebagai global untuk modul komponen ini.
(globalThis as unknown as { React: typeof React }).React = React;

let container: HTMLDivElement;
let root: Root | null = null;

function render(ui: React.ReactElement) {
  act(() => {
    root?.render(ui);
  });
}

function click(el: Element | null | undefined) {
  expect(el).not.toBeNull();
  act(() => {
    (el as HTMLElement).click();
  });
}

beforeEach(() => {
  window.localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
  vi.restoreAllMocks();
});

describe("TitleScreen", () => {
  it("me-render logo, 3 kartu kaca, 5 tab bawah, musim 2026/27", () => {
    render(<TitleScreen onEnter={() => undefined} />);
    expect(container.querySelector('[data-testid="title-screen"]')).not.toBeNull();
    expect(container.textContent).toContain("Coach");
    expect(container.textContent).toContain("Manajer Sepakbola");
    expect(container.textContent).toContain("2026/27");
    expect(container.querySelector('[data-testid="title-new-game"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="title-load-game"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="title-continue"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="title-tab-home"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="title-tab-squad"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="title-tab-tactics"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="title-tab-transfer"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="title-tab-profile"]')).not.toBeNull();
  });

  it("TIDAK ada pil gem/koin palsu — hanya ikon Pengaturan + Profil", () => {
    render(<TitleScreen onEnter={() => undefined} />);
    expect(container.textContent).not.toContain("12.540");
    expect(container.textContent).not.toContain("12,540");
    expect(
      container.querySelector('[data-testid="title-corner-settings"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="title-corner-profile"]'),
    ).not.toBeNull();
  });

  it("Lanjutkan Karier disabled jujur tanpa save, aktif dengan save", () => {
    render(<TitleScreen onEnter={() => undefined} hasSave={false} />);
    const btn = container.querySelector(
      '[data-testid="title-continue"]',
    ) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toContain("Belum ada save");

    render(
      <TitleScreen
        onEnter={() => undefined}
        hasSave
        saveSummary="Farhan · Tanpa Klub · 2026/27 (game)"
      />,
    );
    const btn2 = container.querySelector(
      '[data-testid="title-continue"]',
    ) as HTMLButtonElement;
    expect(btn2.disabled).toBe(false);
    expect(btn2.textContent).toContain("Farhan");
  });

  it("kartu Game Baru / Muat Game / Lanjutkan memanggil onNavigate", () => {
    const onNavigate = vi.fn();
    const onEnter = vi.fn();
    render(
      <TitleScreen
        onEnter={onEnter}
        onNavigate={onNavigate}
        hasSave
        saveSummary="Save"
      />,
    );
    click(container.querySelector('[data-testid="title-new-game"]'));
    expect(onNavigate).toHaveBeenCalledWith("career-wizard");
    click(container.querySelector('[data-testid="title-load-game"]'));
    expect(onNavigate).toHaveBeenCalledWith("load");
    click(container.querySelector('[data-testid="title-continue"]'));
    expect(onNavigate).toHaveBeenCalledWith("career-hub");
    expect(onNavigate).toHaveBeenCalledTimes(3);
    expect(onEnter).not.toHaveBeenCalled();
  });

  it("tab Profil memanggil onNavigate; tab hub tanpa save membuka panel info", () => {
    const onNavigate = vi.fn();
    render(
      <TitleScreen onEnter={() => undefined} onNavigate={onNavigate} />,
    );
    click(container.querySelector('[data-testid="title-tab-profile"]'));
    expect(onNavigate).toHaveBeenCalledWith("profile");
    click(container.querySelector('[data-testid="title-tab-squad"]'));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('[data-testid="title-career-panel"]')?.textContent,
    ).toContain("Belum ada karier aktif");
  });

  it("tab hub dengan save langsung ke career-hub", () => {
    const onNavigate = vi.fn();
    render(
      <TitleScreen
        onEnter={() => undefined}
        onNavigate={onNavigate}
        hasSave
        saveSummary="Save"
      />,
    );
    click(container.querySelector('[data-testid="title-tab-tactics"]'));
    expect(onNavigate).toHaveBeenCalledWith("career-hub");
    expect(
      container.querySelector('[data-testid="title-career-panel"]'),
    ).toBeNull();
  });

  it("klik tombol Masuk dan klik latar memanggil onEnter", () => {
    const onEnter = vi.fn();
    render(<TitleScreen onEnter={onEnter} />);
    click(container.querySelector('[data-testid="title-enter"]'));
    expect(onEnter).toHaveBeenCalledTimes(1);
    click(container.querySelector('[data-testid="title-screen"]'));
    expect(onEnter).toHaveBeenCalledTimes(2);
  });

  it("tanpa onNavigate, kartu jatuh ke onEnter", () => {
    const onEnter = vi.fn();
    render(<TitleScreen onEnter={onEnter} />);
    click(container.querySelector('[data-testid="title-new-game"]'));
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});
