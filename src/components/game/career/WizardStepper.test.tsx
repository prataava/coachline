// Unit test: WizardStepper rombak total (Agen C).
// Pita 3 seksi kaca (Kreator Manajer / Pilih Klub / Mulai Karir) + stepper
// 13 langkah dari GameStepper. Render tanpa @testing-library (tidak ada di
// repo): react-dom/client + act dari React 19 di jsdom.
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WizardStepper, {
  WIZARD_SECTIONS,
  WIZARD_STEPS,
  sectionForStep,
} from "./WizardStepper";
import type { ReactElement } from "react";

// @ts-expect-error jsdom act env flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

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
}

describe("WizardStepper (rombak total)", () => {
  it("punya 13 langkah", () => {
    expect(WIZARD_STEPS).toHaveLength(13);
    expect(WIZARD_STEPS[0]).toBe("Tipe Karier");
    expect(WIZARD_STEPS[12]).toBe("Mulai Karier");
  });

  it("memetakan tiap langkah ke 1 dari 3 seksi konsep", () => {
    expect(WIZARD_SECTIONS).toHaveLength(3);
    expect(WIZARD_SECTIONS.map((s) => s.label)).toEqual([
      "Kreator Manajer",
      "Pilih Klub",
      "Mulai Karir",
    ]);
    const all = WIZARD_SECTIONS.flatMap((s) => [...s.steps]).sort((a, b) => a - b);
    expect(all).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(sectionForStep(6).label).toBe("Kreator Manajer");
    expect(sectionForStep(4).label).toBe("Pilih Klub");
    expect(sectionForStep(12).label).toBe("Mulai Karir");
  });

  it("merender pita 3 seksi + 13 chip langkah", () => {
    render(
      <WizardStepper step={6} onJump={() => {}} visited={[0, 1, 2, 3, 4, 5, 6]} />,
    );
    // Pita seksi: 3 chip, seksi aktif = Kreator Manajer (langkah 7 = Profil).
    const section = container.querySelector(
      '[data-testid="wizard-section-creator"]',
    );
    expect(section?.getAttribute("data-active")).toBe("true");
    expect(
      container.querySelector('[data-testid="wizard-section-club"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="wizard-section-start"]'),
    ).not.toBeNull();
    // Stepper: 13 tombol langkah.
    const stepButtons = container.querySelectorAll(
      '[data-testid="wizard-stepper"] ol button',
    );
    expect(stepButtons).toHaveLength(13);
    expect(stepButtons[6].getAttribute("aria-current")).toBe("step");
  });

  it("klik chip seksi melompat ke langkah pertama seksi yang bisa dikunjungi", () => {
    const onJump = vi.fn();
    render(
      <WizardStepper step={6} onJump={onJump} visited={[0, 1, 2, 3, 4, 5, 6]} />,
    );
    const club = container.querySelector(
      '[data-testid="wizard-section-club"]',
    ) as HTMLButtonElement;
    act(() => {
      club.click();
    });
    expect(onJump).toHaveBeenCalledWith(2);
  });

  it("chip seksi yang belum dikunjungi tidak bisa diklik", () => {
    const onJump = vi.fn();
    render(<WizardStepper step={0} onJump={onJump} visited={[0]} />);
    const creator = container.querySelector(
      '[data-testid="wizard-section-creator"]',
    ) as HTMLButtonElement;
    expect(creator.disabled).toBe(true);
    act(() => {
      creator.click();
    });
    expect(onJump).not.toHaveBeenCalled();
  });
});
