// COACHLINE — Match shell: resolver skuad (INTEGRATE-B).
// Unit test untuk explicitPlayersFor / neededPlayerIds / playersForIds
// (murni) dan loadTeamSquad / loadMatchSquads (loader di-mock).
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/data/loader", () => ({
  getPlayerById: vi.fn(),
  getPlayersByClub: vi.fn(),
}));

import { getPlayerById, getPlayersByClub } from "@/lib/data/loader";
import type { TeamSetup } from "@/app/play/types";
import type { Player } from "@/lib/data/types";
import {
  explicitPlayersFor,
  loadMatchSquads,
  loadTeamSquad,
  neededPlayerIds,
  playersForIds,
} from "./match-squads";

const mockedGetPlayersByClub = vi.mocked(getPlayersByClub);
const mockedGetPlayerById = vi.mocked(getPlayerById);

function fakePlayer(id: string, name: string): Player {
  return {
    id,
    name,
    clubId: "club-a",
    leagueId: "premier-league",
    position: "MF",
    detail: "CM",
    number: null,
    nationality: "Inggris",
    dob: null,
    age: 25,
    overall: 80,
    potential: 82,
    attributes: {},
    fitness: 90,
    morale: 85,
    sharpness: 85,
    marketValue: 0,
    salary: 0,
  } as unknown as Player;
}

function fakeSetup(over: Partial<TeamSetup> = {}): TeamSetup {
  return {
    clubId: "club-a",
    name: "Tim A",
    lineup: ["p1", "p2"],
    bench: ["p3"],
    formation: "4-4-2",
    ...over,
  };
}

describe("neededPlayerIds", () => {
  it("lineup lalu bench", () => {
    expect(neededPlayerIds(fakeSetup())).toEqual(["p1", "p2", "p3"]);
  });
});

describe("explicitPlayersFor", () => {
  it("mengembalikan pemain eksplisit bila menutupi seluruh lineup+bench", () => {
    const players = [fakePlayer("p1", "Satu"), fakePlayer("p2", "Dua"), fakePlayer("p3", "Tiga")];
    expect(explicitPlayersFor(fakeSetup({ players }))).toEqual(players);
  });

  it("mengabaikan pemain eksplisit di luar lineup+bench", () => {
    const players = [
      fakePlayer("p9", "Cadangan Tak Terpakai"),
      fakePlayer("p1", "Satu"),
      fakePlayer("p2", "Dua"),
      fakePlayer("p3", "Tiga"),
    ];
    expect(explicitPlayersFor(fakeSetup({ players }))?.map((p) => p.id)).toEqual([
      "p1",
      "p2",
      "p3",
    ]);
  });

  it("null bila satu ID tidak tertutup (sebagian)", () => {
    const players = [fakePlayer("p1", "Satu"), fakePlayer("p2", "Dua")];
    expect(explicitPlayersFor(fakeSetup({ players }))).toBeNull();
  });

  it("null bila tidak ada pemain eksplisit", () => {
    expect(explicitPlayersFor(fakeSetup())).toBeNull();
    expect(explicitPlayersFor(fakeSetup({ players: [] }))).toBeNull();
  });
});

describe("playersForIds", () => {
  it("urut sesuai ids dan lewati yang hilang", () => {
    const squad = [fakePlayer("p1", "Satu"), fakePlayer("p2", "Dua")];
    expect(playersForIds(squad, ["p2", "pX", "p1"]).map((p) => p.id)).toEqual([
      "p2",
      "p1",
    ]);
  });
});

describe("loadTeamSquad", () => {
  it("pemain eksplisit lengkap: TIDAK memanggil loader sama sekali", async () => {
    mockedGetPlayersByClub.mockReset();
    mockedGetPlayerById.mockReset();
    const players = [fakePlayer("p1", "Satu"), fakePlayer("p2", "Dua"), fakePlayer("p3", "Tiga")];
    const out = await loadTeamSquad(fakeSetup({ clubId: "hist-tidak-ada", players }));
    expect(out.map((p) => p.name)).toEqual(["Satu", "Dua", "Tiga"]);
    expect(mockedGetPlayersByClub).not.toHaveBeenCalled();
    expect(mockedGetPlayerById).not.toHaveBeenCalled();
  });

  it("tanpa pemain eksplisit: perilaku lama — skuad per klub", async () => {
    mockedGetPlayersByClub.mockReset();
    mockedGetPlayerById.mockReset();
    mockedGetPlayersByClub.mockResolvedValue([
      fakePlayer("p1", "Satu"),
      fakePlayer("p2", "Dua"),
      fakePlayer("p3", "Tiga"),
    ]);
    const out = await loadTeamSquad(fakeSetup());
    expect(out.map((p) => p.name)).toEqual(["Satu", "Dua", "Tiga"]);
    expect(mockedGetPlayersByClub).toHaveBeenCalledWith("club-a");
    expect(mockedGetPlayerById).not.toHaveBeenCalled();
  });

  it("eksplisit sebagian: gabung eksplisit + skuad klub", async () => {
    mockedGetPlayersByClub.mockReset();
    mockedGetPlayerById.mockReset();
    mockedGetPlayersByClub.mockResolvedValue([fakePlayer("p3", "Tiga-Klub")]);
    const out = await loadTeamSquad(
      fakeSetup({ players: [fakePlayer("p1", "Satu"), fakePlayer("p2", "Dua")] }),
    );
    expect(out.map((p) => p.name)).toEqual(["Satu", "Dua", "Tiga-Klub"]);
  });

  it("ID hilang di klub dicoba via getPlayerById; yang tetap hilang dilewati", async () => {
    mockedGetPlayersByClub.mockReset();
    mockedGetPlayerById.mockReset();
    mockedGetPlayersByClub.mockResolvedValue([fakePlayer("p1", "Satu")]);
    mockedGetPlayerById.mockImplementation(async (id: string) =>
      id === "p2" ? fakePlayer("p2", "Dua-Global") : undefined,
    );
    const out = await loadTeamSquad(fakeSetup());
    expect(out.map((p) => p.name)).toEqual(["Satu", "Dua-Global"]);
    expect(mockedGetPlayerById).toHaveBeenCalledWith("p2");
    expect(mockedGetPlayerById).toHaveBeenCalledWith("p3");
  });
});

describe("loadMatchSquads", () => {
  it("kedua tim eksplisit lengkap: tanpa fetch database", async () => {
    mockedGetPlayersByClub.mockReset();
    mockedGetPlayerById.mockReset();
    const home = fakeSetup({
      clubId: "hist-man-utd-1998-99",
      name: "Manchester United 1998/99",
      players: [fakePlayer("leg-beckham", "David Beckham")],
      lineup: ["leg-beckham"],
      bench: [],
    });
    const away = fakeSetup({
      clubId: "hist-arsenal-2003-04",
      name: "Arsenal 2003/04",
      players: [fakePlayer("leg-henry", "Thierry Henry")],
      lineup: ["leg-henry"],
      bench: [],
    });
    const out = await loadMatchSquads({
      home,
      away,
      tactics: {},
      difficulty: "semipro",
      durationMinutes: 20,
      stadium: "Stadion Klasik",
      weather: "clear",
      seed: 1,
      source: "quick",
    } as never);
    expect(out.home.map((p) => p.name)).toEqual(["David Beckham"]);
    expect(out.away.map((p) => p.name)).toEqual(["Thierry Henry"]);
    expect(mockedGetPlayersByClub).not.toHaveBeenCalled();
  });
});
