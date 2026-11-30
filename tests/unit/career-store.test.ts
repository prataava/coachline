// Unit test career-store (Impl-2): save/load/delete round-trip.
// localStorage disediakan jsdom; dibersihkan tiap test.
import { afterEach, describe, expect, it } from "vitest";
import {
  clearCareer,
  deleteSlot,
  getGraphicsQuality,
  loadCareer,
  loadFromSlot,
  loadSaves,
  saveCareer,
  saveToSlot,
  setGraphicsQuality,
} from "../../src/lib/store/career-store";
import { generateContract, initialCareer } from "../../src/lib/engine/career-engine";
import type { Club, Manager } from "../../src/lib/data/types";

afterEach(() => {
  window.localStorage.clear();
});

function makeCareer() {
  const manager: Manager = {
    name: "Pelatih Uji",
    age: 40,
    nationality: "Indonesia",
    gender: "Pria",
    leadership: "Taktisi",
    philosophy: "possession",
    experience: "Pelatih Liga Utama",
    license: "Lisensi B",
    reputation: 65,
    outfit: "formal",
    languages: ["Indonesia"],
    skinTone: "#c98f5f",
    hairStyle: "Pendek",
    hairColor: "#171412",
    heightCm: 178,
    build: "Rata-rata",
  };
  const club: Club = {
    id: "club-1",
    name: "Klub Uji",
    leagueId: "liga-1",
    country: "Indonesia",
    stadium: "Stadion Uji",
    reputation: 60,
    finances: 70,
    facilities: 60,
    boardTarget: "Papan tengah",
    rival: "Rival Uji",
    provenance: { source: "SIMULASI", isSimulated: true },
  };
  return initialCareer(manager, generateContract(club, manager, 2));
}

describe("career save/load", () => {
  it("loadCareer null bila belum ada; round-trip save/load utuh", () => {
    expect(loadCareer()).toBeNull();
    const career = makeCareer();
    saveCareer(career);
    const loaded = loadCareer();
    expect(loaded).not.toBeNull();
    expect(loaded?.manager.name).toBe("Pelatih Uji");
    expect(loaded?.contract.durationYears).toBe(2);
    expect(loaded?.week).toBe(1);
    expect(Object.keys(loaded?.lineup ?? {})).toHaveLength(11);
  });

  it("clearCareer menghapus karier", () => {
    saveCareer(makeCareer());
    expect(loadCareer()).not.toBeNull();
    clearCareer();
    expect(loadCareer()).toBeNull();
  });
});

describe("save slots", () => {
  it("save/load/delete round-trip per slot", () => {
    expect(loadSaves()).toEqual([]);
    const career = makeCareer();
    saveToSlot(1, "Musim 1", career);
    saveToSlot(2, "Cadangan", career);
    expect(loadSaves()).toHaveLength(2);

    const slot1 = loadFromSlot(1);
    expect(slot1?.label).toBe("Musim 1");
    expect(slot1?.career.manager.name).toBe("Pelatih Uji");
    expect(slot1?.savedAt).toBeTruthy();

    expect(loadFromSlot(99)).toBeNull();

    // Menimpa slot yang sama tidak menambah jumlah slot.
    saveToSlot(1, "Musim 1 (baru)", career);
    expect(loadSaves()).toHaveLength(2);
    expect(loadFromSlot(1)?.label).toBe("Musim 1 (baru)");

    deleteSlot(1);
    expect(loadSaves()).toHaveLength(1);
    expect(loadFromSlot(1)).toBeNull();
    expect(loadFromSlot(2)).not.toBeNull();
  });
});

describe("graphics quality", () => {
  it("default high; set/get round-trip; nilai tak valid diabaikan", () => {
    expect(getGraphicsQuality()).toBe("high");
    setGraphicsQuality("ultra");
    expect(getGraphicsQuality()).toBe("ultra");
    setGraphicsQuality("low");
    expect(getGraphicsQuality()).toBe("low");
    // @ts-expect-error sengaja nilai tak valid
    setGraphicsQuality("extreme");
    expect(getGraphicsQuality()).toBe("low");
    window.localStorage.setItem("coachline:graphics-quality", "rusak");
    expect(getGraphicsQuality()).toBe("high");
  });
});
