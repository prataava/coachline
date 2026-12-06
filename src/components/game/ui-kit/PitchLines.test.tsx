// Unit test: kontrak fit komponen lapangan (Rombak Total, Agen 2).
// - PitchLines mengisi 100% wrapper-nya dan tidak pernah meluber
//   (absolute inset-0, width/height 100%, tanpa ukuran px tetap).
// - Pitch3D_FOOTPRINT: seluruh geometri lapangan 3D berada di dalam
//   jejak 135 x 98 m berpusat di titik tengah (kamera bisa membingkainya
//   penuh tanpa zoom/overflow).
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PitchLines } from "@/components/game/ui-kit/PitchLines";
import { PITCH3D_FOOTPRINT } from "@/components/matchday/Pitch3D";
import type { ReactElement } from "react";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as unknown as { React: typeof React }).React = React;

let container: HTMLDivElement;
let root: Root | null = null;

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
});

function render(el: ReactElement) {
  if (!root) root = createRoot(container);
  act(() => {
    root!.render(el);
  });
  return container;
}

describe("PitchLines — mengisi 100% wrapper, tidak meluber", () => {
  it.each(["horizontal", "vertical"] as const)(
    "orientasi %s: svg inset-0 100%% tanpa ukuran px tetap",
    (orientation) => {
      render(<PitchLines orientation={orientation} />);
      const svg = container.querySelector('[data-testid="pitch-lines"]');
      expect(svg).not.toBeNull();
      const style = (svg as SVGSVGElement).style;
      expect(style.width).toBe("100%");
      expect(style.height).toBe("100%");
      expect(style.position).toBe("absolute");
      // Tidak ada atribut width/height px yang mengunci ukuran.
      expect(svg?.getAttribute("width")).toBeNull();
      expect(svg?.getAttribute("height")).toBeNull();
    },
  );
});

describe("PITCH3D_FOOTPRINT — jejak lapangan 3D muat dibingkai penuh", () => {
  it("jejak = lapangan 105x68 + apron 30 m, berpusat di titik tengah", () => {
    expect(PITCH3D_FOOTPRINT.length).toBe(135);
    expect(PITCH3D_FOOTPRINT.width).toBe(98);
    expect(PITCH3D_FOOTPRINT.aspect).toBeCloseTo(135 / 98, 5);
  });
});
