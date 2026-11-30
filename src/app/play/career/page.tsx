// COACHLINE — Career Match (spec §9/§10): daftar fixture karier aktif.
// Fixture diturunkan deterministik dari liga karier (lihat
// src/lib/play/fixtures.ts). Tiap fixture: Simulasi (engine Phase 1 —
// deterministik, hasil tersimpan sekali per fixtureId), Coach Match
// (masuk match shell), atau Direct Play (Segera Hadir — Gelombang 2).
// Bila belum ada karier: state kosong + arahkan ke /creator.
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadCareer } from "@/lib/store/career-store";
import { getClub, getClubs, getPlayersByClub } from "@/lib/data/loader";
import { getFormation } from "@/lib/engine/tactical-engine";
import { defaultTactics } from "@/lib/engine/live/types";
import { simulateMatch } from "@/lib/engine/match-engine";
import type { MatchPlayerInput, MatchResult } from "@/lib/engine/match-engine";
import type { CareerState, Club, Player } from "@/lib/data/types";
import { deriveFixtures } from "@/lib/play/fixtures";
import type { CareerFixture } from "@/lib/play/fixtures";
import { autoPickBench, autoPickLineup } from "@/lib/play/lineup";
import {
  findResultByFixture,
  loadMatchResults,
  newMatchId,
  saveMatchConfig,
  saveMatchResult,
} from "@/lib/play/match-store";
import type { MatchConfig } from "@/app/play/types";

function toMatchInput(p: Player, role: string): MatchPlayerInput {
  return {
    id: p.id,
    name: p.name,
    overall: p.overall,
    position: p.position,
    detail: p.detail,
    role,
    attributes: p.attributes,
    fitness: p.fitness,
    morale: p.morale,
    sharpness: p.sharpness,
  };
}

export default function CareerMatchPage() {
  const router = useRouter();
  const [career, setCareer] = useState<CareerState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [club, setClub] = useState<Club | null>(null);
  const [fixtures, setFixtures] = useState<CareerFixture[]>([]);
  const [simResults, setSimResults] = useState<Record<string, MatchResult>>({});
  const [simulating, setSimulating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const c = loadCareer();
    setCareer(c);
    setLoaded(true);
    if (!c) return;
    (async () => {
      try {
        const [myClub, leagueClubs] = await Promise.all([
          getClub(c.contract.clubId),
          getClubs(),
        ]);
        if (!myClub) {
          setError("Klub karier tidak ditemukan di database.");
          return;
        }
        setClub(myClub);
        const sameLeague = leagueClubs.filter(
          (x) => x.leagueId === myClub.leagueId,
        );
        setFixtures(deriveFixtures(myClub, sameLeague, c.week));
      } catch {
        setError("Gagal memuat data liga. Muat ulang halaman.");
      }
    })();
  }, []);

  const playedFixtureIds = useMemo(
    () =>
      new Set(
        loadMatchResults()
          .filter((r) => r.fixtureId)
          .map((r) => r.fixtureId as string),
      ),
    // dibaca ulang tiap render setelah simulasi menyimpan hasil
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [simResults],
  );

  async function buildSquads(fixture: CareerFixture): Promise<{
    homeXi: MatchPlayerInput[];
    awayXi: MatchPlayerInput[];
    homeBench: MatchPlayerInput[];
    awayBench: MatchPlayerInput[];
  } | null> {
    if (!career || !club) return null;
    const formation =
      getFormation(
        career.tactics.find((t) => t.id === career.activeTacticId)
          ?.formationId ?? "4-4-2",
      ) ?? getFormation("4-4-2");
    if (!formation) return null;
    const [homeSquad, awaySquad] = await Promise.all([
      getPlayersByClub(fixture.homeClubId),
      getPlayersByClub(fixture.awayClubId),
    ]);
    const isHome = fixture.homeClubId === club.id;
    const mySquad = isHome ? homeSquad : awaySquad;
    const oppSquad = isHome ? awaySquad : homeSquad;
    // XI karier: pakai lineup tersimpan, lengkapi otomatis bila ada slot kosong.
    const myLineup = { ...career.lineup };
    const auto = autoPickLineup(mySquad, formation.slots);
    for (let i = 0; i < formation.slots.length; i++) {
      if (!myLineup[i]) myLineup[i] = auto[i];
    }
    const myBenchIds =
      career.bench.length > 0
        ? career.bench
        : autoPickBench(mySquad, myLineup);
    const oppLineup = autoPickLineup(oppSquad, formation.slots);
    const oppBenchIds = autoPickBench(oppSquad, oppLineup);
    const toInputs = (
      squad: Player[],
      ids: (string | null)[],
      roleFor: (p: Player, i: number) => string,
    ): MatchPlayerInput[] =>
      ids
        .map((id, i) => {
          const p = squad.find((x) => x.id === id);
          if (!p) return null;
          return toMatchInput(p, roleFor(p, i));
        })
        .filter((x): x is MatchPlayerInput => x !== null);
    const slotRole = (_p: Player, i: number) =>
      formation.slots[i]?.detail ?? "MF";
    const detailRole = (p: Player) => p.detail;
    const homeXi = toInputs(
      homeSquad,
      formation.slots.map(
        (_, i) => (isHome ? myLineup[i] : oppLineup[i]),
      ),
      slotRole,
    );
    const awayXi = toInputs(
      awaySquad,
      formation.slots.map(
        (_, i) => (isHome ? oppLineup[i] : myLineup[i]),
      ),
      slotRole,
    );
    const homeBench = toInputs(
      homeSquad,
      isHome ? myBenchIds : oppBenchIds,
      detailRole,
    );
    const awayBench = toInputs(
      awaySquad,
      isHome ? oppBenchIds : myBenchIds,
      detailRole,
    );
    return { homeXi, awayXi, homeBench, awayBench };
  }

  async function handleSimulate(fixture: CareerFixture) {
    if (playedFixtureIds.has(fixture.id) || simulating) return;
    setSimulating(fixture.id);
    try {
      const squads = await buildSquads(fixture);
      if (!squads || squads.homeXi.length !== 11 || squads.awayXi.length !== 11) {
        setError("Skuad tidak lengkap untuk simulasi fixture ini.");
        return;
      }
      const philosophy = career?.manager.philosophy ?? "possession";
      const seed = Math.floor(Math.random() * 1_000_000_000);
      const result = simulateMatch(
        {
          home: {
            id: fixture.homeClubId,
            name: fixture.homeName,
            xi: squads.homeXi,
            bench: squads.homeBench,
            philosophy,
            formationId: "4-4-2",
          },
          away: {
            id: fixture.awayClubId,
            name: fixture.awayName,
            xi: squads.awayXi,
            bench: squads.awayBench,
            philosophy: "possession",
            formationId: "4-4-2",
          },
        },
        seed,
      );
      const matchId = newMatchId();
      saveMatchResult({
        matchId,
        source: "career",
        fixtureId: fixture.id,
        homeName: fixture.homeName,
        awayName: fixture.awayName,
        score: result.score,
        difficulty: "professional",
        durationMinutes: 90,
        stadium: fixture.stadium,
        weather: "clear",
        mode: "coach",
        engine: "simulated",
        playedAt: new Date().toISOString(),
      });
      setSimResults((prev) => ({ ...prev, [fixture.id]: result }));
    } finally {
      setSimulating(null);
    }
  }

  async function handleCoachMatch(fixture: CareerFixture) {
    if (!career || !club) return;
    const squads = await buildSquads(fixture);
    if (!squads || squads.homeXi.length !== 11 || squads.awayXi.length !== 11) {
      setError("Skuad tidak lengkap untuk pertandingan ini.");
      return;
    }
    const config: MatchConfig = {
      home: {
        clubId: fixture.homeClubId,
        name: fixture.homeName,
        lineup: squads.homeXi.map((p) => p.id),
        bench: squads.homeBench.map((p) => p.id),
        formation: "4-4-2",
      },
      away: {
        clubId: fixture.awayClubId,
        name: fixture.awayName,
        lineup: squads.awayXi.map((p) => p.id),
        bench: squads.awayBench.map((p) => p.id),
        formation: "4-4-2",
      },
      tactics: defaultTactics("4-4-2"),
      awayTactics: defaultTactics("4-4-2"),
      difficulty: "professional",
      durationMinutes: 90,
      stadium: fixture.stadium,
      weather: "clear",
      seed: Math.floor(Math.random() * 1_000_000_000),
      mode: "coach",
      source: "career",
      fixtureId: fixture.id,
    };
    const matchId = newMatchId();
    saveMatchConfig(matchId, config);
    router.push(`/match/${matchId}`);
  }

  if (!loaded) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <p className="text-zinc-400">Memuat karier…</p>
      </main>
    );
  }

  if (!career) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-black tracking-tight">Career Match</h1>
        <div className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-6 text-center">
          <p className="text-lg font-bold">Belum ada karier aktif</p>
          <p className="mt-2 text-sm text-zinc-400">
            Career Match memakai karier yang sedang berjalan. Buat pelatih dan
            tanda tangani kontrak dulu untuk membuka fixture liga.
          </p>
          <Link
            href="/creator"
            className="mt-4 inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Buat Pelatih →
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-black tracking-tight">Career Match</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {club?.name} — {career.season} · Pekan berjalan: {career.week} ·
        Manajer: {career.manager.name}. Fixture diturunkan dari liga yang
        sebenarnya; hasil yang sudah dimainkan tidak bisa dimainkan ulang.
      </p>
      {error && (
        <p className="mt-4 rounded-lg bg-red-900/40 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      <ul className="mt-6 space-y-3">
        {fixtures.map((f) => {
          const saved = findResultByFixture(f.id);
          const sim = simResults[f.id];
          const score = saved?.score ?? sim?.score;
          const played = playedFixtureIds.has(f.id) || !!score;
          return (
            <li
              key={f.id}
              className={`rounded-2xl border p-4 ${
                f.isCurrentWeek
                  ? "border-pitch-500 bg-night-800"
                  : "border-night-600 bg-night-800/60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-zinc-400">
                    Pekan {f.week}
                    {f.isCurrentWeek ? " · Pekan berjalan" : ""}
                    {played ? " · Sudah dimainkan" : ""}
                  </p>
                  <p className="mt-1 text-base font-bold">
                    {f.homeName} vs {f.awayName}
                    {score ? (
                      <span className="ml-2 text-pitch-400">
                        {score[0]} – {score[1]}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-zinc-400">{f.stadium}</p>
                  {sim && (
                    <p className="mt-1 text-xs text-zinc-400">
                      Gol {f.homeName}:{" "}
                      {sim.events
                        .filter(
                          (e) =>
                            e.type === "GOAL" &&
                            e.teamId === f.homeClubId,
                        )
                        .map((e) => `${e.minute}'`)
                        .join(", ") || "—"}
                      {" · Gol "}
                      {f.awayName}:{" "}
                      {sim.events
                        .filter(
                          (e) =>
                            e.type === "GOAL" &&
                            e.teamId === f.awayClubId,
                        )
                        .map((e) => `${e.minute}'`)
                        .join(", ") || "—"}{" "}
                      (simulasi engine Phase 1)
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSimulate(f)}
                    disabled={played || simulating === f.id}
                    className="rounded-xl bg-night-700 px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    {simulating === f.id
                      ? "Mensimulasikan…"
                      : played
                        ? "Sudah dimainkan"
                        : "Simulasi"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCoachMatch(f)}
                    disabled={played}
                    title={
                      played
                        ? "Fixture ini sudah dimainkan — satu fixture satu hasil."
                        : "Mainkan lewat Coach Mode"
                    }
                    className="rounded-xl bg-pitch-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Coach Match
                  </button>
                  <span
                    className="rounded-xl bg-night-700 px-4 py-2 text-sm font-semibold text-zinc-400"
                    title="Kontrol langsung hadir di Gelombang 2"
                  >
                    Direct Play · Segera Hadir
                  </span>
                </div>
              </div>
            </li>
          );
        })}
        {fixtures.length === 0 && (
          <li className="text-sm text-zinc-400">
            Tidak ada fixture untuk liga ini.
          </li>
        )}
      </ul>
    </main>
  );
}
