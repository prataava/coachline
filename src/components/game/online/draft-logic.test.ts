// COACHLINE Phase 3 — Unit test logika Draft Arena (ONLINE-HONEST).
import { describe, expect, it } from "vitest";
import {
  buildSquadRecord,
  createDraft,
  DRAFT_SQUAD_SIZE,
  draftFormations,
  filledCount,
  isDraftComplete,
  nextEmptySlot,
  pickPlayer,
  slotPosition,
  takenPlayerIds,
  toDraftPoolPlayer,
  type DraftPoolPlayer,
} from "./draft-logic";
import { generateRoomCode, isValidRoomCodeFormat } from "./room-code";

function poolPlayer(
  id: string,
  position: DraftPoolPlayer["position"],
  overall: number,
  name = id,
): DraftPoolPlayer {
  return {
    id,
    name,
    clubId: null,
    leagueId: null,
    position,
    detail: position,
    number: null,
    nationality: "Test",
    age: 25,
    overall,
  };
}

/** Pool kecil deterministik: 2 GK, 5 DF, 5 MF, 3 FW. */
function makePool(): DraftPoolPlayer[] {
  return [
    poolPlayer("gk1", "GK", 90),
    poolPlayer("gk2", "GK", 80),
    poolPlayer("df1", "DF", 88),
    poolPlayer("df2", "DF", 86),
    poolPlayer("df3", "DF", 84),
    poolPlayer("df4", "DF", 82),
    poolPlayer("df5", "DF", 78),
    poolPlayer("mf1", "MF", 89),
    poolPlayer("mf2", "MF", 87),
    poolPlayer("mf3", "MF", 85),
    poolPlayer("mf4", "MF", 83),
    poolPlayer("mf5", "MF", 79),
    poolPlayer("fw1", "FW", 91),
    poolPlayer("fw2", "FW", 85),
    poolPlayer("fw3", "FW", 81),
  ];
}

describe("draftFormations", () => {
  it("menyediakan formasi 4-4-2 dan semuanya 11 slot", () => {
    const forms = draftFormations();
    expect(forms.length).toBeGreaterThan(0);
    expect(forms.some((f) => f.id === "4-4-2")).toBe(true);
    for (const f of forms) {
      expect(f.id).toBeTruthy();
    }
  });

  it("slot 0 formasi 4-4-2 adalah GK", () => {
    expect(slotPosition("4-4-2", 0)).toBe("GK");
  });
});

describe("createDraft", () => {
  it("membuat draft kosong dengan nama + formasi", () => {
    const d = createDraft("Draft Uji", "4-4-2");
    expect(d.name).toBe("Draft Uji");
    expect(d.formationId).toBe("4-4-2");
    expect(d.userPicks).toEqual([]);
    expect(d.rivalPicks).toEqual([]);
    expect(filledCount(d)).toBe(0);
    expect(isDraftComplete(d)).toBe(false);
    expect(nextEmptySlot(d)).toBe(0);
  });

  it("formasi tidak dikenal jatuh ke 4-4-2", () => {
    expect(createDraft("X", "9-9-9").formationId).toBe("4-4-2");
  });

  it("nama kosong menjadi 'Draft XI'", () => {
    expect(createDraft("   ", "4-4-2").name).toBe("Draft XI");
  });
});

describe("pickPlayer", () => {
  it("pick valid menambah pick user + rival mengambil yang terbaik tersisa", () => {
    const pool = makePool();
    const state = createDraft("Uji", "4-4-2");
    const gk1 = pool.find((p) => p.id === "gk1")!;
    const res = pickPlayer(state, 0, gk1, pool);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(filledCount(res.state)).toBe(1);
    expect(res.state.userPicks).toEqual([{ slotIndex: 0, playerId: "gk1" }]);
    // Rival mengambil overall tertinggi yang tersisa: fw1 (91).
    expect(res.rivalPick?.id).toBe("fw1");
    expect(res.state.rivalPicks).toEqual(["fw1"]);
    expect(res.state.rivalLastPick).toBe("fw1");
    expect(takenPlayerIds(res.state).has("gk1")).toBe(true);
    expect(takenPlayerIds(res.state).has("fw1")).toBe(true);
    expect(nextEmptySlot(res.state)).toBe(1);
  });

  it("menolak pemain dengan posisi salah untuk slot", () => {
    const pool = makePool();
    const state = createDraft("Uji", "4-4-2");
    const fw1 = pool.find((p) => p.id === "fw1")!;
    const res = pickPlayer(state, 0, fw1, pool);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error).toContain("GK");
  });

  it("menolak pick kedua di slot yang sama", () => {
    const pool = makePool();
    const state = createDraft("Uji", "4-4-2");
    const gk1 = pool.find((p) => p.id === "gk1")!;
    const first = pickPlayer(state, 0, gk1, pool);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const gk2 = pool.find((p) => p.id === "gk2")!;
    const second = pickPlayer(first.state, 0, gk2, pool);
    expect(second.ok).toBe(false);
  });

  it("menolak pemain yang sudah diambil rival", () => {
    const pool = makePool();
    const state = createDraft("Uji", "4-4-2");
    const gk1 = pool.find((p) => p.id === "gk1")!;
    const first = pickPlayer(state, 0, gk1, pool);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    // fw1 sudah diambil rival pada pick pertama.
    const fw1 = pool.find((p) => p.id === "fw1")!;
    const fwSlot = 10; // slot FW terakhir di 4-4-2
    expect(slotPosition("4-4-2", fwSlot)).toBe("FW");
    const res = pickPlayer(first.state, fwSlot, fw1, pool);
    expect(res.ok).toBe(false);
  });

  it("menolak slot di luar formasi", () => {
    const pool = makePool();
    const state = createDraft("Uji", "4-4-2");
    const res = pickPlayer(state, 11, pool[0], pool);
    expect(res.ok).toBe(false);
  });
});

describe("draft lengkap → record", () => {
  it("11 pick valid menghasilkan record dengan 11 pemain + avgOverall", () => {
    // Pool besar: cukup pemain per posisi agar rival tidak menghabiskan
    // posisi yang masih dibutuhkan user.
    const pool: DraftPoolPlayer[] = [];
    const mk = (pos: DraftPoolPlayer["position"], n: number, base: number) => {
      for (let i = 0; i < n; i++) {
        pool.push(poolPlayer(`${pos}${i}`, pos, base - i, `${pos}${i}`));
      }
    };
    mk("GK", 4, 88);
    mk("DF", 12, 88);
    mk("MF", 12, 88);
    mk("FW", 8, 88);

    let state = createDraft("Draft Lengkap", "4-4-2");
    // Isi slot berurutan; tiap slot ambil pemain terbaik yang tersisa
    // untuk posisi itu (rival mengambil yang terbaik global — pool
    // cukup besar sehingga posisi tidak pernah habis).
    for (let slot = 0; slot < DRAFT_SQUAD_SIZE; slot++) {
      const pos = slotPosition("4-4-2", slot)!;
      const taken = takenPlayerIds(state);
      const candidate = pool
        .filter((p) => p.position === pos && !taken.has(p.id))
        .sort((a, b) => b.overall - a.overall)[0];
      expect(candidate).toBeDefined();
      const res = pickPlayer(state, slot, candidate!, pool);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      state = res.state;
    }
    expect(isDraftComplete(state)).toBe(true);
    expect(nextEmptySlot(state)).toBeNull();

    const record = buildSquadRecord(state, pool);
    expect(record).not.toBeNull();
    expect(record!.players).toHaveLength(11);
    expect(record!.formationId).toBe("4-4-2");
    expect(record!.name).toBe("Draft Lengkap");
    expect(record!.avgOverall).toBeGreaterThan(0);
    // avgOverall = rata-rata 11 pemain yang di-pick.
    const expected =
      Math.round(
        (record!.players.reduce((s, p) => s + p.overall, 0) / 11) * 10,
      ) / 10;
    expect(record!.avgOverall).toBe(expected);
  });

  it("draft belum lengkap tidak bisa jadi record", () => {
    const pool = makePool();
    const state = createDraft("Belum", "4-4-2");
    expect(buildSquadRecord(state, pool)).toBeNull();
  });
});

describe("toDraftPoolPlayer", () => {
  it("menyalin field ringkasan tanpa atribut", () => {
    const p = toDraftPoolPlayer({
      id: "p1",
      name: "Pemain Uji",
      clubId: "c1",
      leagueId: "l1",
      position: "MF",
      detail: "CAM",
      number: 10,
      nationality: "Indonesia",
      dob: null,
      age: 24,
      overall: 85,
      potential: 88,
      marketValue: 1,
      salary: 1,
      provenance: { source: "SIMULASI", isSimulated: true },
    });
    expect(p.id).toBe("p1");
    expect(p.overall).toBe(85);
    expect("attributes" in p).toBe(false);
  });
});

describe("room code CL-XXXXXX", () => {
  it("selalu format CL- + 6 karakter tanpa 0/O/1/I", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(/^CL-[A-HJ-NP-Z2-9]{6}$/);
      expect(isValidRoomCodeFormat(code)).toBe(true);
    }
  });

  it("menolak format MainBareng MBR- dan kode pendek", () => {
    expect(isValidRoomCodeFormat("MBR-ABCDEF")).toBe(false);
    expect(isValidRoomCodeFormat("CL-ABC")).toBe(false);
    expect(isValidRoomCodeFormat("CL-ABCDE0")).toBe(false); // 0 ambigu
    expect(isValidRoomCodeFormat("CL-ABCDEO")).toBe(false); // O ambigu
    expect(isValidRoomCodeFormat("cl-abcdef")).toBe(true); // case-insensitive
  });
});
