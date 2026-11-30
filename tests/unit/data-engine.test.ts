// Unit test Global Football Data Engine (§9 spec):
// stable ID, dedup, reconciliation, validasi status, mapping ID legacy,
// profil fakta vs estimasi, dan registry identitas 250 klub.
import { describe, expect, it } from "vitest";
import {
  LegacyIdMap,
  NoopProviderAdapter,
  SyncStore,
  applyTransfer,
  buildLegacyIdMap,
  countMissingFacts,
  createGameAttributeSet,
  deduplicatePlayers,
  emptyFactProfile,
  isGameAttributeSet,
  isStableId,
  legacyClubToGlobal,
  legacyLeagueToGlobal,
  legacyPlayerToGlobal,
  openConflict,
  reconcileField,
  resolveConflict,
  stableId,
  validateProvenance,
  validateRecord,
  GAME_ATTRIBUTE_LABEL,
  type GlobalPlayer,
} from "../../src/lib/data/engine";
import type { Club, League, Player } from "../../src/lib/data/types";
import {
  CLUB_IDENTITIES,
  CLUB_REGISTRY,
  buildClubIdentity,
  originalPlaceholder,
} from "../../src/lib/data/identity";

function makePlayer(overrides: Partial<GlobalPlayer> = {}): GlobalPlayer {
  return {
    id: "ply-1234abcd",
    kind: "player",
    fullName: "Test Striker",
    externalIds: {},
    category: "active",
    activityStatus: "active",
    currentClubId: "clb-aaaaaaaa",
    nationality: "Indonesia",
    dateOfBirth: "2000-01-01",
    primaryPosition: "ST",
    provenance: {
      source: { kind: "api-football", name: "API-Football" },
      externalProviderId: 123,
      dateRetrieved: "2026-11-30",
      lastUpdated: "2026-11-30T00:00:00.000Z",
      verificationStatus: "Provider verified",
      confidence: 80,
      licenseStatus: "not-applicable",
    },
    changeHistory: [],
    ...overrides,
  };
}

const legacyPlayer: Player = {
  id: "premier-league:arsenal:bukayo-saka",
  name: "Bukayo Saka",
  clubId: "premier-league:arsenal",
  leagueId: "premier-league",
  position: "FW",
  detail: "RW",
  number: 7,
  nationality: "England",
  dob: "2001-09-05",
  age: 25,
  overall: 88,
  potential: 90,
  attributes: {
    passing: 80, shortPassing: 80, longPassing: 70, vision: 80,
    ballControl: 85, dribbling: 86, finishing: 80, firstTouch: 84,
    crossing: 82, heading: 60, tackling: 60, marking: 55, positioning: 80,
    shooting: 78, setPieces: 70, pace: 88, acceleration: 88, sprintSpeed: 88,
    stamina: 85, strength: 70, agility: 86, balance: 84, jumping: 65,
    naturalFitness: 85, leadership: 75, decisions: 82, concentration: 80,
    composure: 82, anticipation: 80, workRate: 85, teamwork: 82,
    determination: 84, aggression: 60, professionalism: 85,
  },
  fitness: 90,
  morale: 80,
  sharpness: 75,
  marketValue: 100000000,
  salary: 5000000,
  provenance: {
    source: "Riset manual COACHLINE — premier-league-squads-2026-27.json",
    asOf: "2026-11-30",
    isSimulated: false,
  },
};

const legacyClub: Club = {
  id: "premier-league:arsenal",
  name: "Arsenal",
  leagueId: "premier-league",
  country: "Inggris",
  stadium: "Emirates Stadium",
  reputation: 90,
  finances: 85,
  facilities: 88,
  boardTarget: "Menjuarai liga",
  rival: "Tottenham Hotspur",
  provenance: {
    source: "Riset manual COACHLINE",
    asOf: "2026-11-30",
    isSimulated: false,
  },
};

const legacyLeague: League = {
  id: "premier-league",
  name: "Premier League",
  country: "Inggris",
  season: "2026/27",
  tier: 1,
  provenance: {
    source: "Riset manual COACHLINE",
    asOf: "2026-11-30",
    isSimulated: false,
  },
};

describe("stable ID", () => {
  it("format prefix + 8 hex, deterministik, dan berbeda per kind", () => {
    const a = stableId("player", "premier-league:arsenal:bukayo-saka");
    const b = stableId("player", "premier-league:arsenal:bukayo-saka");
    expect(a).toBe(b);
    expect(isStableId(a)).toBe(true);
    expect(a.startsWith("ply-")).toBe(true);
    expect(stableId("club", "premier-league:arsenal")).not.toBe(a);
    expect(stableId("club", "premier-league:arsenal").startsWith("clb-")).toBe(true);
  });

  it("menolak kunci kosong dan ID palsu", () => {
    expect(() => stableId("player", "   ")).toThrow();
    expect(isStableId("Bukayo Saka")).toBe(false);
    expect(isStableId("ply-zzzzzzzz")).toBe(false);
  });

  it("LegacyIdMap memetakan legacy ID → stable ID untuk 3 kind", () => {
    const map = new LegacyIdMap({
      playerLegacyIds: [legacyPlayer.id],
      clubLegacyIds: [legacyClub.id],
      competitionLegacyIds: [legacyLeague.id],
    });
    expect(map.player(legacyPlayer.id)).toBe(stableId("player", legacyPlayer.id));
    expect(map.club(legacyClub.id)).toBe(stableId("club", legacyClub.id));
    expect(map.competition(legacyLeague.id)).toBe(stableId("competition", legacyLeague.id));
    expect(map.player("tidak-ada")).toBeUndefined();
    expect(map.counts).toEqual({ players: 1, clubs: 1, competitions: 1 });
  });
});

describe("legacy adapter (read-only)", () => {
  it("memetakan pemain legacy ke GlobalPlayer dengan ID stabil yang sama", () => {
    const map = buildLegacyIdMap({
      players: [legacyPlayer],
      clubs: [legacyClub],
      leagues: [legacyLeague],
    });
    const global = legacyPlayerToGlobal(legacyPlayer, map);
    expect(global.id).toBe(map.player(legacyPlayer.id));
    expect(global.currentClubId).toBe(map.club(legacyClub.id));
    expect(global.fullName).toBe("Bukayo Saka");
    expect(global.provenance.verificationStatus).toBe("Provider verified");
    expect(global.provenance.source.name).toContain("Riset manual");
  });

  it("pemain legacy simulated → status Estimated, bukan fakta", () => {
    const simulated = { ...legacyPlayer, provenance: { ...legacyPlayer.provenance, isSimulated: true } };
    const global = legacyPlayerToGlobal(simulated);
    expect(global.provenance.verificationStatus).toBe("Estimated");
  });

  it("klub + liga legacy terpetakan dengan stable ID konsisten", () => {
    const club = legacyClubToGlobal(legacyClub);
    const league = legacyLeagueToGlobal(legacyLeague);
    expect(club.id).toBe(stableId("club", legacyClub.id));
    expect(club.leagueId).toBe(league.id);
    expect(league.type).toBe("league");
    expect(league.currentSeason).toBe("2026/27");
  });
});

describe("dedup", () => {
  it("dua record stable ID sama digabung jadi satu profil kanonis", () => {
    const dup = makePlayer({
      provenance: {
        source: { kind: "sportmonks", name: "Sportmonks" },
        dateRetrieved: "2026-11-29",
        lastUpdated: "2026-11-29T00:00:00.000Z",
        verificationStatus: "Verified",
        confidence: 90,
        licenseStatus: "not-applicable",
      },
    });
    const result = deduplicatePlayers([makePlayer(), dup]);
    expect(result.canonical).toHaveLength(1);
    expect(result.mergedCount).toBe(1);
    expect(result.mergeLog).toHaveLength(1);
    expect(result.canonical[0].id).toBe("ply-1234abcd");
  });

  it("external provider ID yang sama menggabungkan record beda stable ID", () => {
    const a = makePlayer({ id: "ply-aaaaaaaa", externalIds: { "api-football": 123 } });
    const b = makePlayer({ id: "ply-bbbbbbbb", externalIds: { "api-football": 123 } });
    const result = deduplicatePlayers([a, b]);
    expect(result.canonical).toHaveLength(1);
    expect(result.canonical[0].externalIds["api-football"]).toBe(123);
  });

  it("status kanonis = status terlemah grup (gabungan tak menaikkan klaim)", () => {
    const a = makePlayer({ provenance: { ...makePlayer().provenance, verificationStatus: "Verified" } });
    const b = makePlayer({ provenance: { ...makePlayer().provenance, verificationStatus: "Estimated" } });
    const result = deduplicatePlayers([a, b]);
    expect(result.canonical[0].provenance.verificationStatus).toBe("Estimated");
  });

  it("record berbeda identitas tidak digabung", () => {
    const a = makePlayer({ id: "ply-aaaaaaaa" });
    const b = makePlayer({ id: "ply-bbbbbbbb", fullName: "Other Player" });
    const result = deduplicatePlayers([a, b]);
    expect(result.canonical).toHaveLength(2);
    expect(result.mergedCount).toBe(0);
  });

  it("transfer tidak menduplikasi profil: stable ID sama, klub berubah", () => {
    const moved = applyTransfer(makePlayer(), "clb-bbbbbbbb", {
      source: "API-Football transfer feed",
      at: "2026-12-01T00:00:00.000Z",
    });
    expect(moved.id).toBe("ply-1234abcd");
    expect(moved.currentClubId).toBe("clb-bbbbbbbb");
    expect(moved.changeHistory).toHaveLength(1);
    expect(moved.changeHistory[0].field).toBe("currentClubId");
    // Transfer ke klub yang sama = no-op (referensi sama dikembalikan).
    const same = makePlayer();
    expect(applyTransfer(same, "clb-aaaaaaaa", { source: "x" })).toBe(same);
  });
});

describe("reconciliation", () => {
  it("klaim sepakat → nilai resolved, agreed true", () => {
    const r = reconcileField([
      { field: "heightCm", value: "178", source: "API-Football", retrievedAt: "2026-11-30" },
      { field: "heightCm", value: "178", source: "Sportmonks", retrievedAt: "2026-11-30" },
    ]);
    expect(r.agreed).toBe(true);
    expect(r.resolvedValue).toBe("178");
  });

  it("klaim bertentangan → resolved null, kedua klaim disimpan, konflik terbuka", () => {
    const claims = [
      { field: "heightCm", value: "178", source: "API-Football", retrievedAt: "2026-11-30" },
      { field: "heightCm", value: "180", source: "Sportmonks", retrievedAt: "2026-11-30" },
    ];
    const r = reconcileField(claims);
    expect(r.agreed).toBe(false);
    expect(r.resolvedValue).toBeNull();
    expect(r.conflictingClaims).toHaveLength(2);
    const conflict = openConflict("ply-1234abcd", "player", "heightCm", claims);
    expect(conflict).not.toBeNull();
    expect(conflict?.statusWhileUnresolved).toBe("Provider verified");
    const resolved = resolveConflict(conflict!, "178", {
      chosenSource: "Situs resmi klub",
      reason: "Sumber resmi lebih kuat dari kedua provider",
      resolvedBy: "admin",
    });
    expect(resolved.chosenValue).toBe("178");
    expect(resolved.conflict.claims).toHaveLength(2);
  });

  it("tanpa klaim → Missing data", () => {
    const r = reconcileField([]);
    expect(r.resolvedValue).toBeNull();
    expect(r.statusWhileUnresolved).toBe("Missing data");
  });
});

describe("validasi status", () => {
  it("record tanpa sumber → error + status Missing data, bukan fakta", () => {
    const p = makePlayer({
      provenance: { ...makePlayer().provenance, source: { kind: "other", name: "" } },
    });
    const result = validateRecord(p);
    expect(result.valid).toBe(false);
    expect(result.presentableAsFact).toBe(false);
    expect(result.effectiveStatus).toBe("Missing data");
  });

  it("record bersumber + Provider verified → valid dan boleh tampil sebagai fakta bersumber", () => {
    const result = validateRecord(makePlayer());
    expect(result.valid).toBe(true);
    expect(result.presentableAsFact).toBe(true);
    expect(result.effectiveStatus).toBe("Provider verified");
  });

  it("confidence di luar 0–100 → error", () => {
    const result = validateProvenance({
      ...makePlayer().provenance,
      confidence: 150,
    });
    expect(result.valid).toBe(false);
  });

  it("SyncStore: snapshot menghitung per status + Missing data, dan Noop adapter jujur spec-only", async () => {
    const store = new SyncStore();
    store.upsert(makePlayer());
    store.upsert(
      makePlayer({
        id: "ply-ffffffff",
        fullName: "Tanpa Sumber",
        provenance: { ...makePlayer().provenance, source: { kind: "other", name: "" } },
      }),
    );
    const snap = store.snapshot();
    expect(snap.totalRecords).toBe(2);
    expect(snap.byStatus["Provider verified"]).toBe(1);
    expect(snap.byStatus["Missing data"]).toBe(1);
    expect(snap.missingData).toHaveLength(1);
    const adapter = new NoopProviderAdapter("API-Football");
    const res = await adapter.sync(store);
    expect(res.status).toBe("not-configured");
    expect(res.fetched).toBe(0);
  });
});

describe("profil pemain: fakta vs estimasi", () => {
  it("GameAttributeSet selalu berlabel ESTIMATED dan lolos guard", () => {
    const game = createGameAttributeSet({
      technical: { finishing: 85 },
      physical: { pace: 88 },
      mental: { composure: 82 },
      goalkeeping: {},
      positionFamiliarity: { ST: 90 },
      roleSuitability: { ST: "90" },
      currentAbility: 88,
      potentialAbility: 90,
      marketValueEur: 100000000,
      salaryEurPerYear: 5000000,
    });
    expect(game.estimated).toBe(true);
    expect(game.label).toBe(GAME_ATTRIBUTE_LABEL);
    expect(isGameAttributeSet(game)).toBe(true);
    expect(isGameAttributeSet({ finishing: 85 })).toBe(false);
  });

  it("profil fakta kosong menghitung semua field sebagai Missing data", () => {
    const profile = {
      stableId: "ply-1234abcd",
      facts: emptyFactProfile(),
      game: createGameAttributeSet({
        technical: {}, physical: {}, mental: {}, goalkeeping: {},
        positionFamiliarity: {}, roleSuitability: {},
        currentAbility: 70, potentialAbility: 75,
        marketValueEur: 0, salaryEurPerYear: 0,
      }),
    };
    expect(countMissingFacts(profile)).toBeGreaterThan(0);
    expect(profile.facts.photoUrl).toBeNull();
    expect(profile.facts.photoLicense).toBe("unknown");
  });
});

describe("identitas: registry 250 klub", () => {
  it("registry berisi 250 klub dengan stable ID unik", () => {
    expect(CLUB_REGISTRY).toHaveLength(250);
    expect(CLUB_IDENTITIES).toHaveLength(250);
    const ids = new Set(CLUB_REGISTRY.map((c) => c.stableId));
    expect(ids.size).toBe(250);
    for (const id of ids) expect(isStableId(id)).toBe(true);
  });

  it("semua crest berstatus unknown + placeholder original (jujur, bukan klaim resmi)", () => {
    for (const club of CLUB_IDENTITIES) {
      expect(club.currentCrest?.licenseStatus).toBe("unknown");
      expect(club.currentCrest?.sourceUrl).toBeNull();
      expect(club.foundedYear).toBeNull();
      expect(club.officialWebsite).toBeNull();
    }
  });

  it("buildClubIdentity konsisten dengan entri registry", () => {
    const entry = CLUB_REGISTRY[0];
    const identity = buildClubIdentity(entry);
    expect(identity.stableId).toBe(entry.stableId);
    expect(identity.legacyId).toBe(entry.legacyId);
    expect(identity.verificationStatus).toBe(entry.verificationStatus);
  });

  it("placeholder original berupa monogram, bukan tiruan crest", () => {
    const ph = originalPlaceholder("Arsenal");
    expect(ph.kind).toBe("placeholder-original");
    expect(ph.initials).toBe("A");
    expect(ph.note).toContain("Placeholder original");
  });
});
