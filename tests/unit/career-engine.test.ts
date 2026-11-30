// Unit test career-engine (Impl-2): kontrak + karier awal.
import { describe, expect, it } from "vitest";
import {
  boardTargetFor,
  defaultTrainingSchedule,
  generateContract,
  initialCareer,
  reputationFromLicenseAndExperience,
} from "../../src/lib/engine/career-engine";
import type { Club, Manager } from "../../src/lib/data/types";

function makeClub(reputation: number): Club {
  return {
    id: "club-1",
    name: "Klub Uji",
    leagueId: "liga-1",
    country: "Indonesia",
    stadium: "Stadion Uji",
    reputation,
    finances: 70,
    facilities: 60,
    boardTarget: "Papan tengah",
    rival: "Rival Uji",
    provenance: { source: "SIMULASI", isSimulated: true },
  };
}

function makeManager(license: Manager["license"]): Manager {
  return {
    name: "Pelatih Uji",
    age: 40,
    nationality: "Indonesia",
    gender: "Pria",
    leadership: "Taktisi",
    philosophy: "possession",
    experience: "Pelatih Liga Utama",
    license,
    reputation: 50,
    outfit: "formal",
    languages: ["Indonesia"],
    skinTone: "#c98f5f",
    hairStyle: "Pendek",
    hairColor: "#171412",
    heightCm: 178,
    build: "Rata-rata",
  };
}

describe("generateContract", () => {
  it("gaji naik dengan reputasi klub", () => {
    const m = makeManager("Lisensi B");
    const low = generateContract(makeClub(30), m);
    const mid = generateContract(makeClub(60), m);
    const high = generateContract(makeClub(90), m);
    expect(mid.salaryPerYear).toBeGreaterThan(low.salaryPerYear);
    expect(high.salaryPerYear).toBeGreaterThan(mid.salaryPerYear);
  });

  it("gaji naik dengan jenjang lisensi", () => {
    const club = makeClub(70);
    const c = generateContract(club, makeManager("Lisensi C"));
    const b = generateContract(club, makeManager("Lisensi B"));
    const a = generateContract(club, makeManager("Lisensi A"));
    const pro = generateContract(club, makeManager("Lisensi Pro"));
    const none = generateContract(club, makeManager("Tanpa Lisensi"));
    expect(none.salaryPerYear).toBeLessThan(c.salaryPerYear);
    expect(c.salaryPerYear).toBeLessThan(b.salaryPerYear);
    expect(b.salaryPerYear).toBeLessThan(a.salaryPerYear);
    expect(a.salaryPerYear).toBeLessThan(pro.salaryPerYear);
  });

  it("durasi dijepit ke 1–3 tahun dan target terisi", () => {
    const contract = generateContract(makeClub(80), makeManager("Lisensi A"), 5);
    expect(contract.durationYears).toBe(3);
    expect(contract.leagueTarget.length).toBeGreaterThan(0);
    expect(contract.cupTarget.length).toBeGreaterThan(0);
    expect(contract.youthTarget.length).toBeGreaterThan(0);
    expect(contract.bonus.length).toBeGreaterThan(0);
    expect(contract.releaseClause.length).toBeGreaterThan(0);
    expect(contract.clubId).toBe("club-1");
  });
});

describe("boardTargetFor", () => {
  it("target makin ambisius untuk klub bereputasi tinggi", () => {
    expect(boardTargetFor(makeClub(95))).toContain("Juara");
    expect(boardTargetFor(makeClub(75))).toContain("4 besar");
    expect(boardTargetFor(makeClub(60))).toContain("Eropa");
    expect(boardTargetFor(makeClub(45))).toContain("Papan tengah");
    expect(boardTargetFor(makeClub(25))).toContain("degradasi");
  });
});

describe("reputationFromLicenseAndExperience", () => {
  it("naik dengan lisensi dan pengalaman", () => {
    expect(
      reputationFromLicenseAndExperience("Lisensi Pro", "Pelatih Tim Nasional"),
    ).toBeGreaterThan(
      reputationFromLicenseAndExperience("Lisensi C", "Tanpa Pengalaman"),
    );
    expect(
      reputationFromLicenseAndExperience("Tanpa Lisensi", "Tanpa Pengalaman"),
    ).toBe(20);
  });
});

describe("initialCareer", () => {
  it("struktur lengkap: 11 slot lineup kosong, taktik 4-3-3, jadwal 7 hari", () => {
    const manager = makeManager("Lisensi B");
    const contract = generateContract(makeClub(60), manager, 2);
    const career = initialCareer(manager, contract);

    expect(career.manager.name).toBe("Pelatih Uji");
    expect(career.contract).toEqual(contract);
    expect(career.season).toBe("2026/27");
    expect(career.week).toBe(1);
    expect(Object.keys(career.lineup)).toHaveLength(11);
    expect(Object.values(career.lineup).every((v) => v === null)).toBe(true);
    expect(career.bench).toEqual([]);
    expect(career.tactics).toHaveLength(1);
    expect(career.tactics[0].formationId).toBe("4-3-3");
    expect(career.activeTacticId).toBe(career.tactics[0].id);
    expect(career.log.length).toBeGreaterThanOrEqual(1);
    expect(career.log[0].week).toBe(1);
  });

  it("jadwal latihan default 7 hari sesuai Spek §7", () => {
    const schedule = defaultTrainingSchedule();
    const days = Object.keys(schedule);
    expect(days).toHaveLength(7);
    expect(schedule.Senin[0].focus).toBe("Recovery");
    expect(schedule.Selasa[0].focus).toBe("Pengembangan Taktik");
    expect(schedule.Rabu[0].focus).toBe("Latihan Teknik");
    expect(schedule.Kamis[0].focus).toBe("Persiapan Laga");
    expect(schedule.Jumat[0].focus).toBe("Latihan Set Piece");
    expect(schedule.Sabtu[0].focus).toBe("Matchday");
    expect(schedule.Minggu[0].focus).toBe("Recovery & Evaluasi");
    for (const day of days) {
      expect(schedule[day as keyof typeof schedule].length).toBeGreaterThan(0);
    }
  });
});
