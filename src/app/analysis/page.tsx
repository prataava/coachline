// COACHLINE — Competitions menu, satu halaman (FM VIDEO REBUILD B2-G).
// Referensi V01 5:00: empat kartu kompetisi (Objective / Status / fixture /
// Top Performers) + tabel liga di kiri. Semua dari data nyata:
// - Liga: karier aktif (game dulu, lalu legacy) + fixture liga + klasemen.
// - Quick Match: hasil tersimpan. Piala: JUJUR belum tersedia (tidak ada
//   jadwal piala di database) — kartu "Segera Hadir", bukan kompetisi palsu.
// - Top Performers: agregat pencetak gol dari detail laga yang benar-benar
//   dibuka laporannya; bila belum ada, dikatakan belum ada.
"use client";

import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadUnifiedCareer } from "@/lib/game/career-store";
import { upcomingFixtures } from "@/lib/game/fixtures";
import { getClubs, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import { deriveFixtures } from "@/lib/play/fixtures";
import type { CareerFixture } from "@/lib/play/fixtures";
import {
  activeCareerId,
  loadMatchConfig,
  loadMatchDetail,
  loadMatchResults,
  loadMatchResultsForCareer,
} from "@/lib/play/match-store";
import { extractScorers } from "@/lib/analysis/aggregate";

interface TopScorer {
  name: string;
  goals: number;
}

interface TableRow {
  name: string;
  played: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  mine: boolean;
}

function AnalysisCompetitionsPageInner() {
  const [leagueName, setLeagueName] = useState<string | null>(null);
  const [clubName, setClubName] = useState<string | null>(null);
  const [season, setSeason] = useState<string | null>(null);
  const [objective, setObjective] = useState<string | null>(null);
  const [fixtures, setFixtures] = useState<CareerFixture[]>([]);
  const [table, setTable] = useState<TableRow[]>([]);
  const [topScorers, setTopScorers] = useState<TopScorer[]>([]);
  const [quickCount, setQuickCount] = useState(0);
  const [lastQuick, setLastQuick] = useState<string | null>(null);

  useEffect(() => {
    const results = loadMatchResults();
    setQuickCount(results.filter((r) => r.source !== "career").length);
    const last = [...results].reverse().find((r) => r.source !== "career");
    setLastQuick(
      last ? `${last.homeName} ${last.score[0]}–${last.score[1]} ${last.awayName}` : null,
    );

    // Top Performers: agregat pencetak gol dari detail laga tersimpan.
    // Scope karier (R3-mixing): HANYA hasil karier aktif (bila ada) —
    // gol dari karier lain / Quick / Classic / Draft tidak tercampur
    // ke Top Performers karier ini. Tanpa karier aktif, pakai semua
    // hasil (arsip global). Kartu Quick (quickCount/lastQuick di atas)
    // TIDAK diubah — tetap global.
    (async () => {
      try {
        const counts = new Map<string, number>();
        const names = new Map<string, string>();
        let scopedResults = results;
        try {
          const careerId = activeCareerId();
          if (careerId) scopedResults = loadMatchResultsForCareer(careerId);
        } catch {
          // Fallback arsip global bila scope karier gagal dibaca.
        }
        for (const r of scopedResults) {
          const d = loadMatchDetail(r.matchId);
          if (!d) continue;
          const scorers = extractScorers(d.state);
          const cfg = loadMatchConfig(r.matchId);
          const [home, away] = cfg
            ? await Promise.all([
                getPlayersByClub(cfg.home.clubId),
                getPlayersByClub(cfg.away.clubId),
              ]).catch(() => [[], []] as never)
            : [[], []];
          for (const p of [...(home ?? []), ...(away ?? [])]) {
            names.set(p.id, p.name);
          }
          for (const s of scorers) {
            const name = names.get(s.playerId) ?? s.playerId;
            counts.set(name, (counts.get(name) ?? 0) + 1);
          }
        }
        setTopScorers(
          [...counts.entries()]
            .map(([name, goals]) => ({ name, goals }))
            .sort((a, b) => b.goals - a.goals)
            .slice(0, 3),
        );
      } catch {
        setTopScorers([]);
      }
    })();

    // Batch 7: game-first — karier game dulu (loadUnifiedCareer),
    // fallback legacy. Dulu blok legacy di bawah selalu berjalan dan
    // MENIMPA tabel game dengan tabel legacy bila keduanya ada.
    const unified = (() => {
      try {
        return loadUnifiedCareer();
      } catch {
        return { game: null, source: "none" as const, legacy: null, corruptSlots: [] };
      }
    })();
    const gameCareer = unified.game;
    const legacy = unified.legacy;

    if (gameCareer) {
      setLeagueName(gameCareer.leagueName);
      setClubName(gameCareer.clubName);
      setSeason(gameCareer.season);
      setObjective(gameCareer.objectives[0]?.text ?? null);
      // Klasemen parsial dari hasil karier game (hanya klub manajer yang
      // datanya nyata; baris lain tidak dikarang).
      const mine = gameCareer.results;
      let w = 0;
      let d = 0;
      let l = 0;
      let gf = 0;
      let ga = 0;
      for (const r of mine) {
        const isHome = r.homeClubId === gameCareer.clubId;
        const my = isHome ? r.homeGoals : r.awayGoals;
        const op = isHome ? r.awayGoals : r.homeGoals;
        gf += my;
        ga += op;
        if (my > op) w++;
        else if (my === op) d++;
        else l++;
      }
      if (mine.length > 0) {
        setTable([
          {
            name: gameCareer.clubName ?? "Klubmu",
            played: mine.length,
            points: w * 3 + d,
            goalsFor: gf,
            goalsAgainst: ga,
            mine: true,
          },
        ]);
      }
      // Batch 7: fixture berikutnya dari jadwal musim karier game
      // (game.fixtures) — dulu game-only tampil "Belum ada fixture
      // berikutnya yang diketahui." karena fixture hanya diturunkan dari
      // legacy. Laga yang sudah dimainkan dikeluarkan.
      if ((gameCareer.fixtures ?? []).length > 0 && gameCareer.clubId) {
        const clubId = gameCareer.clubId;
        const currentDate = gameCareer.currentDate;
        const playedIds = new Set(
          (gameCareer.results ?? []).map((r) => r.fixtureId),
        );
        const upcoming = upcomingFixtures(
          gameCareer.fixtures ?? [],
          clubId,
          currentDate,
          3,
        ).filter((f) => !playedIds.has(f.id));
        if (upcoming.length > 0) {
          (async () => {
            try {
              const clubs = await getClubs();
              setFixtures(
                upcoming.map((f) => {
                  const home = clubs.find((c) => c.id === f.homeClubId);
                  return {
                    id: f.id,
                    week: f.round,
                    homeClubId: f.homeClubId,
                    awayClubId: f.awayClubId,
                    homeName: f.homeName,
                    awayName: f.awayName,
                    stadium: home?.stadium ?? "—",
                    isCurrentWeek: f.date === currentDate,
                  };
                }),
              );
            } catch {
              // Fixture tetap kosong — label jujur di bawah.
            }
          })();
        }
      }
    }

    if (legacy) {
      (async () => {
        try {
          const clubs = await getClubs();
          const mine = clubs.find((c) => c.id === legacy.contract.clubId);
          if (!mine) return;
          if (!gameCareer) {
            const leagues = await getLeagues().catch(() => []);
            setLeagueName(
              leagues.find((l) => l.id === mine.leagueId)?.name ?? null,
            );
            setClubName(mine.name);
            setSeason(legacy.season);
          }
          const allFixtures = deriveFixtures(mine, clubs, legacy.week);
          const played = new Set(
            results.filter((r) => r.fixtureId).map((r) => r.fixtureId as string),
          );
          setFixtures(allFixtures.filter((f) => !played.has(f.id)).slice(0, 3));
          const lt = legacy.leagueTable ?? {};
          const rows: TableRow[] = Object.entries(lt)
            .map(([clubId, t]) => {
              const c = clubs.find((x) => x.id === clubId);
              return {
                name: c?.name ?? clubId,
                played: t.played,
                points: t.points,
                goalsFor: t.goalsFor,
                goalsAgainst: t.goalsAgainst,
                mine: clubId === legacy.contract.clubId,
              };
            })
            .sort((a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst));
          if (rows.length > 0) setTable(rows);
        } catch {
          // Kompetisi tetap tampil tanpa fixture/klasemen.
        }
      })();
    }
  }, []);

  const cards = useMemo(
    () => [
      {
        title: leagueName ?? "Liga",
        accent: "#7c3aed",
        objective: objective ?? "Finis di papan atas",
        status: clubName ? "Berlangsung" : "Belum ada karier aktif",
        fixtures:
          fixtures.length > 0
            ? fixtures.map((f) => `${f.homeName} vs ${f.awayName} · Pekan ${f.week}`)
            : ["Belum ada fixture berikutnya yang diketahui."],
        top: topScorers,
      },
      {
        title: "Quick Match",
        accent: "#16a34a",
        objective: "Laga persahabatan vs AI",
        status: `${quickCount} laga dimainkan`,
        fixtures: lastQuick ? [`Terakhir: ${lastQuick}`] : ["Belum ada laga Quick Match."],
        top: topScorers,
      },
    ],
    [leagueName, objective, clubName, fixtures, topScorers, quickCount, lastQuick],
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
        COACHLINE / Kompetisi
      </p>
      <h1 className="mt-2 text-3xl font-black tracking-tight">Kompetisi</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {clubName
          ? `${clubName}${season ? ` · Musim ${season}` : ""} — objective, status, fixture, dan top performer dari data yang benar-benar ada.`
          : "Belum ada karier aktif — mulai New Game untuk mengisi menu kompetisi."}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        {/* Tabel liga kiri */}
        <section className="rounded-2xl border border-night-600 bg-night-800 p-6">
          <h2 className="text-lg font-bold">
            Klasemen — {leagueName ?? "Liga"}
          </h2>
          {table.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-400">
              Klasemen lengkap tersedia setelah laga career dimainkan. Tabel di
              sini hanya memakai laga yang benar-benar dimainkan — tidak ada
              baris karangan.
            </p>
          ) : (
            <ol className="mt-3 space-y-1 text-sm">
              {table.slice(0, 10).map((row, i) => (
                <li
                  key={row.name}
                  className={`flex justify-between gap-2 rounded-lg px-3 py-2 ${
                    row.mine ? "bg-pitch-600/20 ring-1 ring-pitch-500" : "bg-night-700"
                  }`}
                >
                  <span>
                    {i + 1}. {row.name}
                    {row.mine ? " (klubmu)" : ""}
                  </span>
                  <span className="font-bold tabular-nums">
                    {row.played} laga · {row.points} poin · {row.goalsFor}–{row.goalsAgainst}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-3 text-xs text-zinc-500">
            Klasemen parsial — hanya laga yang dimainkan yang dihitung.
          </p>
          <Link
            href="/analysis/hub"
            className="mt-4 inline-block rounded-xl bg-pitch-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Buka Data Hub →
          </Link>
        </section>

        {/* Kartu kompetisi */}
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((c) => (
            <article
              key={c.title}
              className="rounded-2xl border border-night-600 bg-night-800 p-5"
            >
              <div
                className="h-1.5 rounded-full"
                style={{ background: c.accent }}
                aria-hidden
              />
              <h2 className="mt-3 text-lg font-black">{c.title}</h2>
              <dl className="mt-2 space-y-1 text-sm">
                <div>
                  <dt className="text-xs text-zinc-500">Objective</dt>
                  <dd className="font-semibold">{c.objective}</dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Status</dt>
                  <dd className="font-semibold">{c.status}</dd>
                </div>
              </dl>
              <h3 className="mt-3 text-xs font-bold uppercase tracking-wide text-zinc-400">
                Fixture
              </h3>
              <ul className="mt-1 space-y-1 text-sm text-zinc-300">
                {c.fixtures.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <h3 className="mt-3 text-xs font-bold uppercase tracking-wide text-zinc-400">
                Top Performers
              </h3>
              {c.top.length === 0 ? (
                <p className="mt-1 text-sm text-zinc-400">
                  Belum ada data pencetak gol — buka laporan sebuah laga untuk
                  menambah datanya.
                </p>
              ) : (
                <ul className="mt-1 space-y-1 text-sm">
                  {c.top.map((t) => (
                    <li key={t.name} className="flex justify-between gap-2">
                      <span>{t.name}</span>
                      <span className="font-bold tabular-nums">{t.goals} gol</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}

          {/* Piala — jujur belum tersedia */}
          <article className="rounded-2xl border border-dashed border-night-600 bg-night-800/50 p-5">
            <div className="h-1.5 rounded-full bg-zinc-600" aria-hidden />
            <h2 className="mt-3 text-lg font-black">Piala Domestik</h2>
            <p className="mt-2 text-sm text-zinc-400">
              <strong className="text-zinc-200">Segera Hadir.</strong>{" "}
              Kompetisi piala belum tersedia di COACHLINE — belum ada jadwal
              piala di database, jadi tidak ada kartu kompetisi piala yang
              bisa ditampilkan sebagai fakta.
            </p>
          </article>

          <Link
            href="/play"
            className="rounded-2xl border border-night-600 bg-night-800 p-5 hover:border-pitch-500"
          >
            <p className="text-lg font-bold">Play Center →</p>
            <p className="mt-1 text-sm text-zinc-400">
              Mainkan pertandingan baru — laporannya muncul di Data Hub
              setelah laga selesai.
            </p>
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function AnalysisIndexPage() {
  return (
    <GameLegacyWrapper title="Kompetisi">
      <AnalysisCompetitionsPageInner />
    </GameLegacyWrapper>
  );
}
