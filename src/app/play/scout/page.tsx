// COACHLINE — Scout page (Wave B2-E, FM VIDEO REBUILD).
// Pilih 2 klub, tampilkan laporan scouting lawan (tim tandang) dari data
// DB nyata. Pemilih klub memakai komponen UI game (GameSelect) — tanpa
// <select> bawaan browser. Halaman ini TIDAK memulai pertandingan dan
// TIDAK mengubah match store — murni analisis pra-pertandingan.
"use client";
import "@/components/game/b2/b2.css";
import "@/components/coach/legacy-glass.css";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import OpponentScout from "@/components/analysis/OpponentScout";
import { getClubs, getLeagues } from "@/lib/data/loader";
import type { Club, League } from "@/lib/data/types";
import { buildScoutReport, type ScoutReport } from "@/lib/engine/ai";
import { GameButton, GameSelect } from "@/components/game/ui-kit";
import { ClubCrest } from "@/components/game/identity";
import { clubPalette } from "@/components/game/identity/club-palette";

export default function ScoutPage() {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [homeLeague, setHomeLeague] = useState("");
  const [awayLeague, setAwayLeague] = useState("");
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

  const leagueOptions = useMemo(
    () => [
      { value: "", label: "Semua liga" },
      ...leagues.map((l) => ({ value: l.id, label: `${l.name} (${l.country})` })),
    ],
    [leagues],
  );

  const homeClubs = useMemo(
    () =>
      (homeLeague ? clubs.filter((c) => c.leagueId === homeLeague) : clubs)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [clubs, homeLeague],
  );
  const awayClubs = useMemo(
    () =>
      (awayLeague ? clubs.filter((c) => c.leagueId === awayLeague) : clubs)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [clubs, awayLeague],
  );

  const homeClub = clubs.find((c) => c.id === homeId);
  const awayClub = clubs.find((c) => c.id === awayId);
  const homePal = homeClub ? clubPalette(homeClub.name) : null;
  const awayPal = awayClub ? clubPalette(awayClub.name) : null;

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
    <main className="cl-legacy-page b2-wrap">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="b2-eyebrow">Play Center · Analisis Lawan</p>
          <h1 className="b2-title mt-1">Scouting Lawan</h1>
        </div>
      </header>
      <p className="b2-sub max-w-2xl">
        Pelajari pola permainan lawan sebelum kick-off: filosofi, pemain kunci, kekuatan dan kelemahan dari data skuad asli, plus saran counter-taktik. Filosofi dan pola yang disimpulkan dilabel{" "}
        <span className="font-semibold text-amber-300">Estimasi game</span> — bukan fakta resmi klub.
      </p>

      {loadError && (
        <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {loadError}
        </p>
      )}

      <section className="b2-card mt-6">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto]">
          <div>
            <p className="mb-2 text-sm font-bold text-white">Tim saya (kandang)</p>
            <div className="b2-filters">
              <GameSelect
                label="Liga"
                options={leagueOptions}
                value={homeLeague}
                onChange={(v) => { setHomeLeague(v); setHomeId(""); }}
              />
              <GameSelect
                label="Klub kandang"
                options={homeClubs.map((c) => ({ value: c.id, label: c.name }))}
                value={homeId || null}
                onChange={setHomeId}
                placeholder="— Pilih klub —"
                disabled={homeClubs.length === 0}
              />
            </div>
            {homeClub && homePal && (
              <p className="mt-2 flex items-center gap-2 text-sm text-[var(--cl-text-2)]">
                <ClubCrest name={homeClub.name} primary={homePal.primary} secondary={homePal.secondary} shape={homePal.shape} pattern={homePal.pattern} size={28} />
                {homeClub.name} · {homeClub.stadium}
              </p>
            )}
          </div>
          <div>
            <p className="mb-2 text-sm font-bold text-white">Lawan (tandang)</p>
            <div className="b2-filters">
              <GameSelect
                label="Liga"
                options={leagueOptions}
                value={awayLeague}
                onChange={(v) => { setAwayLeague(v); setAwayId(""); }}
              />
              <GameSelect
                label="Klub lawan"
                options={awayClubs.map((c) => ({ value: c.id, label: c.name }))}
                value={awayId || null}
                onChange={setAwayId}
                placeholder="— Pilih klub —"
                disabled={awayClubs.length === 0}
              />
            </div>
            {awayClub && awayPal && (
              <p className="mt-2 flex items-center gap-2 text-sm text-[var(--cl-text-2)]">
                <ClubCrest name={awayClub.name} primary={awayPal.primary} secondary={awayPal.secondary} shape={awayPal.shape} pattern={awayPal.pattern} size={28} />
                {awayClub.name} · {awayClub.stadium}
              </p>
            )}
          </div>
          <div className="flex items-end">
            <GameButton
              variant="primary"
              onClick={handleScout}
              disabled={!canScout || loading}
            >
              {loading ? "Menganalisis…" : "Buat Laporan"}
            </GameButton>
          </div>
        </div>
      </section>

      {homeId !== "" && homeId === awayId && (
        <p className="mt-3 text-sm text-amber-300">
          Tim kandang dan tim tandang tidak boleh sama.
        </p>
      )}
      {!canScout && homeId !== awayId && (
        <p className="mt-3 text-sm text-amber-300">
          Pilih klub kandang dan klub lawan dulu untuk membuat laporan.
        </p>
      )}
      {!loadError && (homeClubs.length === 0 || awayClubs.length === 0) && (
        <p className="mt-3 text-sm text-zinc-400">
          Daftar klub masih dimuat — tunggu sebentar, atau muat ulang halaman
          bila daftar tak kunjung muncul.
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {report && (
        <div className="mt-6">
          <OpponentScout report={report} homeClub={homeClub} awayClub={awayClub} />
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
