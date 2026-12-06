// Unit test: CountUp (ROMBAK TOTAL, Agen A).
// requestAnimationFrame ~600ms; aman bila value berubah cepat;
// reduced-motion langsung tampil angka akhir.
import React, { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CountUp } from "./CountUp";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | null = null;

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? matches : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
  vi.unstubAllGlobals();
});

function render(el: ReactElement) {
  if (!root) root = createRoot(container);
  act(() => {
    root!.render(el);
  });
  return container;
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** Polling sampai predikat terpenuhi (rAF jsdom bisa tertunda bila CPU
 *  terbagi — jangan assert nilai tengah setelah sleep tetap). */
async function waitFor(
  predicate: () => boolean,
  timeoutMs = 3000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let ok = false;
    await act(async () => {
      await sleep(50);
    });
    ok = predicate();
    if (ok) return true;
  }
  return predicate();
}

describe("CountUp", () => {
  it("menampilkan nilai awal langsung", () => {
    mockReducedMotion(false);
    render(<CountUp value={42} />);
    expect(container.textContent).toBe("42");
  });

  it("reduced-motion: langsung tampil angka akhir tanpa animasi", () => {
    mockReducedMotion(true);
    render(<CountUp value={10} />);
    render(<CountUp value={99} />);
    expect(container.textContent).toBe("99");
  });

  it("menganimasikan ke nilai baru dan berakhir tepat di angka target", async () => {
    mockReducedMotion(false);
    render(<CountUp value={0} durationMs={300} />);
    render(<CountUp value={100} durationMs={300} />);
    // Nilai tengah: tunggu sampai animasi benar-benar bergerak, lalu
    // pastikan masih di antara 0 dan 100 (bukan melompat / mundur).
    const moved = await waitFor(() => Number(container.textContent) > 0);
    expect(moved).toBe(true);
    const mid = Number(container.textContent);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThanOrEqual(100);
    const done = await waitFor(() => container.textContent === "100");
    expect(done).toBe(true);
    expect(container.textContent).toBe("100");
  });

  it("value berubah cepat: animasi lama dibatalkan, berakhir di nilai terakhir", async () => {
    mockReducedMotion(false);
    render(<CountUp value={0} durationMs={400} />);
    render(<CountUp value={50} durationMs={400} />);
    render(<CountUp value={200} durationMs={400} />);
    const done = await waitFor(() => container.textContent === "200");
    expect(done).toBe(true);
    expect(container.textContent).toBe("200");
  });

  it("format kustom dipakai untuk tampilan", () => {
    mockReducedMotion(true);
    render(<CountUp value={1.82} format={(n) => n.toFixed(2)} />);
    expect(container.textContent).toBe("1.82");
  });
});
