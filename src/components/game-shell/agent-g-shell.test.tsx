// COACHLINE — smoke test Agen G (ROMBAK TOTAL, sistem kaca + shell).
// Verifikasi ringan tanpa Playwright: GameShell me-render latar
// stadion StadiumBackdrop + scrim; StadiumBackdrop mode fill;
// modul GameScreen (termasuk wiring TitleScreen Agen T) bisa diimpor.
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GameShell from "./GameShell";
import StadiumBackdrop from "../game/StadiumBackdrop";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as unknown as { React: typeof React }).React = React;

let container: HTMLDivElement;
let root: Root | null = null;

function render(ui: React.ReactElement) {
  act(() => {
    root?.render(ui);
  });
}

beforeEach(() => {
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

describe("GameShell latar stadion (ROMBAK TOTAL)", () => {
  it("me-render StadiumBackdrop fill + scrim di balik children", () => {
    render(
      <GameShell>
        <div data-testid="child">isi</div>
      </GameShell>,
    );
    const shell = container.querySelector('[data-testid="game-shell"]');
    expect(shell).not.toBeNull();
    expect(shell?.querySelector('[data-testid="child"]')).not.toBeNull();
    const backdrop = shell?.querySelector(".cl-shell-backdrop");
    expect(backdrop).not.toBeNull();
    expect(backdrop?.querySelector("img")?.getAttribute("src")).toBe(
      "/stadium/signal-iduna-park.jpg",
    );
    expect(shell?.querySelector(".cl-shell-scrim")).not.toBeNull();
  });

  it("StadiumBackdrop fill: img eager, tanpa pil kredit", () => {
    render(
      <StadiumBackdrop fill eager showCredit={false} className="x" />,
    );
    const img = container.querySelector("img");
    expect(img?.getAttribute("loading")).toBe("eager");
    expect(container.textContent).not.toContain("Arne Müseler");
  });
});

describe("GameScreen wiring TitleScreen (ROMBAK TOTAL)", () => {
  // Graf impor GameScreen besar (hub, wizard, legenda, matchday) —
  // transform di VM yang terbagi 12 agen bisa >5 detik; beri 60 detik.
  it("modul GameScreen bisa diimpor (TitleScreen Agen T ter-wiring)", async () => {
    const mod = await import("../game/GameScreen");
    expect(typeof mod.default).toBe("function");
    expect(typeof mod.GameScreenView).toBe("function");
    expect(typeof mod.useGameScreens).toBe("function");
  }, 60000);
});
