// COACHLINE — Draft Arena → Match shell (INTEGRATE-B). Unit test murni.
import { describe, expect, it } from "vitest";
import type { Club, Player } from "@/lib/data/types";
import type { DraftSquadRecord } from "@/components/game/online/draft-logic";
import {
  buildDraftMatchConfig,
  DRAFT_OPPONENT_CLUB_IDS,
  hashString,
  pickDraftOpponentClubId,
} from "./draft-match";

function fakePlayer(id: string, name: string, position: "GK" | "DF" | "MF" | "FW"): Player {
  return {
    id,
    name,
    clubId: "club-x",
    leagueId: "premier-league",
    position,
    detail: position === "GK" ? "GK" : position === "DF" ? "CB" : position === "MF" ? "CM" : "ST",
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

function fakeRecord(): DraftSquadRecord {
  const positions: Array<"GK" | "DF" | "MF" | "FW"> = [
    "GK", "DF", "DF", "DF", "DF", "MF", "MF", "MF", "MF", "FW", "FW",
  ];
  return {
    id: "draft-test-1",
    name: "Draft XI Uji",
    formationId: "4-4-2",
    picks: positions.map((_, i) => ({ slotIndex: i, playerId: `d${i}` })),
    players: positions.map((pos, i) => ({
      id: `d${i}`,
      name: `Pemain ${i}`,
      clubId: "club-x",
      leagueId: "premier-league",
      position: pos,
      detail: "CM",
      number: null,
      nationality: "Inggris",
      age: 25,
      overall: 80,
    })),
    avgOverall: 80,
    createdAt: "2026-11-30T00:00:00.000Z",
  };
}

function fakeHomePlayers(): Player[] {
  const positions: Array<"GK" | "DF" | "MF" | "FW"> = [
    "GK", "DF", "DF", "DF", "DF", "MF", "MF", "MF", "MF", "FW", "FW",
  ];
  return positions.map((pos, i) => fakePlayer(`d${i}`, `Pemain Draft ${i}`, pos));
}

function fakeAwaySquad(): Player[] {
  const players: Player[] = [];
  players.push(fakePlayer("a-gk1", "Kiper A", "GK"));
  players.push(fakePlayer("a-gk2", "Kiper B", "GK"));
  for (let i = 0; i < 8; i++) players.push(fakePlayer(`a-df${i}`, `Bek ${i}`, "DF"));
  for (let i = 0; i < 8; i++) players.push(fakePlayer(`a-mf${i}`, `Gelandang ${i}`, "MF"));
  for (let i = 0; i < 6; i++) players.push(fakePlayer(`a-fw${i}`, `Penyerang ${i}`, "FW"));
  return players;
}

function fakeClub(): Club {
  return {
    id: "premier-league:arsenal",
    name: "Arsenal",
    leagueId: "premier-league",
    country: "Inggris",
    stadium: "Emirates Stadium",
    founded: 1886,
    colors: ["#EF0107", "#FFFFFF"],
    nickname: "The Gunners",
  } as unknown as Club;
}

describe("pickDraftOpponentClubId", () => {
  it("deterministik per skuad dan selalu dari daftar lawan", () => {
    const record = fakeRecord();
    const first = pickDraftOpponentClubId(record);
    expect(DRAFT_OPPONENT_CLUB_IDS).toContain(first);
    expect(pickDraftOpponentClubId(record)).toBe(first);
    expect(DRAFT_OPPONENT_CLUB_IDS).toContain(
      pickDraftOpponentClubId({ ...record, id: "draft-lain" }),
    );
  });

  it("hashString stabil", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
  });
});

describe("buildDraftMatchConfig", () => {
  it("membawa pemain draft apa adanya + XI lawan lengkap dari skuad klub", () => {
    const config = buildDraftMatchConfig({
      record: fakeRecord(),
      homePlayers: fakeHomePlayers(),
      awayClub: fakeClub(),
      awaySquad: fakeAwaySquad(),
    });
    expect(config.home.name).toBe("Draft XI Uji");
    expect(config.home.clubId).toBe("draft:draft-test-1");
    expect(config.home.lineup).toEqual(fakeHomePlayers().map((p) => p.id));
    expect(config.home.bench).toEqual([]);
    expect(config.home.formation).toBe("4-4-2");
    expect(config.home.players?.map((p) => p.name)).toEqual(
      fakeHomePlayers().map((p) => p.name),
    );
    expect(config.away.name).toBe("Arsenal");
    expect(config.away.lineup).toHaveLength(11);
    expect(new Set(config.away.lineup).size).toBe(11);
    expect(config.away.bench.length).toBeGreaterThan(0);
    expect(config.away.players).toHaveLength(24);
    expect(config.source).toBe("draft");
    expect(config.mode).toBe("coach");
    expect(config.stadium).toBe("Emirates Stadium");
  });

  it("menolak pemain draft kurang dari 11 / duplikat / urutan salah", () => {
    const base = {
      record: fakeRecord(),
      awayClub: fakeClub(),
      awaySquad: fakeAwaySquad(),
    };
    expect(() =>
      buildDraftMatchConfig({ ...base, homePlayers: fakeHomePlayers().slice(0, 10) }),
    ).toThrow(/tepat 11/);
    const dup = fakeHomePlayers();
    dup[1] = dup[0];
    expect(() => buildDraftMatchConfig({ ...base, homePlayers: dup })).toThrow(/duplikat/);
    const shuffled = fakeHomePlayers();
    [shuffled[0], shuffled[10]] = [shuffled[10], shuffled[0]];
    expect(() => buildDraftMatchConfig({ ...base, homePlayers: shuffled })).toThrow(
      /slot formasi/,
    );
  });

  it("menolak lawan yang tidak bisa mengisi XI", () => {
    expect(() =>
      buildDraftMatchConfig({
        record: fakeRecord(),
        homePlayers: fakeHomePlayers(),
        awayClub: fakeClub(),
        awaySquad: [fakePlayer("only", "Sendirian", "GK")],
      }),
    ).toThrow(/tidak bisa mengisi Starting XI/);
  });
});
