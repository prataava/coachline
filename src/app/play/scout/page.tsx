// COACHLINE — Scout page (Gelombang 2, AI-OPPONENT): pilih 2 klub,
// tampilkan laporan scouting lawan (tim tandang) dari data DB nyata.
//
// Halaman ini TIDAK memulai pertandingan dan TIDAK mengubah match store —
// murni analisis pra-pertandingan (spec §3, riset FM27 area 14).
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import OpponentScout from "@/components/analysis/OpponentScout";
import { getClubs, getLeagues } from "@/lib/data/loader";
import type { Club, League } from "@/lib/data/types";
import { buildScoutReport, type ScoutReport } from "@/lib/engine/ai";

export default function ScoutPage() {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [homeId, setHomeId] = useState("");
  const [awayId, setAwayId] = useState("");
  const [report, setReport] = useState<ScoutReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getLeagues(), getClubs()])
      .then(([l, c]) => {
        setLeagues(l);
        setClubs(c);
      })
      .catch(() =>
        setLoadError("Gagal memuat database klub. Muat ulang halaman."),
      );
  }, []);

  const clubsByLeague = useMemo(() => {
    const map = new Map<string, Club[]>();
    for (const club of clubs) {
      const list = map.get(club.leagueId) ?? [];
      list.push(club);
      map.set(club.leagueId, list);
    }
    return map;
  }, [clubs]);

  async function handleScout() {
    if (!homeId || !awayId) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const r = await buildScoutReport(homeId, awayId);
      setReport(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat laporan.");
    } finally {
      setLoading(false);
    }
  }

  const canScout = homeId !== "" && awayId !== "" && homeId !== awayId;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-pitch-400">
        Play Center · Analisis Lawan
      </p>
      <h1 className="mt-1 text-3xl font-black tracking-tight">
        Scouting Lawan
      </h1>
      <p className="mt-2 max-w-2xl text-zinc-400">
        Pelajari pola permainan lawan sebelum kick-off: filosofi, pemain
        kunci, kekuatan dan kelemahan dari data skuad asli, plus saran
        counter-taktik. Filosofi dan pola yang disimpulkan dilabel{" "}
        <span className="font-semibold text-amber-300">Estimasi game</span> —
        bukan fakta resmi klub.
      </p>

      {loadError && (
        <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {loadError}
        </p>
      )}

      <div className="mt-6 grid gap-4 rounded-2xl bg-white/5 p-5 ring-1 ring-white/10 sm:grid-cols-[1fr_1fr_auto]">
        <label className="block">
          <span className="text-sm font-semibold text-zinc-300">
            Tim saya (kandang)
          </span>
          <select
            value={homeId}
            onChange={(e) => setHomeId(e.target.value)}
            className="mt-1.5 w-full rounded-xl bg-night-700 px-3 py-2.5 text-sm text-white ring-1 ring-white/10"
          >
            <option value="">— Pilih klub —</option>
            {leagues.map((league) => (
              <optgroup key={league.id} label={league.name}>
                {(clubsByLeague.get(league.id) ?? []).map((club) => (
                  <option key={club.id} value={club.id}>
                    {club.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-zinc-300">
            Lawan (tandang)
          </span>
          <select
            value={awayId}
            onChange={(e) => setAwayId(e.target.value)}
            className="mt-1.5 w-full rounded-xl bg-night-700 px-3 py-2.5 text-sm text-white ring-1 ring-white/10"
          >
            <option value="">— Pilih klub —</option>
            {leagues.map((league) => (
              <optgroup key={league.id} label={league.name}>
                {(clubsByLeague.get(league.id) ?? []).map((club) => (
                  <option key={club.id} value={club.id}>
                    {club.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="button"
            onClick={handleScout}
            disabled={!canScout || loading}
            className="w-full rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40 sm:w-auto"
          >
            {loading ? "Menganalisis…" : "Buat Laporan"}
          </button>
        </div>
      </div>

      {homeId !== "" && homeId === awayId && (
        <p className="mt-3 text-sm text-amber-300">
          Tim kandang dan tim tandang tidak boleh sama.
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {report && (
        <div className="mt-6">
          <OpponentScout report={report} />
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/play/quick"
              className="rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-bold text-white"
            >
              Mainkan Quick Match →
            </Link>
            <Link
              href="/play"
              className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/10"
            >
              Kembali ke Play Center
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
