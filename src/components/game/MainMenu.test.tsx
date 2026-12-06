// COACHLINE — unit test MainMenu kaca (ROMBAK TOTAL, Agen T).
// PLAY + Continue + 6 tile bertone + banner + tombol util
// (Tonton Pertandingan / Mode Klasik / Back to Title) — semua
// ter-render dan navigasi memanggil onNavigate dengan layar yang benar.
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MainMenu from "./MainMenu";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// React global untuk JSX di bawah vitest/esbuild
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

describe("MainMenu", () => {
  it("me-render PLAY, Continue, 6 tile, banner, dan 3 tombol util", () => {
    render(
      <MainMenu
        onNavigate={() => undefined}
        hasSave={false}
        saveSummary={null}
      />,
    );
    expect(container.querySelector('[data-testid="main-menu"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="menu-play"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="menu-continue"]')).not.toBeNull();
    for (const id of [
      "menu-new-game",
      "menu-load",
      "menu-quickplay",
      "menu-online",
      "menu-settings",
      "menu-profile",
    ]) {
      expect(container.querySelector(`[data-testid="${id}"]`)).not.toBeNull();
    }
    expect(container.querySelector('[data-testid="menu-watch"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="menu-legacy"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="menu-exit"]')).not.toBeNull();
    expect(container.textContent).toContain("Musim 2026/27");
  });

  it("tiap tile punya tone sendiri (S4 — bukan template identik)", () => {
    render(
      <MainMenu
        onNavigate={() => undefined}
        hasSave={false}
        saveSummary={null}
      />,
    );
    for (const tone of ["new", "load", "quick", "online", "settings", "profile"]) {
      expect(
        container.querySelector(`.cl-menu-tile--${tone}`),
      ).not.toBeNull();
    }
  });

  it("Continue disabled jujur tanpa save, aktif dengan save + ringkasan", () => {
    render(
      <MainMenu
        onNavigate={() => undefined}
        hasSave={false}
        saveSummary={null}
      />,
    );
    const btn = container.querySelector(
      '[data-testid="menu-continue"]',
    ) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(
      container.querySelector('[data-testid="continue-note"]'),
    ).not.toBeNull();

    render(
      <MainMenu
        onNavigate={() => undefined}
        hasSave
        saveSummary="Farhan · Tanpa Klub · 2026/27 (game)"
      />,
    );
    const btn2 = container.querySelector(
      '[data-testid="menu-continue"]',
    ) as HTMLButtonElement;
    expect(btn2.disabled).toBe(false);
    expect(btn2.textContent).toContain("Farhan");
  });

  it("klik tile dan tombol util memanggil onNavigate dengan layar yang benar", () => {
    const onNavigate = vi.fn();
    render(
      <MainMenu onNavigate={onNavigate} hasSave saveSummary="Save" />,
    );
    click(container.querySelector('[data-testid="menu-play"]'));
    expect(onNavigate).toHaveBeenCalledWith("modes");
    click(container.querySelector('[data-testid="menu-new-game"]'));
    expect(onNavigate).toHaveBeenCalledWith("career-wizard");
    click(container.querySelector('[data-testid="menu-load"]'));
    expect(onNavigate).toHaveBeenCalledWith("load");
    click(container.querySelector('[data-testid="menu-quickplay"]'));
    expect(onNavigate).toHaveBeenCalledWith("quickplay");
    click(container.querySelector('[data-testid="menu-online"]'));
    expect(onNavigate).toHaveBeenCalledWith("online");
    click(container.querySelector('[data-testid="menu-settings"]'));
    expect(onNavigate).toHaveBeenCalledWith("settings");
    click(container.querySelector('[data-testid="menu-profile"]'));
    expect(onNavigate).toHaveBeenCalledWith("profile");
    click(container.querySelector('[data-testid="menu-watch"]'));
    expect(onNavigate).toHaveBeenCalledWith("watch");
    click(container.querySelector('[data-testid="menu-legacy"]'));
    expect(onNavigate).toHaveBeenCalledWith("legacy");
    click(container.querySelector('[data-testid="menu-exit"]'));
    expect(onNavigate).toHaveBeenCalledWith("title");
    expect(onNavigate).toHaveBeenCalledTimes(10);
  });
});
