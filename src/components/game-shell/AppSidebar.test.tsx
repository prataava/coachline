// COACHLINE — unit test AppSidebar (GELOMBANG 2: SIDEBAR VERTIKAL).
//
// Render tanpa @testing-library (tidak ada di repo): react-dom/client +
// act dari React 19 di jsdom (pola tests/unit/ui-kit.test.tsx).
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppSidebar, {
  GAME_SIDEBAR_SECTIONS,
  LEGACY_SIDEBAR_SECTIONS,
  SIDEBAR_COLLAPSED_KEY,
  sidebarActiveScreen,
  useSidebarCollapsed,
} from "./AppSidebar";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// AppSidebar (seperti komponen Next lain) tidak mengimpor React —
// jsx: preserve + runtime otomatis Next. Di bawah vitest/esbuild, JSX-nya
// dikompilasi ke React.createElement, jadi sediakan React sebagai global
// untuk modul komponen ini.
(globalThis as unknown as { React: typeof React }).React = React;

// next/link di jsdom: ganti dengan anchor biasa supaya render tidak
// bergantung pada App Router.
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

let container: HTMLDivElement;
let root: Root | null = null;

function render(ui: React.ReactElement) {
  act(() => {
    root?.render(ui);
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

describe("GAME_SIDEBAR_SECTIONS", () => {
  it("16 item dalam 4 seksi (Utama, Karier, Mode, Sistem)", () => {
    expect(GAME_SIDEBAR_SECTIONS.map((s) => s.title)).toEqual([
      "Utama",
      "Karier",
      "Mode",
      "Sistem",
    ]);
    const total = GAME_SIDEBAR_SECTIONS.reduce(
      (n, s) => n + s.items.length,
      0,
    );
    expect(total).toBe(16);
  });

  it("semua testid sidebar unik", () => {
    const ids = GAME_SIDEBAR_SECTIONS.flatMap((s) =>
      s.items.map((i) => i.testId),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("sidebarActiveScreen", () => {
  it("dressing-room dan career-wizard aktif sebagai Karier Manajer", () => {
    expect(sidebarActiveScreen("dressing-room")).toBe("career-hub");
    expect(sidebarActiveScreen("career-wizard")).toBe("career-hub");
  });

  it("layar lain aktif persis dirinya sendiri", () => {
    expect(sidebarActiveScreen("menu")).toBe("menu");
    expect(sidebarActiveScreen("modes")).toBe("modes");
    expect(sidebarActiveScreen("settings")).toBe("settings");
  });
});

describe("AppSidebar variant game", () => {
  it("me-render 16 tombol navigasi", () => {
    render(<AppSidebar current="menu" onNavigate={() => undefined} />);
    const buttons = container.querySelectorAll(
      '[data-testid^="sidebar-nav-"]',
    );
    expect(buttons.length).toBe(16);
  });

  it("item aktif mendapat aria-current=page", () => {
    render(<AppSidebar current="modes" onNavigate={() => undefined} />);
    const active = container.querySelector('[data-testid="sidebar-nav-modes"]');
    expect(active?.getAttribute("aria-current")).toBe("page");
    expect(active?.getAttribute("data-active")).toBe("true");
    const inactive = container.querySelector('[data-testid="sidebar-nav-menu"]');
    expect(inactive?.getAttribute("aria-current")).toBeNull();
  });

  it("dressing-room menyorot Karier Manajer, bukan Ruang Ganti", () => {
    render(
      <AppSidebar current="dressing-room" onNavigate={() => undefined} />,
    );
    expect(
      container
        .querySelector('[data-testid="sidebar-nav-career-hub"]')
        ?.getAttribute("aria-current"),
    ).toBe("page");
    expect(
      container
        .querySelector('[data-testid="sidebar-nav-dressing-room"]')
        ?.getAttribute("aria-current"),
    ).toBeNull();
  });

  it("klik item memanggil onNavigate dengan layar tujuannya", () => {
    const onNavigate = vi.fn();
    render(<AppSidebar current="menu" onNavigate={onNavigate} />);
    const btn = container.querySelector(
      '[data-testid="sidebar-nav-legends"]',
    ) as HTMLButtonElement;
    act(() => {
      btn.click();
    });
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith("legends");
  });

  it("tidak me-render tombol Back sendiri", () => {
    render(<AppSidebar current="menu" onNavigate={() => undefined} />);
    expect(container.querySelector('[data-testid="game-back"]')).toBeNull();
    expect(container.querySelector('[data-testid="back-to-title"]')).toBeNull();
  });

  it("collapsed=true menandai aside + tombol toggle membentang", () => {
    render(
      <AppSidebar
        current="menu"
        onNavigate={() => undefined}
        collapsed
        onToggleCollapse={() => undefined}
      />,
    );
    const aside = container.querySelector('[data-testid="app-sidebar"]');
    expect(aside?.getAttribute("data-collapsed")).toBe("true");
    const toggle = container.querySelector(
      '[data-testid="sidebar-collapse"]',
    );
    expect(toggle?.getAttribute("aria-label")).toBe("Bentangkan sidebar");
  });

  it("klik toggle memanggil onToggleCollapse", () => {
    const onToggleCollapse = vi.fn();
    render(
      <AppSidebar
        current="menu"
        onNavigate={() => undefined}
        collapsed={false}
        onToggleCollapse={onToggleCollapse}
      />,
    );
    const toggle = container.querySelector(
      '[data-testid="sidebar-collapse"]',
    ) as HTMLButtonElement;
    act(() => {
      toggle.click();
    });
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);
  });
});

describe("AppSidebar variant legacy", () => {
  it("me-render 8 tautan termasuk /creator yang dulu hilang", () => {
    render(<AppSidebar variant="legacy" activePath="/squad" />);
    const links = container.querySelectorAll(
      '[data-testid^="sidebar-legacy-"]',
    );
    expect(links.length).toBe(8);
    const hrefs = [...links].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/creator?shell=1");
    expect(LEGACY_SIDEBAR_SECTIONS.reduce((n, s) => n + s.items.length, 0)).toBe(8);
  });

  it("activePath menyorot tautan yang cocok", () => {
    render(<AppSidebar variant="legacy" activePath="/squad" />);
    expect(
      container
        .querySelector('[data-testid="sidebar-legacy-squad"]')
        ?.getAttribute("aria-current"),
    ).toBe("page");
    expect(
      container
        .querySelector('[data-testid="sidebar-legacy-tactics"]')
        ?.getAttribute("aria-current"),
    ).toBeNull();
  });

  it("Back to Title ada dan menghapus layar tersimpan saat diklik", () => {
    window.localStorage.setItem("coachline:game:screen", "career-hub");
    render(<AppSidebar variant="legacy" activePath="/squad" />);
    const back = container.querySelector(
      '[data-testid="back-to-title"]',
    ) as HTMLAnchorElement;
    expect(back).not.toBeNull();
    expect(back.getAttribute("href")).toBe("/");
    act(() => {
      back.click();
    });
    expect(window.localStorage.getItem("coachline:game:screen")).toBeNull();
  });
});

describe("useSidebarCollapsed", () => {
  function Probe() {
    const { collapsed, toggle } = useSidebarCollapsed();
    return (
      <button
        type="button"
        data-testid="probe-toggle"
        data-collapsed={collapsed ? "true" : "false"}
        onClick={toggle}
      >
        {collapsed ? "ciut" : "bentang"}
      </button>
    );
  }

  it("default terbentang, toggle menyimpan ke localStorage", () => {
    render(<Probe />);
    const btn = container.querySelector(
      '[data-testid="probe-toggle"]',
    ) as HTMLButtonElement;
    expect(btn.getAttribute("data-collapsed")).toBe("false");
    act(() => {
      btn.click();
    });
    expect(btn.getAttribute("data-collapsed")).toBe("true");
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("1");
    act(() => {
      btn.click();
    });
    expect(btn.getAttribute("data-collapsed")).toBe("false");
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("0");
  });

  it("membaca nilai tersimpan saat mount", () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    render(<Probe />);
    const btn = container.querySelector(
      '[data-testid="probe-toggle"]',
    ) as HTMLButtonElement;
    expect(btn.getAttribute("data-collapsed")).toBe("true");
  });
});

describe("AppSidebar pemicu seksi + panel slide-over (ROMBAK TOTAL)", () => {
  function clickEl(el: Element | null | undefined) {
    expect(el).not.toBeNull();
    act(() => {
      (el as HTMLElement).click();
    });
  }

  it("mode terbentang: 4 pemicu seksi, klik menciutkan seksi Mode (8 item hilang)", () => {
    render(<AppSidebar current="menu" onNavigate={() => undefined} />);
    const triggers = container.querySelectorAll(
      '[data-testid^="sidebar-section-"]',
    );
    expect(triggers.length).toBe(4);
    expect(
      container.querySelectorAll('[data-testid^="sidebar-nav-"]').length,
    ).toBe(16);
    clickEl(container.querySelector('[data-testid="sidebar-section-mode"]'));
    expect(
      container.querySelectorAll('[data-testid^="sidebar-nav-"]').length,
    ).toBe(8);
    expect(
      container.querySelector('[data-testid="sidebar-nav-online"]'),
    ).toBeNull();
    // Klik lagi = bentang kembali.
    clickEl(container.querySelector('[data-testid="sidebar-section-mode"]'));
    expect(
      container.querySelectorAll('[data-testid^="sidebar-nav-"]').length,
    ).toBe(16);
  });

  it("mode rel (collapsed): data-rail=true, pemicu membuka flyout seksi", () => {
    render(
      <AppSidebar
        current="menu"
        onNavigate={() => undefined}
        collapsed
        onToggleCollapse={() => undefined}
      />,
    );
    const aside = container.querySelector('[data-testid="app-sidebar"]');
    expect(aside?.getAttribute("data-rail")).toBe("true");
    expect(container.querySelector('[data-testid="sidebar-flyout"]')).toBeNull();
    clickEl(container.querySelector('[data-testid="sidebar-section-mode"]'));
    const flyout = container.querySelector('[data-testid="sidebar-flyout"]');
    expect(flyout).not.toBeNull();
    expect(flyout?.getAttribute("aria-label")).toBe("Menu Mode");
    expect(
      flyout?.querySelectorAll('[data-testid^="sidebar-flyout-"]').length,
    ).toBe(8);
    // 16 item nav utama tetap ada di DOM (disembunyikan CSS saja).
    expect(
      container.querySelectorAll('[data-testid^="sidebar-nav-"]').length,
    ).toBe(16);
  });

  it("klik item flyout memanggil onNavigate dan menutup flyout", () => {
    const onNavigate = vi.fn();
    render(
      <AppSidebar
        current="menu"
        onNavigate={onNavigate}
        collapsed
        onToggleCollapse={() => undefined}
      />,
    );
    clickEl(container.querySelector('[data-testid="sidebar-section-mode"]'));
    clickEl(container.querySelector('[data-testid="sidebar-flyout-online"]'));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith("online");
    expect(container.querySelector('[data-testid="sidebar-flyout"]')).toBeNull();
  });

  it("klik pemicu yang sama menutup flyout", () => {
    render(
      <AppSidebar
        current="menu"
        onNavigate={() => undefined}
        collapsed
        onToggleCollapse={() => undefined}
      />,
    );
    clickEl(container.querySelector('[data-testid="sidebar-section-sistem"]'));
    expect(container.querySelector('[data-testid="sidebar-flyout"]')).not.toBeNull();
    clickEl(container.querySelector('[data-testid="sidebar-section-sistem"]'));
    expect(container.querySelector('[data-testid="sidebar-flyout"]')).toBeNull();
  });
});

describe("AppSidebar indikator scroll nav (ROMBAK TOTAL, D9)", () => {
  it("tanpa overflow tidak ada strip; meluber -> strip muncul; sudah di bawah -> strip hilang", () => {
    render(<AppSidebar current="menu" onNavigate={() => undefined} />);
    const nav = container.querySelector(
      '[data-testid="app-sidebar-nav"]',
    ) as HTMLElement;
    expect(nav).not.toBeNull();
    // jsdom: scrollHeight/clientHeight 0 -> tidak ada overflow.
    expect(
      container.querySelector('[data-testid="sidebar-scroll-hint"]'),
    ).toBeNull();
    // Simulasikan nav meluber (konten 1000px di viewport nav 300px).
    Object.defineProperty(nav, "scrollHeight", {
      value: 1000,
      configurable: true,
    });
    Object.defineProperty(nav, "clientHeight", {
      value: 300,
      configurable: true,
    });
    Object.defineProperty(nav, "scrollTop", {
      value: 0,
      configurable: true,
    });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    const hint = container.querySelector(
      '[data-testid="sidebar-scroll-hint"]',
    );
    expect(hint).not.toBeNull();
    expect(hint?.textContent).toContain("Gulir untuk lebih");
    // Gulir sampai bawah -> strip hilang.
    Object.defineProperty(nav, "scrollTop", {
      value: 700,
      configurable: true,
    });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(
      container.querySelector('[data-testid="sidebar-scroll-hint"]'),
    ).toBeNull();
  });
});
