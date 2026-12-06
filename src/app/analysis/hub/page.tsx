// COACHLINE — Data Hub (spec §8 + riset FM27 area 20).
// /analysis/hub
//
// Riwayat semua pertandingan tersimpan, perbandingan statistik,
// tren, dan rekomendasi pertandingan berikutnya — semuanya dari data
// nyata yang tersimpan. Detail lengkap (statistik per tim) hanya
// tersedia untuk pertandingan yang sudah dibuka laporannya sekali
// (detail tersimpan / replay terverifikasi); pertandingan lain tetap
// muncul di riwayat dengan skornya.
"use client";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import "@/app/analysis/data-hub.css";


import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadUnifiedCareer } from "@/lib/game/career-store";
import { nextFixture as nextGameFixture } from "@/lib/game/fixtures";
import { getClubs } from "@/lib/data/loader";
import { deriveFixtures } from "@/lib/play/fixtures";
import type { CareerFixture } from "@/lib/play/fixtures";
import {
  activeCareerId,
  loadMatchDetail,
  loadMatchResults,
  loadMatchResultsForCareer,
} from "@/lib/play/match-store";
import type { StoredMatchResult } from "@/app/play/types";
import type { MatchDetail } from "@/lib/analysis/types";
import type { MatchState } from "@/lib/engine/live/types";
import { StatBar } from "@/components/game/ui-kit";
import {
  aggregateHub,
  buildRecommendations,
  buildTrends,
} from "@/lib/analysis/hub";

/** Label asal laga — jangan samakan Classic/Draft dengan Quick. */
function sourceLabel(source: StoredMatchResult["source"]): string {
  switch (source) {
    case "career":
      return "Career";
    case "classic":
      return "Classic Match";
    case "draft":
      return "Draft Match";
    default:
      return "Quick Match";
  }
}

function DataHubPageInner() {
  const [results, setResults] = useState<StoredMatchResult[]>([]);
  const [careerScoped, setCareerScoped] = useState(false);
  const [details, setDetails] = useState<Map<string, MatchDetail>>(
    new Map(),
  );
  const [nextFixture, setNextFixture] = useState<CareerFixture | null>(null);
  const [careerClubName, setCareerClubName] = useState<string | null>(null);

  useEffect(() => {
    // Scope karier (R3-mixing): bila ada karier aktif, ringkasan,
    // tren & riwayat di Hub hanya dari hasil karier itu — hasil karier
    // lain / Quick / Classic / Draft tidak tercampur ke agregat.
    // Tanpa karier aktif, tampilkan semua (arsip global).
    let careerId: string | null = null;
    try {
      careerId = activeCareerId();
    } catch {
      careerId = null;
    }
    const rs = careerId
      ? loadMatchResultsForCareer(careerId)
      : loadMatchResults();
    setCareerScoped(Boolean(careerId));
    setResults(rs);
    const map = new Map<string, MatchDetail>();
    for (const r of rs) {
      const d = loadMatchDetail(r.matchId);
      if (d) map.set(r.matchId, d);
    }
    setDetails(map);
    // Batch 7: game-first — karier game dulu (loadUnifiedCareer),
    // fallback legacy. Dulu fixture berikutnya hanya diturunkan dari
    // legacy, jadi karier game-only tidak pernah punya fixture berikut.
    const unified = (() => {
      try {
        return loadUnifiedCareer();
      } catch {
        return { game: null, source: "none" as const, legacy: null, corruptSlots: [] };
      }
    })();
    const game = unified.game;
    if (game) {
      setCareerClubName(game.clubName);
      if (game.clubId && (game.fixtures ?? []).length > 0) {
        const playedIds = new Set(
          (game.results ?? []).map((r) => r.fixtureId),
        );
        const mine = (game.fixtures ?? []).filter(
          (f) => !playedIds.has(f.id),
        );
        const next = nextGameFixture(mine, game.clubId, game.currentDate);
        if (next) {
          const currentDate = game.currentDate;
          (async () => {
            let stadium = "—";
            try {
              const clubs = await getClubs();
              stadium =
                clubs.find((c) => c.id === next.homeClubId)?.stadium ?? "—";
            } catch {
              // Stadion tetap "—" — bukan data karangan.
            }
            setNextFixture({
              id: next.id,
              week: next.round,
              homeClubId: next.homeClubId,
              awayClubId: next.awayClubId,
              homeName: next.homeName,
              awayName: next.awayName,
              stadium,
              isCurrentWeek: next.date === currentDate,
            });
          })();
        }
      }
      return;
    }
    const career = unified.legacy;
    if (career) {
      (async () => {
        try {
          const clubs = await getClubs();
          const mine = clubs.find((c) => c.id === career.contract.clubId);
          if (!mine) return;
          setCareerClubName(mine.name);
          const fixtures = deriveFixtures(mine, clubs, career.week);
          const played = new Set(
            rs.filter((r) => r.fixtureId).map((r) => r.fixtureId as string),
          );
          const next =
            fixtures.find(
              (f) => f.isCurrentWeek && !played.has(f.id),
            ) ?? fixtures.find((f) => !played.has(f.id)) ??
            null;
          setNextFixture(next);
        } catch {
          // Data Hub tetap tampil tanpa info fixture berikutnya.
        }
      })();
    }
  }, []);

  const summary = useMemo(() => aggregateHub(results, details), [results, details]);

  // States terurut kronologis (terlama → terbaru) untuk tren.
  const chronologicalStates: MatchState[] = useMemo(() => {
    const ordered = [...results].reverse();
    const out: MatchState[] = [];
    for (const r of ordered) {
      const d = details.get(r.matchId);
      if (d) out.push(d.state);
    }
    return out;
  }, [results, details]);

  const recommendations = useMemo(
    () => buildRecommendations(summary, chronologicalStates),
    [summary, chronologicalStates],
  );
  const trends = useMemo(
    () => buildTrends(chronologicalStates),
    [chronologicalStates],
  );

  const avg = summary.homeAverages;
  const opp = summary.opponentAverages;

  // Laporan terbaru yang punya detail lengkap — Shot Map / Heat Map /
  // Action Zones HANYA tersedia di sana (per laga), bukan di agregat Hub.
  const latestDetailed = results.find((r) => details.has(r.matchId));

  return (
    <main className="cl-legacy-page cl-dh-page cl-anim-enter mx-auto max-w-6xl px-4 py-8">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-section-label">COACHLINE / Data Hub</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Data Hub</h1>
        </div>
      </header>
      <p className="mt-3 text-sm text-zinc-400">
        Pusat analisis: riwayat pertandingan, perbandingan taktik &
        statistik, tren, dan rekomendasi laga berikutnya. Semua angka dari
        pertandingan yang benar-benar dimainkan.
        {careerScoped &&
          " Riwayat & statistik di halaman ini hanya dari karier aktif."}
      </p>

      {/* Ringkasan */}
      <section className="cl-stagger mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Pertandingan", value: String(summary.totalMatches) },
          {
            label: "Menang · Seri · Kalah",
            value: `${summary.wins} · ${summary.draws} · ${summary.losses}`,
          },
          {
            label: "Gol (mencetak : kebobolan)",
            value: `${summary.goalsFor} : ${summary.goalsAgainst}`,
          },
          {
            label: "Dengan detail lengkap",
            value: `${summary.matchesWithDetail} dari ${summary.totalMatches}`,
          },
        ].map((c) => (
          <div
            key={c.label}
            className="cl-glass-card"
          >
            <p className="text-xs text-zinc-400">{c.label}</p>
            <p className="mt-1 text-2xl font-black tabular-nums">{c.value}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div>
      {/* Perbandingan tim sendiri vs lawan */}
      <section className="cl-glass-card">
        <h2 className="text-lg font-bold">
          Perbandingan Statistik (rata-rata per pertandingan)
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          &ldquo;Tim sendiri&rdquo; = tim pertama (kandang) di tiap
          pertandingan; &ldquo;Lawan&rdquo; = tim kedua. Hanya dari{" "}
          {summary.matchesWithDetail} pertandingan dengan detail lengkap — buka
          laporan sebuah pertandingan untuk menambah datanya.
        </p>
        {avg && opp ? (
          <div className="mt-4 space-y-4">
            {(
              [
                ["Penguasaan bola %", avg.possession, opp.possession],
                ["Tembakan", avg.shots, opp.shots],
                ["Tembakan tepat sasaran", avg.shotsOnTarget, opp.shotsOnTarget],
                ["xG", avg.xG, opp.xG],
                ["xG kebobolan", avg.xGConceded, opp.xGConceded],
                ["Akurasi operan %", avg.passAccuracy, opp.passAccuracy],
                ["Tekel", avg.tackles, opp.tackles],
                ["Intersep", avg.interceptions, opp.interceptions],
                ["Pelanggaran", avg.fouls, opp.fouls],
                ["Sepak pojok", avg.corners, opp.corners],
                ["Offside", avg.offsides, opp.offsides],
              ] as [string, number, number][]
            ).map(([label, a, b]) => {
              const max = Math.max(1, a, b);
              return (
                <div key={label}>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-zinc-400">
                    {label}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <StatBar
                      label="Tim sendiri"
                      value={a}
                      max={max}
                      display={String(a)}
                      tone="good"
                    />
                    <StatBar
                      label="Lawan"
                      value={b}
                      max={max}
                      display={String(b)}
                      tone="bad"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-sm text-zinc-400">
            Belum ada pertandingan dengan detail lengkap. Mainkan Quick Match
            lalu buka laporannya — statistik akan muncul di sini.
          </p>
        )}

        {trends.length > 0 && (
          <div className="mt-6">
            <h3 className="font-bold">Tren (3 laga terakhir vs sebelumnya)</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {trends.map((t) => (
                <li
                  key={t.metric}
                  className="rounded-xl bg-night-700 px-3 py-2 text-sm"
                >
                  {t.metric}:{" "}
                  <span className="font-bold tabular-nums">{t.recent}</span>{" "}
                  <span className="text-zinc-400">
                    (sebelumnya {t.previous}){" "}
                    {t.direction === "up" ? "▲" : t.direction === "down" ? "▼" : "–"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

        </div>
        <div className="grid gap-6">
      {/* Rekomendasi laga berikutnya */}
      <section className="cl-glass-card">
        <h2 className="text-lg font-bold">Rekomendasi Pertandingan Berikutnya</h2>
        {nextFixture ? (
          <p className="mt-1 text-sm text-zinc-400">
            Lawan berikutnya (career {careerClubName}):{" "}
            <span className="font-bold text-zinc-200">
              {nextFixture.homeName} vs {nextFixture.awayName}
            </span>{" "}
            · Pekan {nextFixture.week} · {nextFixture.stadium}
          </p>
        ) : (
          <p className="mt-1 text-sm text-zinc-400">
            Tidak ada fixture career berikutnya yang diketahui (belum ada
            career aktif atau semua fixture sudah dimainkan).
          </p>
        )}
        <ul className="mt-4 space-y-3">
          {recommendations.map((r) => (
            <li
              key={r.id}
              className={`rounded-xl border p-4 ${
                r.severity === "high"
                  ? "border-red-500/40 bg-red-900/10"
                  : r.severity === "medium"
                    ? "border-amber-500/40 bg-amber-900/10"
                    : "border-night-600 bg-night-700/50"
              }`}
            >
              <p className="font-bold">
                {r.severity === "high"
                  ? "● "
                  : r.severity === "medium"
                    ? "● "
                    : "○ "}
                {r.title}
              </p>
              <p className="mt-1 text-sm text-zinc-300">{r.evidence}</p>
              <p className="mt-1 text-sm text-zinc-400">→ {r.action}</p>
            </li>
          ))}
        </ul>
        {summary.matchesWithDetail === 0 && (
          <p className="mt-3 text-sm text-zinc-400">
            Rekomendasi berbasis data butuh minimal 1 pertandingan dengan
            detail lengkap.
          </p>
        )}
      </section>

      {/* Riwayat */}
      <section className="cl-glass-card">
        <h2 className="text-lg font-bold">Riwayat Pertandingan</h2>
        {results.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">
            Belum ada pertandingan tersimpan.{" "}
            <Link href="/play/quick" className="text-pitch-400 underline">
              Buat Quick Match
            </Link>
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {results.map((r) => {
              const hasDetail = details.has(r.matchId);
              return (
                <li
                  key={r.matchId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-night-700 px-4 py-3"
                >
                  <div>
                    <p className="font-bold">
                      {r.homeName} {r.score[0]} – {r.score[1]} {r.awayName}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {new Date(r.playedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} ·{" "}
                      {sourceLabel(r.source)} ·{" "}
                      {r.mode === "direct" ? "Direct Play" : "Coach Mode"} ·{" "}
                      {r.engine === "live" ? "Engine live" : "Simulasi"} ·{" "}
                      {hasDetail ? "detail lengkap" : "skor saja"}
                    </p>
                  </div>
                  <Link
                    href={`/analysis/match/${r.matchId}`}
                    className="cl-btn-primary"
                  >
                    Laporan →
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

        </div>
      </div>

      {/* Peta & Zona (Data Hub FM27): shot map, heat map, dan action
          zones tersedia PER LAGA di laporan pertandingan (dibangun dari
          event berkoordinat + posisi akhir yang direkam engine).
          Pass map tetap JUJUR belum tersedia — engine tidak merekam
          event operan per pemain, jadi tidak ada grafik karangan. */}
      <section className="mt-6" aria-label="Peta dan zona">
        <h2 className="cl-section-label">Peta &amp; Zona</h2>
        <div className="cl-stagger mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Shot Map",
              desc: "Posisi tiap tembakan di lapangan — dari mana gol dan peluang tercipta.",
              available: true,
            },
            {
              title: "Heat Map",
              desc: "Area lapangan yang paling sering ditempati tiap pemain dan tim.",
              available: true,
            },
            {
              title: "Pass Map",
              desc: "Jaringan umpan: siapa mengumpan ke siapa, dan ke arah mana.",
              available: false,
            },
            {
              title: "Action Zones",
              desc: "Zona aksi: seberapa sering permainan berlangsung di sepertiga bertahan, tengah, dan serang.",
              available: true,
            },
          ].map((m) => (
            <article
              key={m.title}
              className={m.available ? "cl-glass-card" : "cl-glass-card-muted"}
            >
              <h3 className="font-bold">{m.title}</h3>
              <p className="mt-1 text-sm text-[var(--cl-text-2)]">{m.desc}</p>
              {m.available ? (
                latestDetailed ? (
                  <p className="mt-2 text-sm font-semibold">
                    Tersedia di laporan tiap laga —{" "}
                    <Link
                      href={`/analysis/match/${latestDetailed.matchId}`}
                      className="text-[var(--cl-accent)] underline"
                    >
                      buka laporan terbaru →
                    </Link>
                  </p>
                ) : (
                  <p className="mt-2 text-sm font-semibold text-[var(--cl-text-2)]">
                    Tersedia di laporan tiap laga — mainkan laga lalu buka
                    laporannya.
                  </p>
                )
              ) : (
                <p className="mt-2 text-sm font-semibold text-[var(--cl-text-2)]">
                  Belum tersedia — data operan per pemain belum direkam mesin
                  pertandingan.
                </p>
              )}
            </article>
          ))}
        </div>
      </section>

      <div className="mt-6">
        <Link
          href="/play"
          className="cl-btn-ghost"
        >
          ← Play Center
        </Link>
      </div>
    </main>
  );
}

// INTEGRATE-A: bungkus halaman legacy di dalam shell game — tombol
// "Back to Title" konsisten. Logika halaman TIDAK diubah.
export default function DataHubPage() {
  return (
    <GameLegacyWrapper title="Data Hub">
      <DataHubPageInner />
    </GameLegacyWrapper>
  );
}
