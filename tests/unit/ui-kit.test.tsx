// Unit test Wave B1-B shared UI kit + format helpers.
// Render komponen tanpa @testing-library (tidak ada di repo): react-dom/client
// + act dari React 19 di jsdom.
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatAchievement,
  formatAccuracyPair,
  formatFixture,
  formatLeaguePosition,
  formatPossession,
  formatScore,
  formatTrophyYears,
  joinWithSpaces,
} from "../../src/lib/game/format";
import { GameSelect } from "../../src/components/game/ui-kit/GameSelect";
import { GameToggle } from "../../src/components/game/ui-kit/GameToggle";
import { GameCheckbox } from "../../src/components/game/ui-kit/GameCheckbox";
import { GameStepper } from "../../src/components/game/ui-kit/GameStepper";
import { GameTabs } from "../../src/components/game/ui-kit/GameTabs";
import { GameGauge } from "../../src/components/game/ui-kit/GameGauge";
import { GameModal } from "../../src/components/game/ui-kit/GameModal";
import { StatBar } from "../../src/components/game/ui-kit/StatBar";
import { ClubCrest } from "../../src/components/game/identity/ClubCrest";
import { FlagChip } from "../../src/components/game/identity/FlagChip";
import { PlayerSilhouette } from "../../src/components/game/identity/PlayerSilhouette";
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
  return container;
}

function click(el: Element | null) {
  expect(el).not.toBeNull();
  act(() => {
    el!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function keydown(el: Element, key: string) {
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

// ---------------------------------------------------------------- format.ts
describe("format helpers (spasi teks)", () => {
  it("joinWithSpaces: label + nilai tidak pernah menempel", () => {
    expect(joinWithSpaces("Mentalitas", "seimbang")).toBe("Mentalitas seimbang");
    expect(joinWithSpaces("Posisi pelatih:", "Motivator", "possession")).toBe(
      "Posisi pelatih: Motivator possession",
    );
    expect(joinWithSpaces("Arsenal", "vs", "Chelsea")).toBe("Arsenal vs Chelsea");
    expect(joinWithSpaces("20", "menit")).toBe("20 menit");
    expect(joinWithSpaces("A", "", null, undefined, false, "B")).toBe("A B");
    expect(joinWithSpaces("  Piala  ", " Dunia ")).toBe("Piala Dunia");
  });

  it("formatFixture selalu berspasi di sekitar vs", () => {
    expect(formatFixture("Arsenal", "Chelsea")).toBe("Arsenal vs Chelsea");
  });

  it("formatScore memakai en dash berspasi", () => {
    expect(formatScore(2, 1)).toBe("2 – 1");
  });

  it("formatPossession: awal laga (jam 0 / tanpa kejadian) = —, bukan 0%–100%", () => {
    expect(formatPossession([0, 100], { clockSeconds: 0 })).toBe("—");
    expect(formatPossession([100, 0], { clockSeconds: 0 })).toBe("—");
    expect(formatPossession([50, 50], { clockSeconds: 0 })).toBe("—");
    expect(formatPossession([0, 100])).toBe("—");
    expect(formatPossession([63, 37], { clockSeconds: 159 })).toBe("63% – 37%");
    expect(formatPossession([52, 48], { clockSeconds: 2700 })).toBe("52% – 48%");
    expect(formatPossession(null)).toBe("—");
  });

  it("formatAccuracyPair: awal laga = —, bukan 0% – 0%", () => {
    expect(formatAccuracyPair([0, 0], { clockSeconds: 0 })).toBe("—");
    expect(formatAccuracyPair([72, 40], { clockSeconds: 159 })).toBe("72% – 40%");
  });

  it("formatTrophyYears + formatAchievement: tahun dipisah ', '", () => {
    expect(formatTrophyYears(["1958", "1962", "1970"])).toBe("1958, 1962, 1970");
    expect(formatTrophyYears("1958,1962,1970")).toBe("1958, 1962, 1970");
    expect(formatAchievement("Piala Dunia FIFA", "1958, 1962, 1970")).toBe(
      "Piala Dunia FIFA (1958, 1962, 1970)",
    );
    expect(formatAchievement("Piala Dunia FIFA", ["1986"])).toBe("Piala Dunia FIFA (1986)");
    expect(formatAchievement("Pemain FIFA Abad ke-20", "2000")).toBe(
      "Pemain FIFA Abad ke-20 (2000)",
    );
  });

  it("formatLeaguePosition: 0 laga = kalimat jujur, bukan '#1 … 0 poin · 0 laga'", () => {
    expect(formatLeaguePosition(1, 20, 0, 0)).toContain("Belum ada laga dimainkan");
    expect(formatLeaguePosition(3, 20, 12, 5)).toBe("#3 dari 20 klub · 12 poin · 5 laga dimainkan");
  });
});

// ---------------------------------------------------------------- GameSelect
describe("GameSelect", () => {
  const options = [
    { value: "4-4-2", label: "4-4-2" },
    { value: "4-3-3", label: "4-3-3" },
    { value: "3-5-2", label: "3-5-2", disabled: true },
  ];

  it("menampilkan placeholder, membuka, memilih, lalu menutup", () => {
    const onChange = vi.fn();
    render(<GameSelect options={options} value={null} onChange={onChange} placeholder="Pilih formasi" testId="sel" />);
    expect(container.textContent).toContain("Pilih formasi");
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    click(container.querySelector('[data-testid="sel"]'));
    const list = container.querySelector('[role="listbox"]');
    expect(list).not.toBeNull();
    expect(list!.textContent).toContain("4-3-3");
    click(container.querySelector('[role="option"]:nth-child(2)'));
    expect(onChange).toHaveBeenCalledWith("4-3-3");
    expect(container.querySelector('[role="listbox"]')).toBeNull();
  });

  it("Escape menutup daftar; opsi disabled tidak bisa dipilih", () => {
    const onChange = vi.fn();
    render(<GameSelect options={options} value="4-4-2" onChange={onChange} testId="sel" />);
    click(container.querySelector('[data-testid="sel"]'));
    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
    keydown(container.querySelector('[data-testid="sel"]')!, "Escape");
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    click(container.querySelector('[data-testid="sel"]'));
    click(container.querySelectorAll('[role="option"]')[2]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("ArrowDown membuka daftar dan memilih lewat keyboard", () => {
    const onChange = vi.fn();
    render(<GameSelect options={options} value={null} onChange={onChange} testId="sel" />);
    const btn = container.querySelector('[data-testid="sel"]')!;
    keydown(btn, "ArrowDown");
    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
    keydown(btn, "Enter");
    expect(onChange).toHaveBeenCalledWith("4-4-2");
  });
});

// ------------------------------------------------------- Toggle / Checkbox
describe("GameToggle & GameCheckbox", () => {
  it("toggle membalik aria-checked dan memanggil onChange", () => {
    const onChange = vi.fn();
    render(<GameToggle checked={false} onChange={onChange} label="Suara" testId="tgl" />);
    const btn = container.querySelector('[data-testid="tgl"]')!;
    expect(btn.getAttribute("aria-checked")).toBe("false");
    click(btn);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("checkbox membalik aria-checked dan memanggil onChange", () => {
    const onChange = vi.fn();
    render(<GameCheckbox checked={true} onChange={onChange} label="Cedera aktif" testId="chk" />);
    const btn = container.querySelector('[data-testid="chk"]')!;
    expect(btn.getAttribute("aria-checked")).toBe("true");
    click(btn);
    expect(onChange).toHaveBeenCalledWith(false);
  });
});

// ------------------------------------------------------------------ Stepper
describe("GameStepper", () => {
  it("merender SEMUA 13 langkah dalam satu pandang (tidak terpotong)", () => {
    const steps = [
      "Tipe Karier", "Gender / Tim", "Negara", "Liga", "Klub", "Dunia Game",
      "Profil Manajer", "Gaya Melatih", "Kesulitan", "Keuangan", "Opsi Lain",
      "Ringkasan", "Mulai Karier",
    ];
    render(<GameStepper steps={steps} current={8} visited={[0, 1, 2]} testId="stepper" />);
    for (const label of steps) {
      expect(container.textContent).toContain(label);
    }
    expect(container.querySelector('[aria-current="step"]')).not.toBeNull();
    expect(container.textContent).toContain("Langkah 9 dari 13: Kesulitan");
  });
});

// ---------------------------------------------------------------- Tabs/Gauge
describe("GameTabs & GameGauge", () => {
  it("tabs: klik mengganti tab aktif (aria-selected)", () => {
    const onChange = vi.fn();
    render(
      <GameTabs
        tabs={[
          { id: "all", label: "Semua" },
          { id: "new", label: "Baru", badge: 2 },
          { id: "unread", label: "Belum dibaca" },
        ]}
        active="all"
        onChange={onChange}
        testId="tabs"
      />,
    );
    expect(container.textContent).toContain("2");
    click(container.querySelector('[data-testid="tabs-new"]'));
    expect(onChange).toHaveBeenCalledWith("new");
  });

  it("gauge: segmen terisi sebanding nilai; role=meter", () => {
    render(<GameGauge label="Pemahaman taktik" value={70} segments={10} showValue testId="gauge" />);
    const meter = container.querySelector('[role="meter"]')!;
    expect(meter.getAttribute("aria-valuenow")).toBe("70");
    const segs = container.querySelectorAll(".gk-gauge-seg");
    expect(segs.length).toBe(10);
    const filled = [...segs].filter((s) => s.getAttribute("data-filled") === "true");
    expect(filled.length).toBe(7);
    expect(container.textContent).toContain("Pemahaman taktik");
  });

  it("statbar: label + nilai + lebar bar", () => {
    render(<StatBar label="Tembakan" value={13} max={20} display="13" testId="sb" />);
    expect(container.textContent).toContain("Tembakan");
    expect(container.textContent).toContain("13");
    const fill = container.querySelector(".gk-statbar-fill") as HTMLElement;
    expect(fill.style.width).toBe("65%");
  });
});

// ------------------------------------------------------------------- Modal
describe("GameModal", () => {
  it("tertutup = tidak render; terbuka = dialog samping + Escape menutup", () => {
    const onClose = vi.fn();
    render(
      <GameModal open={false} onClose={onClose} title="Pengaturan">
        Isi
      </GameModal>,
    );
    // Modal dirender via portal ke document.body, bukan di dalam container.
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    render(
      <GameModal open={true} onClose={onClose} title="Pengaturan">
        Isi
      </GameModal>,
    );
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    const labelledBy = dialog!.getAttribute("aria-labelledby");
    expect(labelledBy).not.toBeNull();
    expect(document.getElementById(labelledBy!)?.textContent).toBe("Pengaturan");
    expect(dialog!.getAttribute("data-variant")).toBe("side");
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------- identity
describe("identity components", () => {
  it("ClubCrest: inisial dari nama + id clipPath unik per instance", () => {
    render(
      <div>
        <ClubCrest name="Arsenal" primary="#ef0107" secondary="#ffffff" />
        <ClubCrest name="Chelsea" primary="#034694" secondary="#ffffff" />
      </div>,
    );
    expect(container.textContent).toContain("AR");
    expect(container.textContent).toContain("CH");
    const clips = [...container.querySelectorAll("clipPath")].map((c) => c.id);
    expect(clips.length).toBe(2);
    expect(new Set(clips).size).toBe(2);
  });

  it("FlagChip: render bendera geometris + fallback kode tak dikenal", () => {
    render(
      <div>
        <FlagChip code="BR" name="Brasil" testId="flag-br" />
        <FlagChip code="XX" testId="flag-xx" />
      </div>,
    );
    const br = container.querySelector('[data-testid="flag-br"]')!;
    expect(br.getAttribute("aria-label")).toBe("Bendera Brasil");
    expect(br.tagName.toLowerCase()).toBe("svg");
    expect(container.querySelector('[data-testid="flag-xx"]')!.textContent).toBe("XX");
  });

  it("PlayerSilhouette: nomor + posisi + nama tampil", () => {
    render(
      <PlayerSilhouette name="Pelé" number={10} position="ST" primary="#ffdf00" secondary="#009b3a" variant="gold" />,
    );
    expect(container.textContent).toContain("10");
    expect(container.textContent).toContain("ST");
    expect(container.textContent).toContain("PELÉ");
  });
});
