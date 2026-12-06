// COACHLINE — unit test Intro sinematik (ROMBAK TOTAL, Agen T — D12).
// Scene stadion (foto via StadiumBackdrop) terlihat SEJAK FASE
// "black" — hanya digelapkan veil yang memudar per fase — bukan
// layar hitam 2,4 detik. Total tetap 6 detik, 4 fase, skip
// memanggil onDone sekali.
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import Intro, { INTRO_PHASE_MS, INTRO_TOTAL_MS } from "./Intro";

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

beforeEach(() => {
  vi.useFakeTimers();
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Intro", () => {
  it("total 6 detik, 4 fase, durasi tiap fase tidak berubah", () => {
    expect(INTRO_TOTAL_MS).toBe(6000);
    expect(Object.keys(INTRO_PHASE_MS)).toEqual([
      "black",
      "logo",
      "stadium",
      "title",
    ]);
    expect(
      Object.values(INTRO_PHASE_MS).reduce((a, b) => a + b, 0),
    ).toBe(6000);
  });

  it("D12: scene stadion terlihat sejak fase black (bukan layar hitam)", () => {
    render(<Intro onDone={() => undefined} variant="night" />);
    const intro = container.querySelector('[data-testid="intro"]');
    expect(intro?.getAttribute("data-phase")).toBe("black");
    const scene = container.querySelector(
      '[data-testid="intro-scene"]',
    ) as HTMLElement;
    expect(scene).not.toBeNull();
    // Scene opacity 1 sejak awal — yang gelap hanya veil di atasnya.
    expect(scene.style.opacity).toBe("1");
    const veil = container.querySelector(
      '[data-testid="intro-veil"]',
    ) as HTMLElement;
    expect(veil).not.toBeNull();
    expect(Number(veil.style.opacity)).toBeGreaterThan(0.5);
    // StadiumBackdrop tetap dipakai (foto + SVG fallback).
    expect(scene.querySelector("svg")).not.toBeNull();
    expect(container.textContent).toContain("Coach");
  });

  it("veil memudar saat fase berganti (black → logo → stadium → title)", () => {
    render(<Intro onDone={() => undefined} variant="night" />);
    const veil = () =>
      container.querySelector('[data-testid="intro-veil"]') as HTMLElement;
    const first = Number(veil().style.opacity);
    act(() => {
      vi.advanceTimersByTime(INTRO_PHASE_MS.black);
    });
    expect(container.querySelector('[data-testid="intro"]')?.getAttribute("data-phase")).toBe("logo");
    const second = Number(veil().style.opacity);
    expect(second).toBeLessThan(first);
    act(() => {
      vi.advanceTimersByTime(INTRO_PHASE_MS.logo + INTRO_PHASE_MS.stadium);
    });
    expect(container.querySelector('[data-testid="intro"]')?.getAttribute("data-phase")).toBe("title");
    expect(Number(veil().style.opacity)).toBeLessThan(second);
  });

  it("tombol Lewati memanggil onDone sekali", () => {
    const onDone = vi.fn();
    render(<Intro onDone={onDone} variant="dusk" />);
    act(() => {
      (container.querySelector('[data-testid="skip-intro"]') as HTMLElement).click();
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("selesai otomatis di 6 detik (dan belum sebelum itu)", () => {
    const onDone = vi.fn();
    render(<Intro onDone={onDone} variant="rain" />);
    act(() => {
      vi.advanceTimersByTime(5999);
    });
    expect(onDone).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
