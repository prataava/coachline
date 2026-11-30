// COACHLINE — Database Pemain (Impl-3).
// Pencarian + filter lengkap + sorting atas 7.977 pemain terverifikasi
// musim 2026/27. Semua rating/nilai adalah estimasi game.

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  getClubs,
  getLeagues,
  loadPlayersIndex,
} from "@/lib/data/loader";
import type { Club, League, PlayerSummary, PositionCode } from "@/lib/data/types";
import PlayerCard from "@/components/PlayerCard";
import {
  SORT_OPTIONS,
  filterPlayers,
  sortPlayers,
  type SortKey,
} from "@/lib/data/player-query";

const PAGE_SIZE = 60;
const POSITIONS: { value: PositionCode | ""; label: string }[] = [
  { value: "", label: "Semua posisi" },
  { value: "GK", label: "Kiper (GK)" },
  { value: "DF", label: "Bek (DF)" },
  { value: "MF", label: "Gelandang (MF)" },
  { value: "FW", label: "Penyerang (FW)" },
];

const VALUE_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Semua harga" },
  { value: "1000000", label: "≥ €1 jt" },
  { value: "5000000", label: "≥ €5 jt" },
  { value: "10000000", label: "≥ €10 jt" },
  { value: "20000000", label: "≥ €20 jt" },
];

const selectCls =
  "w-full rounded-lg border border-night-600 bg-night-700 px-3 py-2 text-sm text-white outline-none focus:border-pitch-500";
const inputCls =
  "w-full rounded-lg border border-night-600 bg-night-700 px-3 py-2 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-pitch-500";
const labelCls = "mb-1 block text-xs font-semibold text-zinc-400";

function toNum(v: string): number | undefined {
  if (v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export default function PlayersPage() {
  // Data dimuat lazy (fetch public/data/*.json) — bukan impor statis,
  // supaya database 13,5 MB tidak masuk JS bundle.
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [allClubs, setAllClubs] = useState<Club[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [summaries, leaguesData, clubsData] = await Promise.all([
          loadPlayersIndex(),
          getLeagues(),
          getClubs(),
        ]);
        if (!cancelled) {
          setPlayers(summaries);
          setLeagues(leaguesData);
          setAllClubs(clubsData);
          setLoaded(true);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Gagal memuat database pemain.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const clubsById = useMemo(
    () => new Map(allClubs.map((c) => [c.id, c])),
    [allClubs],
  );

  const [query, setQuery] = useState("");
  const [leagueId, setLeagueId] = useState("");
  const [clubId, setClubId] = useState("");
  const [position, setPosition] = useState<PositionCode | "">("");
  const [minOverall, setMinOverall] = useState("");
  const [maxOverall, setMaxOverall] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [minPotential, setMinPotential] = useState("");
  const [minValue, setMinValue] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("overall");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const clubs = useMemo(
    () =>
      (leagueId ? allClubs.filter((c) => c.leagueId === leagueId) : allClubs)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allClubs, leagueId],
  );

  const results = useMemo(() => {
    if (!loaded) return [];
    const filtered = filterPlayers(players, {
      query,
      leagueId: leagueId || undefined,
      clubId: clubId || undefined,
      position: position || undefined,
      minOverall: toNum(minOverall),
      maxOverall: toNum(maxOverall),
      minAge: toNum(minAge),
      maxAge: toNum(maxAge),
      minPotential: toNum(minPotential),
      minValue: toNum(minValue),
    });
    return sortPlayers(filtered, sortBy);
  }, [loaded, players, query, leagueId, clubId, position, minOverall, maxOverall, minAge, maxAge, minPotential, minValue, sortBy]);

  const shown = results.slice(0, visible);

  function resetFilters() {
    setQuery("");
    setLeagueId("");
    setClubId("");
    setPosition("");
    setMinOverall("");
    setMaxOverall("");
    setMinAge("");
    setMaxAge("");
    setMinPotential("");
    setMinValue("");
    setSortBy("overall");
    setVisible(PAGE_SIZE);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-white">Database Pemain</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {!loaded && !loadError
              ? "Memuat database pemain…"
              : `${players.length.toLocaleString("id-ID")} pemain terverifikasi
            dari ${leagues.length} liga · ${allClubs.length} klub · musim
            2026/27. Rating, atribut, nilai pasar, dan gaji adalah`}{" "}
            <strong className="text-zinc-200">estimasi game</strong>, bukan
            data resmi.
          </p>
        </div>
        <Link
          href="/squad"
          className="rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400"
        >
          Lihat Skuad Saya
        </Link>
      </div>

      {/* Filter */}
      <section className="mt-5 rounded-xl border border-night-600 bg-night-800 p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label className={labelCls} htmlFor="q">Cari nama pemain</label>
            <input
              id="q"
              className={inputCls}
              type="search"
              placeholder="cth. Lamine Yamal, Son Heung-min…"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setVisible(PAGE_SIZE); }}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="league">Liga</label>
            <select
              id="league"
              className={selectCls}
              value={leagueId}
              onChange={(e) => { setLeagueId(e.target.value); setClubId(""); setVisible(PAGE_SIZE); }}
            >
              <option value="">Semua liga</option>
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.country})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="club">Klub</label>
            <select
              id="club"
              className={selectCls}
              value={clubId}
              onChange={(e) => { setClubId(e.target.value); setVisible(PAGE_SIZE); }}
              disabled={clubs.length === 0}
            >
              <option value="">
                {leagueId ? "Semua klub di liga ini" : "Semua klub"}
              </option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="position">Posisi</label>
            <select
              id="position"
              className={selectCls}
              value={position}
              onChange={(e) => { setPosition(e.target.value as PositionCode | ""); setVisible(PAGE_SIZE); }}
            >
              {POSITIONS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Rating (overall)</label>
            <div className="flex items-center gap-2">
              <input className={inputCls} type="number" min={45} max={90} placeholder="Min" value={minOverall} onChange={(e) => { setMinOverall(e.target.value); setVisible(PAGE_SIZE); }} aria-label="Rating minimum" />
              <span className="text-zinc-500">–</span>
              <input className={inputCls} type="number" min={45} max={90} placeholder="Maks" value={maxOverall} onChange={(e) => { setMaxOverall(e.target.value); setVisible(PAGE_SIZE); }} aria-label="Rating maksimum" />
            </div>
          </div>
          <div>
            <label className={labelCls}>Umur</label>
            <div className="flex items-center gap-2">
              <input className={inputCls} type="number" min={15} max={45} placeholder="Min" value={minAge} onChange={(e) => { setMinAge(e.target.value); setVisible(PAGE_SIZE); }} aria-label="Umur minimum" />
              <span className="text-zinc-500">–</span>
              <input className={inputCls} type="number" min={15} max={45} placeholder="Maks" value={maxAge} onChange={(e) => { setMaxAge(e.target.value); setVisible(PAGE_SIZE); }} aria-label="Umur maksimum" />
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Pemain tanpa data umur tidak tampil bila filter umur aktif.
            </p>
          </div>
          <div>
            <label className={labelCls} htmlFor="potential">Potensi minimum</label>
            <input id="potential" className={inputCls} type="number" min={45} max={94} placeholder="cth. 75" value={minPotential} onChange={(e) => { setMinPotential(e.target.value); setVisible(PAGE_SIZE); }} />
          </div>
          <div>
            <label className={labelCls} htmlFor="value">Harga pasar minimum</label>
            <select id="value" className={selectCls} value={minValue} onChange={(e) => { setMinValue(e.target.value); setVisible(PAGE_SIZE); }}>
              {VALUE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="sort">Urutkan</label>
            <select id="sort" className={selectCls} value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={resetFilters}
              className="w-full rounded-lg border border-night-600 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-night-700"
            >
              Reset Semua Filter
            </button>
          </div>
        </div>
      </section>

      {/* Hasil */}
      {loadError && (
        <div className="mt-5 rounded-xl border border-red-400/40 bg-red-500/10 p-5" role="alert">
          <p className="font-bold text-red-300">Database pemain gagal dimuat.</p>
          <p className="mt-1 text-sm text-zinc-300">{loadError}</p>
        </div>
      )}

      {!loaded && !loadError && (
        <div className="mt-5 rounded-xl border border-night-600 bg-night-800 p-8 text-center">
          <p className="text-lg font-bold text-white">Memuat database pemain…</p>
          <p className="mt-2 text-sm text-zinc-400">
            Daftar pemain dari 13 liga sedang dimuat dari server.
          </p>
        </div>
      )}

      {loaded && (
        <p className="mt-5 text-sm text-zinc-300" role="status">
          Menampilkan <strong className="text-white">{shown.length.toLocaleString("id-ID")}</strong> dari{" "}
          <strong className="text-white">{results.length.toLocaleString("id-ID")}</strong> pemain yang cocok.
        </p>
      )}

      {loaded && results.length === 0 ? (
        <div className="mt-4 rounded-xl border border-night-600 bg-night-800 p-8 text-center">
          <p className="text-lg font-bold text-white">Tidak ada pemain yang cocok</p>
          <p className="mt-2 text-sm text-zinc-400">
            Coba longgarkan filter — hapus batas rating/umur, pilih liga lain,
            atau periksa ejaan nama. Database ini hanya berisi pemain
            terverifikasi musim 2026/27; pemain di luar 13 liga yang ada belum
            masuk dan tidak ditampilkan sebagai data karangan.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400"
          >
            Reset Semua Filter
          </button>
        </div>
      ) : loaded ? (
        <>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => (
              <PlayerCard
                key={p.id}
                player={p}
                club={p.clubId ? clubsById.get(p.clubId) : undefined}
              />
            ))}
          </div>
          {visible < results.length && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                className="rounded-lg border border-pitch-500 px-6 py-2.5 text-sm font-bold text-pitch-300 transition hover:bg-pitch-500/10"
              >
                Tampilkan {Math.min(PAGE_SIZE, results.length - visible)} Pemain Lagi
              </button>
            </div>
          )}
        </>
      ) : null}
    </main>
  );
}
