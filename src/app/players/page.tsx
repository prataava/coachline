// COACHLINE — Database Pemain (Wave B2-E, FM VIDEO REBUILD).
// Pencarian + filter lengkap + sorting atas seluruh pemain terverifikasi
// musim 2026/27. Semua filter memakai komponen UI game (GameSelect /
// GameTabs) — tanpa <select> / <input type="number"> bawaan browser.
// Logika filter/sort (filterPlayers, sortPlayers) TIDAK berubah.
"use client";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import "@/components/game/b2/b2.css";
import "@/app/squad/squad.css";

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
import { GameButton, GameSelect, GameTabs } from "@/components/game/ui-kit";
import { ClubCrest } from "@/components/game/identity";
import { clubPalette } from "@/components/game/identity/club-palette";

const PAGE_SIZE = 60;

const POSITION_OPTIONS = [
  { value: "", label: "Semua posisi" },
  { value: "GK", label: "Kiper (GK)" },
  { value: "DF", label: "Bek (DF)" },
  { value: "MF", label: "Gelandang (MF)" },
  { value: "FW", label: "Penyerang (FW)" },
];

const VALUE_OPTIONS = [
  { value: "", label: "Semua harga" },
  { value: "1000000", label: "≥ €1 jt" },
  { value: "5000000", label: "≥ €5 jt" },
  { value: "10000000", label: "≥ €10 jt" },
  { value: "20000000", label: "≥ €20 jt" },
];

const RATING_OPTIONS = [
  { value: "", label: "Semua rating" },
  { value: "60", label: "≥ 60" },
  { value: "65", label: "≥ 65" },
  { value: "70", label: "≥ 70" },
  { value: "75", label: "≥ 75" },
  { value: "80", label: "≥ 80" },
];

const POTENTIAL_OPTIONS = [
  { value: "", label: "Semua potensi" },
  { value: "65", label: "≥ 65" },
  { value: "70", label: "≥ 70" },
  { value: "75", label: "≥ 75" },
  { value: "80", label: "≥ 80" },
  { value: "85", label: "≥ 85" },
];

const AGE_OPTIONS = [
  { value: "", label: "Semua umur" },
  { value: "u21", label: "≤ 21 tahun" },
  { value: "22-25", label: "22–25 tahun" },
  { value: "26-30", label: "26–30 tahun" },
  { value: "31+", label: "≥ 31 tahun" },
];

function ageRange(v: string): { min?: number; max?: number } {
  if (v === "u21") return { max: 21 };
  if (v === "22-25") return { min: 22, max: 25 };
  if (v === "26-30") return { min: 26, max: 30 };
  if (v === "31+") return { min: 31 };
  return {};
}

function toNum(v: string): number | undefined {
  if (v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function PlayersPageInner() {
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
  // Debounce pencarian 200 ms: re-filter/re-sort seluruh pemain baru jalan
  // setelah pengguna berhenti mengetik (input tetap responsif).
  const [debouncedQuery, setDebouncedQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 200);
    return () => clearTimeout(t);
  }, [query]);
  const [leagueId, setLeagueId] = useState("");
  const [clubId, setClubId] = useState("");
  const [position, setPosition] = useState<PositionCode | "">("");
  const [minOverall, setMinOverall] = useState("");
  const [minPotential, setMinPotential] = useState("");
  const [ageBand, setAgeBand] = useState("");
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

  const leagueOptions = useMemo(
    () => [
      { value: "", label: "Semua liga" },
      ...leagues.map((l) => ({ value: l.id, label: `${l.name} (${l.country})` })),
    ],
    [leagues],
  );
  const clubOptions = useMemo(
    () => [
      { value: "", label: leagueId ? "Semua klub di liga ini" : "Semua klub" },
      ...clubs.map((c) => ({ value: c.id, label: c.name })),
    ],
    [clubs, leagueId],
  );

  const results = useMemo(() => {
    if (!loaded) return [];
    const age = ageRange(ageBand);
    const filtered = filterPlayers(players, {
      query: debouncedQuery,
      leagueId: leagueId || undefined,
      clubId: clubId || undefined,
      position: position || undefined,
      minOverall: toNum(minOverall),
      minAge: age.min,
      maxAge: age.max,
      minPotential: toNum(minPotential),
      minValue: toNum(minValue),
    });
    return sortPlayers(filtered, sortBy);
  }, [loaded, players, debouncedQuery, leagueId, clubId, position, minOverall, ageBand, minPotential, minValue, sortBy]);

  const shown = results.slice(0, visible);

  function resetFilters() {
    setQuery("");
    setDebouncedQuery("");
    setLeagueId("");
    setClubId("");
    setPosition("");
    setMinOverall("");
    setMinPotential("");
    setAgeBand("");
    setMinValue("");
    setSortBy("overall");
    setVisible(PAGE_SIZE);
  }

  const selectedClub = clubId ? clubsById.get(clubId) : undefined;
  const selectedClubPal = selectedClub ? clubPalette(selectedClub.name) : null;

  return (
    <main className="cl-legacy-page b2-wrap cl-squad-page">
      {/* Header kaca — hitungan ASLI dari database yang dimuat (bukan angka hardcode). */}
      <div className="cl-glass cl-squad-header cl-anim-enter">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="b2-eyebrow">
              {loaded
                ? `Database · ${players.length.toLocaleString("id-ID")} Pemain · ${leagues.length} Liga`
                : "Database Pemain"}
            </p>
            <h1 className="b2-title">Database Pemain</h1>
            <p className="b2-sub">
              {!loaded && !loadError
                ? "Memuat database pemain…"
                : `${players.length.toLocaleString("id-ID")} pemain terverifikasi dari ${leagues.length} liga · ${allClubs.length} klub · musim 2026/27. Rating, atribut, nilai pasar, dan gaji adalah`}{" "}
              <strong className="text-[var(--cl-text)]">estimasi game</strong>, bukan data resmi.
            </p>
          </div>
          <Link href="/squad" className="cl-btn-primary">
            Lihat Skuad Saya
          </Link>
        </div>
      </div>

      {/* Filter — komponen UI game */}
      <section className="cl-glass cl-anim-enter mt-5 p-4">
        <div className="b2-filters">
          <div className="b2-search">
            <label htmlFor="q" className="mb-1 block text-xs font-bold text-[var(--cl-text-2)]">
              Cari nama pemain
            </label>
            <input
              id="q"
              type="search"
              placeholder="cth. Lamine Yamal, Son Heung-min…"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setVisible(PAGE_SIZE); }}
            />
          </div>
          <GameSelect
            label="Liga"
            options={leagueOptions}
            value={leagueId}
            onChange={(v) => { setLeagueId(v); setClubId(""); setVisible(PAGE_SIZE); }}
          />
          <GameSelect
            label="Klub"
            options={clubOptions}
            value={clubId}
            onChange={(v) => { setClubId(v); setVisible(PAGE_SIZE); }}
            disabled={clubs.length === 0}
          />
          <GameSelect
            label="Posisi"
            options={POSITION_OPTIONS}
            value={position}
            onChange={(v) => { setPosition(v as PositionCode | ""); setVisible(PAGE_SIZE); }}
          />
          <GameSelect
            label="Rating minimum"
            options={RATING_OPTIONS}
            value={minOverall}
            onChange={(v) => { setMinOverall(v); setVisible(PAGE_SIZE); }}
          />
          <GameSelect
            label="Potensi minimum"
            options={POTENTIAL_OPTIONS}
            value={minPotential}
            onChange={(v) => { setMinPotential(v); setVisible(PAGE_SIZE); }}
          />
          <GameSelect
            label="Umur"
            options={AGE_OPTIONS}
            value={ageBand}
            onChange={(v) => { setAgeBand(v); setVisible(PAGE_SIZE); }}
          />
          <GameSelect
            label="Harga pasar minimum"
            options={VALUE_OPTIONS}
            value={minValue}
            onChange={(v) => { setMinValue(v); setVisible(PAGE_SIZE); }}
          />
          <GameSelect
            label="Urutkan"
            options={SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            value={sortBy}
            onChange={(v) => setSortBy(v as SortKey)}
          />
          <GameButton variant="ghost" onClick={resetFilters}>
            Reset Semua Filter
          </GameButton>
        </div>
        <p className="mt-3 text-[11px] text-[var(--cl-text-3)]">
          Pemain tanpa data umur tidak tampil bila filter umur aktif.
        </p>
        {selectedClub && selectedClubPal && (
          <p className="mt-3 flex items-center gap-2 text-sm text-[var(--cl-text-2)]">
            <ClubCrest
              name={selectedClub.name}
              primary={selectedClubPal.primary}
              secondary={selectedClubPal.secondary}
              shape={selectedClubPal.shape}
              pattern={selectedClubPal.pattern}
              size={28}
            />
            Klub terpilih: <strong className="text-white">{selectedClub.name}</strong> — {selectedClub.stadium}
          </p>
        )}
      </section>

      {loadError && (
        <div className="mt-5 rounded-xl border border-red-400/40 bg-red-500/10 p-5" role="alert">
          <p className="font-bold text-red-300">Database pemain gagal dimuat.</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">{loadError}</p>
        </div>
      )}

      {!loaded && !loadError && (
        <div className="cl-glass cl-anim-enter mt-5 p-8 text-center">
          <p className="text-lg font-bold text-white">Memuat database pemain…</p>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Daftar pemain musim 2026/27 sedang dimuat dari server.
          </p>
        </div>
      )}

      {loaded && (
        <p className="mt-5 text-sm text-[var(--cl-text-2)]" role="status">
          Menampilkan <strong className="text-white">{shown.length.toLocaleString("id-ID")}</strong> dari{" "}
          <strong className="text-white">{results.length.toLocaleString("id-ID")}</strong> pemain yang cocok.
        </p>
      )}

      {loaded && results.length === 0 ? (
        <div className="cl-glass cl-anim-enter mt-4 p-8 text-center">
          <p className="text-lg font-bold text-white">Tidak ada pemain yang cocok</p>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Coba longgarkan filter — hapus batas rating/umur, pilih liga lain, atau periksa ejaan nama. Database ini hanya berisi pemain terverifikasi musim 2026/27; pemain di luar {leagues.length} liga yang ada belum masuk dan tidak ditampilkan sebagai data karangan.
          </p>
          <GameButton variant="primary" onClick={resetFilters} className="mt-4">
            Reset Semua Filter
          </GameButton>
        </div>
      ) : loaded ? (
        <>
          {/* Grid kartu — kolom eksplisit minmax(0,1fr) + .cl-players-grid:
              perbaikan D6: kartu tidak lagi meregang melewati viewport
              (akar: kolom implisit `auto` = max-content) dan nama pemain
              tidak lagi terpotong satu baris (lihat squad.css). */}
          <div className="cl-players-grid cl-stagger mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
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
              <GameButton
                variant="ghost"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
              >
                Tampilkan {Math.min(PAGE_SIZE, results.length - visible)} Pemain Lagi
              </GameButton>
            </div>
          )}
        </>
      ) : null}
    </main>
  );
}

export default function PlayersPage() {
  return (
    <GameLegacyWrapper title="Database Pemain">
      <PlayersPageInner />
    </GameLegacyWrapper>
  );
}
