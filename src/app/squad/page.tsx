// COACHLINE — Skuad (ROMBAK TOTAL, Agen S).
// Manajemen Skuad ala konsep kaca: header kaca (judul + cari/filter +
// anggaran sisa ASLI dari karier game) + tab Skuad / Kedalaman /
// Cadangan + tabel padat kaca (Pemain/Posisi/Umur/Rating/Gol/Assist/
// Nilai/Kondisi) + bilah ringkasan bawah (rata-rata umur/rating,
// formasi aktif, Rekrut, Simulasi). Kedalaman = Squad Depth yang
// disusun dari data skuad yang ada (overall + status XI/cadangan) —
// bukan dataset kedalaman terpisah, dan tidak ada data yang dikarang.
// Gol/Assist = statistik musim karier (playerSeasonStats); "—" bila
// belum ada laga yang dimainkan. Semua angka rating/nilai = estimasi
// game. Logika simpan lineup/cadangan ke career store TIDAK berubah.
"use client";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import "@/components/game/b2/b2.css";
import "./squad.css";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getClub, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import { loadCareer, saveCareer } from "@/lib/store/career-store";
import { loadActiveGameCareer, saveGameCareer } from "@/lib/game/career-store";
import { gameCareerToLegacyCareer } from "@/lib/game/game-career-legacy";
import { loadTrainingState } from "@/lib/game/training-store";
import type { CareerState, Club, Player, PlayerDevelopmentState, PositionCode } from "@/lib/data/types";
import PlayerAvatar from "@/components/PlayerAvatar";
import {
  ATTRIBUTE_LABELS,
  POSITION_LABELS,
  effectiveAttributes,
  effectiveCondition,
  formatAge,
  formatEuro,
} from "@/lib/data/player-query";
import {
  FORMATIONS,
  getRole,
  tacticSlots,
} from "@/lib/engine/tactical-engine";
import {
  POSITION_BADGE_COLORS,
  deriveForm,
  playerStatus,
  suggestXI,
} from "@/lib/game/squad-pick";
import { GameButton, GameSelect, StatBar } from "@/components/game/ui-kit";
import { ClubCrest, FlagChip } from "@/components/game/identity";
import { clubPalette } from "@/components/game/identity/club-palette";
import { nationalityCode } from "@/components/game/identity/nationality";
import { joinWithSeparator } from "@/lib/game/format";

type LineupDraft = Record<number, string | null>;

/** Kapten yang ditunjuk — disimpan per klub (dipakai juga profil pemain).
 * CareerState/CareerGame tidak punya field kapten, jadi disimpan di key
 * ini (bukan fitur baru: hanya cara menunjuk kapten yang selama ini
 * disarankan tanpa tombol). */
const CAPTAIN_KEY = "coachline:captain";

interface AppointedCaptain {
  clubId: string;
  playerId: string;
  playerName: string;
  appointedAt: string;
}

function loadAppointedCaptain(): AppointedCaptain | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CAPTAIN_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as AppointedCaptain).clubId === "string" &&
      typeof (parsed as AppointedCaptain).playerId === "string"
    ) {
      return parsed as AppointedCaptain;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Satukan perkembangan pemain dari dua sistem latihan (Batch 7):
 * legacy `career.playerDevelopment` (halaman /training) + game
 * `coachline:game:training:states` (TrainingScreen). Gain atribut
 * dijumlahkan (sesi di kedua sistem berbeda — tidak double-count);
 * kondisi (fitness/moral/ketajaman) memakai sistem game bila ada,
 * cedera memakai yang terlama.
 */
function mergePlayerDev(
  legacyDev: PlayerDevelopmentState | undefined,
  gameDev: PlayerDevelopmentState | undefined,
): PlayerDevelopmentState | undefined {
  if (!legacyDev) return gameDev;
  if (!gameDev) return legacyDev;
  const attributeGains = { ...(legacyDev.attributeGains ?? {}) };
  for (const [key, gain] of Object.entries(gameDev.attributeGains ?? {})) {
    const attr = key as keyof typeof attributeGains;
    attributeGains[attr] =
      Math.round(((attributeGains[attr] ?? 0) + (gain ?? 0)) * 100) / 100;
  }
  return {
    fitness: gameDev.fitness,
    morale: gameDev.morale,
    sharpness: gameDev.sharpness,
    fatigue: gameDev.fatigue ?? legacyDev.fatigue,
    injuryWeeksLeft: Math.max(
      legacyDev.injuryWeeksLeft ?? 0,
      gameDev.injuryWeeksLeft ?? 0,
    ),
    attributeGains,
  };
}

function emptyLineup(): LineupDraft {
  const l: LineupDraft = {};
  for (let i = 0; i < 11; i++) l[i] = null;
  return l;
}

const POSITION_OPTIONS = [
  { value: "", label: "Semua posisi" },
  { value: "GK", label: "Kiper (GK)" },
  { value: "DF", label: "Bek (DF)" },
  { value: "MF", label: "Gelandang (MF)" },
  { value: "FW", label: "Penyerang (FW)" },
];

const SORT_OPTIONS = [
  { value: "overall", label: "Overall tertinggi" },
  { value: "potential", label: "Potensi tertinggi" },
  { value: "name", label: "Nama (A–Z)" },
  { value: "condition", label: "Kondisi terbaik" },
  { value: "form", label: "Forma terbaik" },
  { value: "value", label: "Nilai tertinggi" },
];

/** Kelompok kedalaman (Squad Depth) — urutan FM: kiper, bek, gelandang, penyerang. */
const DEPTH_GROUPS: { code: PositionCode; label: string }[] = [
  { code: "GK", label: "Kiper" },
  { code: "DF", label: "Bek" },
  { code: "MF", label: "Gelandang" },
  { code: "FW", label: "Penyerang" },
];

function toneFor(value: number): "good" | "warn" | "bad" {
  if (value >= 70) return "good";
  if (value >= 45) return "warn";
  return "bad";
}

interface SquadTabDef {
  id: string;
  label: string;
  badge?: number;
}

/** Tabstrip kaca (.cl-tabstrip, kontrak brief) — tab aktif mendapat
 * aria-selected + data-active + .cl-tabstrip-active supaya cocok
 * dengan definisi kelas di game-shell.css maupun legacy-glass.css. */
function SquadTabs({
  tabs,
  active,
  onChange,
  testId,
  label,
}: {
  tabs: SquadTabDef[];
  active: string;
  onChange: (id: string) => void;
  testId?: string;
  label: string;
}) {
  return (
    <div className="cl-tabstrip" role="tablist" aria-label={label} data-testid={testId}>
      {tabs.map((t) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-pressed={isActive}
            data-active={isActive}
            className={isActive ? "cl-tabstrip-active" : undefined}
            data-testid={testId ? `${testId}-${t.id}` : undefined}
            onClick={() => onChange(t.id)}
          >
            {t.label}
            {t.badge !== undefined && t.badge > 0 ? (
              <span className="cl-tab-badge" aria-label={`${t.badge} pemain`}>
                {t.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function SquadPageInner() {
  const [career, setCareer] = useState<CareerState | null>(null);
  const [mounted, setMounted] = useState(false);
  const [lineup, setLineup] = useState<LineupDraft>(() => emptyLineup());
  const [bench, setBench] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  /** Tab utama ala konsep: Skuad (tabel) / Kedalaman (XI + depth) / Cadangan. */
  const [mainTab, setMainTab] = useState("skuad");
  const [statusTab, setStatusTab] = useState("all");
  const [railTab, setRailTab] = useState("dynamics");
  const [squadFilter, setSquadFilter] = useState<PositionCode | "">("");
  const [squadQuery, setSquadQuery] = useState("");
  const [sortBy, setSortBy] = useState("overall");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [club, setClub] = useState<Club | undefined>(undefined);
  const [leagueName, setLeagueName] = useState<string | null>(null);
  const [squad, setSquad] = useState<Player[]>([]);
  const [squadLoading, setSquadLoading] = useState(false);
  const [suggestionApplied, setSuggestionApplied] = useState(false);
  /** Karier turunan karier game (FIX-4): tidak ada karier klasik. */
  const [derivedFromGame, setDerivedFromGame] = useState(false);
  /** Kapten yang ditunjuk (Batch 7) — dibaca dari CAPTAIN_KEY. */
  const [captain, setCaptain] = useState<AppointedCaptain | null>(null);
  /** Anggaran transfer tersisa ASLI dari karier game aktif (bila ada). */
  const [budget, setBudget] = useState<number | null>(null);

  useEffect(() => {
    // FIX-4 (V2 §7): karier game tanpa karier klasik tidak lagi
    // menemui jalan buntu — skuad dimuat dari karier game aktif.
    const legacy = loadCareer();
    const activeGame = loadActiveGameCareer();
    const c = legacy ?? gameCareerToLegacyCareer(activeGame);
    setCareer(c);
    setDerivedFromGame(legacy === null && c !== null);
    setCaptain(loadAppointedCaptain());
    if (c) {
      setLineup(c.lineup);
      setBench(c.bench);
      if (activeGame && activeGame.clubId === c.contract.clubId) {
        setBudget(activeGame.transferBudget);
      }
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!career) return;
    let cancelled = false;
    setSquadLoading(true);
    (async () => {
      try {
        const [foundClub, players, leaguesData] = await Promise.all([
          getClub(career.contract.clubId),
          getPlayersByClub(career.contract.clubId),
          getLeagues(),
        ]);
        if (!cancelled) {
          setClub(foundClub);
          setSquad(players);
          const league = leaguesData.find((l) => l.id === foundClub?.leagueId);
          setLeagueName(league?.name ?? null);
        }
      } catch {
        if (!cancelled) {
          setClub(undefined);
          setSquad([]);
          setLeagueName(null);
          setNotice(
            "Data skuad gagal dimuat — periksa koneksi lalu muat ulang halaman.",
          );
        }
      } finally {
        if (!cancelled) setSquadLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [career]);

  const squadById = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);

  const activeTactic = useMemo(
    () =>
      career?.tactics.find((t) => t.id === career.activeTacticId) ??
      career?.tactics[0],
    [career],
  );
  const formation = useMemo(() => {
    if (!activeTactic) return FORMATIONS[0];
    const found = FORMATIONS.find((f) => f.id === activeTactic.formationId);
    return found ?? FORMATIONS[0];
  }, [activeTactic]);
  const slots = useMemo(
    () => (activeTactic ? tacticSlots(activeTactic) : FORMATIONS[0].slots),
    [activeTactic],
  );

  // Batch 7: perkembangan pemain dibaca dari DUA sistem latihan —
  // legacy career.playerDevelopment (/training) + game training states
  // (TrainingScreen /game/training) — supaya gain latihan terlihat di
  // skuad apa pun sistem yang dipakai.
  const devById = useMemo(() => {
    const legacyDev = career?.playerDevelopment ?? {};
    let gameDev: Record<string, PlayerDevelopmentState> = {};
    try {
      gameDev =
        loadTrainingState(career?.contract.clubId ?? "")?.dev ?? {};
    } catch {
      gameDev = {};
    }
    if (Object.keys(gameDev).length === 0) return legacyDev;
    const merged: Record<string, PlayerDevelopmentState> = { ...legacyDev };
    for (const [pid, g] of Object.entries(gameDev)) {
      const next = mergePlayerDev(legacyDev[pid], g);
      if (next) merged[pid] = next;
    }
    return merged;
  }, [career]);

  // XI Saran — peran + atribut kunci + kondisi (bukan overall buta).
  const suggestion = useMemo(
    () =>
      squad.length > 0
        ? suggestXI(squad, slots, devById)
        : null,
    [squad, slots, devById],
  );

  const isDirty = useMemo(() => {
    if (!career) return false;
    if (JSON.stringify(lineup) !== JSON.stringify(career.lineup)) return true;
    return JSON.stringify([...bench].sort()) !== JSON.stringify([...career.bench].sort());
  }, [career, lineup, bench]);

  if (!mounted) {
    return (
      <main className="cl-legacy-page b2-wrap cl-squad-page">
        <p className="b2-eyebrow">Skuad</p>
        <h1 className="b2-title mt-2">Memuat Skuad…</h1>
        <p className="b2-sub">Memuat data karier dan skuad klub Anda.</p>
      </main>
    );
  }

  if (!career) {
    return (
      <main className="cl-legacy-page b2-wrap cl-squad-page">
        <p className="b2-eyebrow">Skuad</p>
        <h1 className="b2-title mt-2">Belum Ada Karier</h1>
        <p className="b2-sub">
          Anda belum memulai karier sebagai pelatih, jadi belum ada skuad yang
          bisa dikelola. Skuad muncul setelah Anda membuat pelatih dan
          menandatangani kontrak dengan sebuah klub.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/creator" className="cl-btn-primary">
            Buat Pelatih &amp; Mulai Karier
          </Link>
          <Link href="/players" className="cl-btn-ghost">
            Jelajahi Database Pemain
          </Link>
        </div>
      </main>
    );
  }

  const starters = Object.values(lineup).filter((id): id is string => id !== null);
  const starterSet = new Set(starters);
  const benchSet = new Set(bench);
  const avgOverall =
    starters.length > 0
      ? Math.round(
          starters.reduce((sum, id) => sum + (squadById.get(id)?.overall ?? 0), 0) /
            starters.length,
        )
      : 0;
  const lowFitness = starters.filter((id) => {
    const p = squadById.get(id);
    if (!p) return false;
    return effectiveCondition(p, devById[id]).fitness < 60;
  }).length;
  const injuredCount = squad.filter(
    (p) => (devById[p.id]?.injuryWeeksLeft ?? 0) > 0,
  ).length;

  // Ringkasan skuad (bilah bawah ala konsep) — dari data skuad asli.
  const agedPlayers = squad.filter((p) => p.age !== null);
  const avgAge =
    agedPlayers.length > 0
      ? agedPlayers.reduce((sum, p) => sum + (p.age ?? 0), 0) / agedPlayers.length
      : null;
  const avgOverallSquad =
    squad.length > 0
      ? Math.round(squad.reduce((sum, p) => sum + p.overall, 0) / squad.length)
      : 0;
  /** Statistik musim karier per pemain (gol/assist laga yang dimainkan). */
  const seasonStats = career.playerSeasonStats ?? {};

  const filteredSquad = squad
    .filter((p) => {
      if (squadFilter && p.position !== squadFilter) return false;
      if (squadQuery.trim() && !p.name.toLowerCase().includes(squadQuery.trim().toLowerCase())) return false;
      if (statusTab === "starter" && !starterSet.has(p.id)) return false;
      if (statusTab === "bench" && !benchSet.has(p.id)) return false;
      if (statusTab === "unused" && (starterSet.has(p.id) || benchSet.has(p.id))) return false;
      if (statusTab === "injured" && (devById[p.id]?.injuryWeeksLeft ?? 0) <= 0) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "potential") return b.potential - a.potential;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "value") return b.marketValue - a.marketValue;
      if (sortBy === "condition") {
        const ca = effectiveCondition(a, devById[a.id]);
        const cb = effectiveCondition(b, devById[b.id]);
        return cb.fitness + cb.sharpness + cb.morale - (ca.fitness + ca.sharpness + ca.morale);
      }
      if (sortBy === "form") return deriveForm(b, devById[b.id]) - deriveForm(a, devById[a.id]);
      return b.overall - a.overall;
    });

  // Kedalaman: kelompok per posisi, urut overall tertinggi — disusun
  // dari skuad yang ada (bukan dataset kedalaman terpisah).
  const depthGroups = DEPTH_GROUPS.map((g) => ({
    ...g,
    players: squad
      .filter((p) => p.position === g.code)
      .slice()
      .sort((a, b) => b.overall - a.overall),
  }));

  const selectedPlayer = selectedPlayerId ? squadById.get(selectedPlayerId) : undefined;
  const selectedDev = selectedPlayer ? devById[selectedPlayer.id] : undefined;
  const selectedAttrs = selectedPlayer ? effectiveAttributes(selectedPlayer, selectedDev) : null;
  const selectedCondition = selectedPlayer ? effectiveCondition(selectedPlayer, selectedDev) : null;
  const selectedGains = selectedDev?.attributeGains ?? {};
  const selectedStatus = selectedPlayer ? playerStatus(selectedPlayer, selectedDev) : null;

  // --- Tile rel kanan: Dinamika / Kapten / Medis (data nyata) ---
  const moraleSorted = [...squad].sort(
    (a, b) =>
      effectiveCondition(b, devById[b.id]).morale -
      effectiveCondition(a, devById[a.id]).morale,
  );
  const avgMorale =
    squad.length > 0
      ? Math.round(
          squad.reduce((s, p) => s + effectiveCondition(p, devById[p.id]).morale, 0) /
            squad.length,
        )
      : 0;
  const captains = [...squad]
    .map((p) => ({ p, leadership: p.attributes.leadership ?? 50 }))
    .sort((a, b) => b.leadership - a.leadership)
    .slice(0, 3);
  const injuredPlayers = squad.filter((p) => (devById[p.id]?.injuryWeeksLeft ?? 0) > 0);
  const tiredPlayers = squad.filter((p) => {
    const fatigue = devById[p.id]?.fatigue ?? Math.max(0, 100 - p.fitness);
    return fatigue > 75 && (devById[p.id]?.injuryWeeksLeft ?? 0) <= 0;
  });

  function assignToSlot(slotIndex: number, playerId: string) {
    const next: LineupDraft = { ...lineup };
    for (const key of Object.keys(next)) {
      if (next[Number(key)] === playerId) next[Number(key)] = null;
    }
    next[slotIndex] = playerId;
    setLineup(next);
    setBench((b) => b.filter((id) => id !== playerId));
    setNotice(null);
    setSavedAt(null);
  }

  function removeFromSlot(slotIndex: number) {
    const next = { ...lineup, [slotIndex]: null };
    setLineup(next);
    setSavedAt(null);
  }

  function toggleBench(playerId: string) {
    if (starterSet.has(playerId)) return;
    setBench((b) =>
      b.includes(playerId) ? b.filter((id) => id !== playerId) : [...b, playerId],
    );
    setSavedAt(null);
  }

  function autoFill() {
    if (!suggestion) return;
    const next: LineupDraft = emptyLineup();
    const used = new Set<string>();
    for (const pick of suggestion.picks) {
      next[pick.slotIndex] = pick.player.id;
      used.add(pick.player.id);
    }
    setLineup(next);
    setBench((b) => b.filter((id) => !used.has(id)));
    setSuggestionApplied(true);
    setNotice(
      "XI Saran diterapkan: tiap slot diisi pemain yang paling cocok perannya (atribut kunci + kondisi + ketersediaan), bukan sekadar overall tertinggi. Periksa lalu simpan.",
    );
    setSavedAt(null);
  }

  function applySuggestion() {
    autoFill();
    setMainTab("kedalaman");
  }

  function save() {
    if (!career) return;
    const updated: CareerState = { ...career, lineup: { ...lineup }, bench: [...bench] };
    // Batch 1 ROOT: tulis ke GAME dulu (sumber kebenaran). Write-back
    // legacy hanya bila karier legacy ASLI ada (bukan turunan game) —
    // dan diberi label eksplisit di notice. Karier turunan game TIDAK
    // lagi membuat key legacy diam-diam.
    let gameSaved = false;
    const activeGame = loadActiveGameCareer();
    if (activeGame && activeGame.clubId === career.contract.clubId) {
      try {
        saveGameCareer({
          ...activeGame,
          lineup: { ...lineup },
          bench: [...bench],
        });
        gameSaved = true;
      } catch {
        gameSaved = false;
      }
    }
    if (!derivedFromGame) {
      saveCareer(updated);
      // saveCareer menelan error kuota — verifikasi dengan membaca kembali.
      let legacyOk = true;
      try {
        const back = loadCareer();
        legacyOk =
          !!back &&
          JSON.stringify(back.lineup) === JSON.stringify(lineup) &&
          JSON.stringify([...back.bench].sort()) ===
            JSON.stringify([...bench].sort());
      } catch {
        legacyOk = false;
      }
      setNotice(
        gameSaved
          ? "Lineup disimpan ke karier game + karier lama (write-back legacy)."
          : legacyOk
            ? "Lineup disimpan ke karier lama."
            : "Gagal menyimpan lineup — penyimpanan perangkat penuh? Perubahan hanya ada di layar ini.",
      );
    } else {
      setNotice(
        gameSaved
          ? "Lineup disimpan ke karier game."
          : "Karier game tidak aktif — lineup hanya tersimpan di halaman ini.",
      );
    }
    setCareer(updated);
    setSavedAt(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  }

  function resetDraft() {
    if (!career) return;
    setLineup({ ...career.lineup });
    setBench([...career.bench]);
    setSelectedSlot(null);
    setNotice(null);
    setSavedAt(null);
  }

  const slotPlayer = (i: number) =>
    lineup[i] ? squadById.get(lineup[i] as string) : undefined;

  const crest = club ? clubPalette(club.name) : null;

  return (
    <main className="cl-legacy-page b2-wrap cl-squad-page">
      {/* Header kaca ala konsep */}
      <header className="cl-glass cl-squad-header cl-anim-enter">
        <div className="cl-squad-headrow">
          <div className="cl-squad-titleblock">
            {club && crest && (
              <ClubCrest
                name={club.name}
                primary={crest.primary}
                secondary={crest.secondary}
                shape={crest.shape}
                pattern={crest.pattern}
                size={56}
              />
            )}
            <div>
              <p className="b2-eyebrow">Manajemen Skuad</p>
              <h1 className="b2-title">Skuad — {club?.name ?? "Klub tidak ditemukan"}</h1>
              <p className="b2-sub">
                {club
                  ? joinWithSeparator(
                      " · ",
                      `Musim ${career.season}`,
                      ...(leagueName ? [leagueName] : []),
                      `Skuad: ${squad.length} pemain`,
                      formation.name,
                      `Taktik aktif: ${activeTactic?.name ?? "—"}`,
                      `Minggu ${career.week}`,
                    )
                  : "Klub di kontrak Anda tidak ditemukan di database. Pilih klub lain lewat menu Karier."}
                {activeTactic?.customSlots && " · Formasi kustom"}
              </p>
            </div>
          </div>
          <div className="cl-squad-budget" title={budget === null ? "Anggaran transfer hanya tersedia bila ada karier game aktif untuk klub ini" : "Anggaran transfer tersisa di karier game aktif"}>
            <span className="cl-squad-budget-label">Anggaran Sisa</span>
            <span className="cl-squad-budget-value">{budget === null ? "—" : formatEuro(budget)}</span>
          </div>
          <div className="cl-squad-actions">
            <GameButton variant="ghost" onClick={autoFill} disabled={squad.length === 0}>
              Isi Otomatis (XI Saran)
            </GameButton>
            <GameButton variant="ghost" onClick={resetDraft} disabled={!isDirty}>
              Batalkan Perubahan
            </GameButton>
            <GameButton variant="primary" onClick={save} disabled={!isDirty}>
              Simpan Lineup &amp; Cadangan
            </GameButton>
          </div>
        </div>
        <div className="cl-squad-headfilters">
          <div className="b2-search">
            <label htmlFor="squad-search" className="mb-1 block text-xs font-bold text-[var(--cl-text-2)]">
              Cari Pemain
            </label>
            <input
              id="squad-search"
              type="search"
              placeholder="Cari nama pemain…"
              value={squadQuery}
              onChange={(e) => setSquadQuery(e.target.value)}
            />
          </div>
          <GameSelect
            label="Filter Posisi"
            options={POSITION_OPTIONS}
            value={squadFilter}
            onChange={(v) => setSquadFilter(v as PositionCode | "")}
          />
        </div>
      </header>

      {derivedFromGame && (
        <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200" role="note">
          Skuad dimuat dari karier game aktif — kamu belum punya karier
          klasik. Lineup &amp; cadangan yang kamu simpan di sini langsung
          tersimpan ke karier game dan dipakai di laga.
        </p>
      )}
      {savedAt && (
        <p className="mt-3 rounded-lg bg-pitch-500/15 px-4 py-2 text-sm font-semibold text-[var(--cl-pitch-bright)]" role="status">
          Lineup &amp; cadangan tersimpan pukul {savedAt}.
        </p>
      )}
      {notice && (
        <p className="mt-3 rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-200" role="status">
          {notice}
        </p>
      )}
      {isDirty && (
        <p className="mt-3 text-sm text-amber-300">
          Ada perubahan yang belum disimpan. Klik “Simpan Lineup &amp; Cadangan” agar tersimpan di karier Anda.
        </p>
      )}

      {squadLoading ? (
        <div className="cl-glass cl-anim-enter mt-5 p-8 text-center">
          <p className="text-lg font-bold text-white">Memuat skuad…</p>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Data pemain {club?.name ?? "klub Anda"} sedang dimuat dari database musim 2026/27.
          </p>
        </div>
      ) : squad.length === 0 ? (
        <div className="cl-glass cl-anim-enter mt-5 p-8 text-center">
          <p className="text-lg font-bold text-white">Skuad klub ini kosong di database</p>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Klub {club?.name ?? "ini"} belum memiliki data pemain terverifikasi musim 2026/27. Pilih klub lain lewat menu Karier, atau tunggu pembaruan data riset — kekurangan data tidak diisi dengan pemain karangan.
          </p>
          <Link href="/career" className="cl-btn-primary mt-4">
            Pilih Klub Lain
          </Link>
        </div>
      ) : (
        <>
          <div className="b2-landscape mt-5">
            {/* Kolom utama */}
            <div className="min-w-0">
              <SquadTabs
                tabs={[
                  { id: "skuad", label: "Skuad", badge: squad.length },
                  { id: "kedalaman", label: "Kedalaman" },
                  { id: "cadangan", label: "Cadangan", badge: bench.length },
                ]}
                active={mainTab}
                onChange={setMainTab}
                testId="squad-view"
                label="Tampilan skuad"
              />

              {mainTab === "skuad" && (
                <section className="cl-glass cl-anim-enter mt-3 p-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="cl-section-label">Tabel Skuad</p>
                      <h2 className="mt-1 text-base font-extrabold text-white">
                        {squad.length} Pemain — {club?.name ?? "Klub"}
                      </h2>
                    </div>
                    <GameSelect
                      label="Urutkan"
                      options={SORT_OPTIONS}
                      value={sortBy}
                      onChange={setSortBy}
                    />
                  </div>
                  <div className="mt-3">
                    <SquadTabs
                      tabs={[
                        { id: "all", label: "Semua" },
                        { id: "starter", label: "Starter", badge: starters.length },
                        { id: "bench", label: "Cadangan", badge: bench.length },
                        { id: "unused", label: "Tidak main" },
                        { id: "injured", label: "Cedera", badge: injuredCount },
                      ]}
                      active={statusTab}
                      onChange={setStatusTab}
                      testId="squad-status"
                      label="Filter status pemain"
                    />
                  </div>
                  <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                    Menampilkan {filteredSquad.length} dari {squad.length} pemain.
                    {selectedSlot !== null
                      ? ` Slot ${selectedSlot + 1} (${slots[selectedSlot].detail}) dipilih — klik pemain untuk memasangnya.`
                      : " Pilih slot di tab Kedalaman, lalu klik pemain di tabel untuk memasangnya."}
                  </p>
                  {filteredSquad.length === 0 ? (
                    <p className="mt-4 text-sm text-[var(--cl-text-2)]">
                      Tidak ada pemain yang cocok dengan pencarian/filter ini.
                    </p>
                  ) : (
                    <div className="cl-squad-table-scroll cl-table-scroll mt-2">
                      <table className="cl-dense-table">
                        <thead>
                          <tr>
                            <th>Pemain</th>
                            <th>Posisi</th>
                            <th>Umur</th>
                            <th>Rating</th>
                            <th>Gol</th>
                            <th>Assist</th>
                            <th>Nilai Pasar</th>
                            <th>Kondisi</th>
                            <th>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredSquad.map((p) => {
                            const cond = effectiveCondition(p, devById[p.id]);
                            const form = deriveForm(p, devById[p.id]);
                            const status = playerStatus(p, devById[p.id]);
                            const isStarter = starterSet.has(p.id);
                            const isBench = benchSet.has(p.id);
                            const badge = POSITION_BADGE_COLORS[p.position];
                            const stats = seasonStats[p.id];
                            return (
                              <tr
                                key={p.id}
                                data-selected={selectedPlayerId === p.id}
                                data-injured={status?.code === "Inj"}
                                onClick={() => setSelectedPlayerId(selectedPlayerId === p.id ? null : p.id)}
                              >
                                <td className="cl-squad-cell-player">
                                  <span className="flex items-center gap-2">
                                    <PlayerAvatar name={p.name} playerId={p.id} position={p.position} size={36} number={p.number ?? undefined} />
                                    <span className="min-w-0">
                                      <span className="cl-squad-playername flex items-center gap-1.5 font-bold text-white">
                                        {p.number !== null ? `#${p.number} ` : ""}{p.name}
                                        {nationalityCode(p.nationality) && (
                                          <FlagChip code={nationalityCode(p.nationality)!} name={p.nationality} size={18} />
                                        )}
                                      </span>
                                      <span className="cl-squad-playersub block text-xs text-[var(--cl-text-2)]">
                                        {p.detail} · {p.nationality || "Kewarganegaraan tidak tersedia"}
                                      </span>
                                    </span>
                                  </span>
                                </td>
                                <td>
                                  <span className="b2-pos" style={{ background: badge.bg, color: badge.fg }}>
                                    {p.detail}
                                  </span>
                                </td>
                                <td className="b2-num">{formatAge(p.age)}</td>
                                <td><span className="b2-ovr" data-tier={p.overall >= 75 ? "top" : p.overall >= 65 ? "mid" : "low"} title="Overall — estimasi game, bukan data resmi">{p.overall}</span></td>
                                <td className="b2-num" title={stats ? `Gol musim ${career.season}` : "Belum ada statistik gol tercatat musim ini"}>
                                  {stats ? stats.goals : "—"}
                                </td>
                                <td className="b2-num" title={stats ? `Assist musim ${career.season}` : "Belum ada statistik assist tercatat musim ini"}>
                                  {stats ? stats.assists : "—"}
                                </td>
                                <td className="b2-num">{formatEuro(p.marketValue)}</td>
                                <td>
                                  <span className="flex items-center gap-1.5">
                                    <span className="b2-minibar" data-tone={toneFor(cond.fitness)}>
                                      <span style={{ width: `${cond.fitness}%` }} />
                                    </span>
                                    <span className="b2-num" title={`Kebugaran ${cond.fitness} · Forma ${form} (estimasi game)`}>{cond.fitness}</span>
                                  </span>
                                  {status ? (
                                    <span className="b2-status mt-1" data-tone={status.tone} title={status.label}>
                                      {status.code}
                                    </span>
                                  ) : null}
                                </td>
                                <td className="cl-squad-cell-actions">
                                  <span className="cl-squad-actionrow" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      className="rounded-md bg-[var(--cl-pitch)] px-2 py-1 text-[11px] font-bold text-white disabled:opacity-40"
                                      disabled={selectedSlot === null || status?.code === "Inj"}
                                      onClick={() => selectedSlot !== null && assignToSlot(selectedSlot, p.id)}
                                      title={status?.code === "Inj" ? "Pemain cedera — tidak bisa dipasang" : selectedSlot === null ? "Pilih dulu slot di tab Kedalaman" : `Pasang ke slot ${selectedSlot + 1}`}
                                    >
                                      {selectedSlot === null ? "Pilih Slot" : `Slot ${selectedSlot + 1}`}
                                    </button>
                                    <button
                                      type="button"
                                      className="rounded-md border border-[var(--cl-line)] px-2 py-1 text-[11px] font-semibold text-[var(--cl-text)] disabled:opacity-40"
                                      disabled={isStarter}
                                      onClick={() => toggleBench(p.id)}
                                      title={
                                        isStarter
                                          ? "Starter tidak bisa dicadangkan dari tombol ini — lepas dulu dari Starting XI (tab Kedalaman → Lepas dari Slot)"
                                          : isBench
                                            ? "Lepas dari cadangan"
                                            : "Masukkan ke cadangan"
                                      }
                                    >
                                      {isBench ? "Lepas" : "Cadangkan"}
                                    </button>
                                    <Link
                                      href={`/players/${encodeURIComponent(p.id)}`}
                                      className="rounded-md border border-[var(--cl-line)] px-2 py-1 text-[11px] font-semibold text-[var(--cl-text)]"
                                    >
                                      Profil
                                    </Link>
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="mt-3 text-xs text-[var(--cl-text-3)]">
                    Rating, nilai pasar, dan gaji adalah estimasi game, bukan data resmi. Gol/Assist = statistik musim karier ini (hanya laga yang sudah dimainkan); “—” berarti belum ada statistik tercatat — bukan nol yang dikarang. Kondisi = kebugaran (bar) — detail moral/ketajaman/kelelahan ada di panel pemain terpilih.
                  </p>
                  <p className="mt-1 text-xs text-[var(--cl-text-3)]">
                    Tombol “Cadangkan” nonaktif untuk starter — starter harus dilepas dulu dari Starting XI (tab Kedalaman → Lepas dari Slot).
                    {squadFilter === "GK" && filteredSquad.length === 0
                      ? " Klub ini tidak punya kiper (GK) di database musim 2026/27."
                      : ""}
                  </p>
                  <p className="mt-1 text-xs text-[var(--cl-text-3)]">
                    Status: Inj = cedera (tidak bisa dipasang), Llh = kelelahan tinggi. Suspensi / tidak bahagia / diminati klub lain belum tercatat di karier ini — tidak ditampilkan agar tidak dikarang.
                  </p>
                </section>
              )}

              {mainTab === "kedalaman" && (
                <>
                  <section className="cl-glass cl-anim-enter mt-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="cl-section-label">Starting XI</p>
                        <h2 className="mt-1 text-base font-extrabold text-white">Starting XI — {formation.name}</h2>
                      </div>
                      <p className="text-xs text-[var(--cl-text-2)]">
                        {selectedSlot === null
                          ? "Klik slot di lapangan untuk memilihnya, lalu pilih pemain dari tabel."
                          : `Slot ${selectedSlot + 1} (${slots[selectedSlot].detail}) dipilih — pilih pemain dari tabel skuad.`}
                      </p>
                    </div>
                    <div className="b2-pitch mt-3" role="group" aria-label={`Lapangan formasi ${formation.name}`}>
                      <div className="pointer-events-none absolute inset-3 rounded-lg border-2 border-white/70" />
                      <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70" />
                      <div className="pointer-events-none absolute left-1/2 top-3 h-px w-full -translate-x-1/2 bg-white/70" />
                      <div className="pointer-events-none absolute bottom-[12%] left-1/2 h-16 w-40 -translate-x-1/2 border-2 border-b-0 border-white/70" />
                      <div className="pointer-events-none absolute left-1/2 top-[12%] h-16 w-40 -translate-x-1/2 border-2 border-t-0 border-white/70" />
                      {slots.map((slot, i) => {
                        const p = slotPlayer(i);
                        const role = activeTactic?.roles[i] ? getRole(activeTactic.roles[i]) : undefined;
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setSelectedSlot(selectedSlot === i ? null : i)}
                            className="b2-pitch-slot"
                            data-active={selectedSlot === i}
                            data-filled={Boolean(p)}
                            style={{ left: `${slot.x}%`, top: `${100 - slot.y}%` }}
                            aria-label={`Slot ${i + 1} ${slot.detail}${p ? `: ${p.name}` : " (kosong)"}`}
                          >
                            <span className="b2-slot-detail">{slot.detail}{role ? ` · ${role.name}` : ""}</span>
                            <span className="b2-slot-name">{p ? p.name : "Kosong"}</span>
                            {p && (
                              <span className="b2-slot-meta">
                                OVR {p.overall} · Fit {effectiveCondition(p, devById[p.id]).fitness}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {selectedSlot !== null && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--cl-surface-2)] px-3 py-2">
                        <p className="text-sm text-[var(--cl-text)]">
                          Slot {selectedSlot + 1} — {slots[selectedSlot].detail} (
                          {POSITION_LABELS[slots[selectedSlot].position]})
                          {slotPlayer(selectedSlot) ? `: ${slotPlayer(selectedSlot)?.name}` : ": kosong"}
                        </p>
                        {slotPlayer(selectedSlot) && (
                          <GameButton variant="ghost" size="sm" onClick={() => removeFromSlot(selectedSlot)}>
                            Lepas dari Slot
                          </GameButton>
                        )}
                        <GameButton variant="ghost" size="sm" onClick={() => { setSelectedSlot(null); setMainTab("skuad"); }}>
                          Pilih dari Tabel
                        </GameButton>
                      </div>
                    )}
                    {starters.length < 11 && (
                      <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                        Lineup belum lengkap ({starters.length}/11 starter). Slot kosong tidak bisa dimainkan — isi dengan pemain dari tabel atau gunakan “Isi Otomatis (XI Saran)”.
                      </p>
                    )}
                  </section>

                  <section className="cl-glass cl-anim-enter mt-3 p-4">
                    <p className="cl-section-label">Kedalaman Skuad</p>
                    <h2 className="mt-1 text-base font-extrabold text-white">Kedalaman per Posisi</h2>
                    <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                      Disusun dari skuad saat ini — urut rating tertinggi per posisi, dengan status Starter/Cadangan/Tidak main dari lineup yang sedang disusun. Bukan dataset kedalaman terpisah; tidak ada pemain atau urutan yang dikarang.
                    </p>
                    {depthGroups.map((g) => (
                      <div key={g.code} className="cl-depth-group mt-3">
                        <p className="cl-section-label">
                          {g.label} ({g.code}) · {g.players.length} pemain
                        </p>
                        {g.players.length === 0 ? (
                          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                            Tidak ada {g.label.toLowerCase()} di skuad — posisi ini kosong di database klub musim 2026/27.
                          </p>
                        ) : (
                          <ul className="mt-1 space-y-1">
                            {g.players.map((p, i) => {
                              const kind = starterSet.has(p.id)
                                ? "starter"
                                : benchSet.has(p.id)
                                  ? "bench"
                                  : "unused";
                              const kindLabel =
                                kind === "starter" ? "Starter" : kind === "bench" ? "Cadangan" : "Tidak main";
                              return (
                                <li key={p.id}>
                                  <button
                                    type="button"
                                    className="cl-depth-row"
                                    data-selected={selectedPlayerId === p.id}
                                    onClick={() => setSelectedPlayerId(selectedPlayerId === p.id ? null : p.id)}
                                    aria-label={`${p.name}, ${p.detail}, rating ${p.overall}, ${kindLabel}`}
                                  >
                                    <span className="cl-depth-rank">#{i + 1}</span>
                                    <PlayerAvatar name={p.name} playerId={p.id} position={p.position} size={32} number={p.number ?? undefined} />
                                    <span className="cl-depth-name">
                                      {p.number !== null ? `#${p.number} ` : ""}{p.name}
                                      <span className="cl-depth-sub">
                                        {p.detail} · {p.nationality || "Kewarganegaraan tidak tersedia"}
                                      </span>
                                    </span>
                                    <span className="cl-depth-status" data-kind={kind}>{kindLabel}</span>
                                    <span className="b2-ovr" data-tier={p.overall >= 75 ? "top" : p.overall >= 65 ? "mid" : "low"} title="Overall — estimasi game">{p.overall}</span>
                                    <span className="cl-depth-fit" title="Kebugaran">
                                      Fit {effectiveCondition(p, devById[p.id]).fitness}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    ))}
                  </section>
                </>
              )}

              {mainTab === "cadangan" && (
                <section className="cl-glass cl-anim-enter mt-3 p-4">
                  <p className="cl-section-label">Bangku Cadangan</p>
                  <h2 className="mt-1 text-base font-extrabold text-white">Cadangan ({bench.length})</h2>
                  {bench.length === 0 ? (
                    <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                      Belum ada pemain cadangan. Cadangan dipilih dari tabel skuad — klik “Cadangkan” pada pemain yang tidak masuk starting XI.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {bench.map((id) => {
                        const p = squadById.get(id);
                        if (!p) return null;
                        const cond = effectiveCondition(p, devById[id]);
                        return (
                          <li key={id} className="flex items-center gap-3 rounded-lg bg-[var(--cl-surface-2)] px-3 py-2">
                            <PlayerAvatar name={p.name} playerId={p.id} position={p.position} size={36} number={p.number ?? undefined} />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-white" style={{ overflowWrap: "anywhere" }}>
                                {p.name} · {p.detail}
                              </p>
                              <p className="text-xs text-[var(--cl-text-2)]">
                                OVR {p.overall} · Kebugaran {cond.fitness} · Moral {cond.morale}
                              </p>
                            </div>
                            <GameButton variant="ghost" size="sm" onClick={() => toggleBench(id)}>
                              Hapus dari Cadangan
                            </GameButton>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              )}
            </div>

            {/* Rel kanan */}
            <aside className="b2-rail">
              {/* XI Saran */}
              <section className="cl-glass cl-anim-enter p-4">
                <p className="cl-section-label">XI Saran</p>
                <h2 className="mt-1 text-base font-extrabold text-white">XI Saran</h2>
                <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                  Berdasarkan peran (atribut kunci), kondisi, dan ketersediaan — bukan sekadar overall tertinggi. Pemain cedera tidak masuk.
                </p>
                {suggestion && suggestion.picks.length > 0 ? (
                  <>
                    <ul className="mt-3 space-y-1.5 text-sm">
                      {suggestion.picks.map((pick) => (
                        <li key={pick.slotIndex} className="flex items-baseline justify-between gap-2">
                          <span className="min-w-0 text-[var(--cl-text-2)]" style={{ overflowWrap: "anywhere" }}>
                            <span className="inline-block w-10 font-bold text-white">{pick.slotDetail}</span>
                            {pick.player.name}
                          </span>
                          <span className="b2-num shrink-0 text-[var(--cl-pitch-bright)]">{pick.player.overall}</span>
                        </li>
                      ))}
                    </ul>
                    {suggestion.unavailable.length > 0 && (
                      <p className="mt-2 text-xs text-red-300">
                        Tidak tersedia (cedera): {suggestion.unavailable.map((p) => p.name).join(", ")}.
                      </p>
                    )}
                    <GameButton variant="accent" size="sm" onClick={applySuggestion} className="mt-3 w-full justify-center">
                      Terapkan XI Saran
                    </GameButton>
                    {suggestionApplied && (
                      <p className="mt-2 text-xs text-[var(--cl-pitch-bright)]">
                        XI Saran diterapkan — periksa di tab Kedalaman lalu simpan.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">XI Saran belum bisa dihitung — skuad kosong.</p>
                )}
              </section>

              {/* Tile swappable: Dinamika / Kapten / Medis / Janji */}
              <section className="cl-glass cl-anim-enter p-4">
                <SquadTabs
                  tabs={[
                    { id: "dynamics", label: "Dinamika" },
                    { id: "captains", label: "Kapten" },
                    { id: "medical", label: "Medis", badge: injuredCount },
                    { id: "promises", label: "Janji" },
                  ]}
                  active={railTab}
                  onChange={setRailTab}
                  testId="squad-rail"
                  label="Panel skuad"
                />
                {railTab === "dynamics" && (
                  <div className="mt-3">
                    <StatBar label="Moral rata-rata skuad" value={avgMorale} display={`${avgMorale}/100`} />
                    <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                      Rata-rata moral tiap pemain — bukan Moral skuad di Career Hub.
                    </p>
                    <p className="mt-3 text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">Paling bahagia</p>
                    <ul className="mt-1 space-y-1 text-sm">
                      {moraleSorted.slice(0, 3).map((p) => (
                        <li key={p.id} className="flex justify-between gap-2">
                          <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>{p.name}</span>
                          <span className="b2-num shrink-0">{effectiveCondition(p, devById[p.id]).morale}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">Paling tidak bahagia</p>
                    <ul className="mt-1 space-y-1 text-sm">
                      {moraleSorted.slice(-3).reverse().map((p) => (
                        <li key={p.id} className="flex justify-between gap-2">
                          <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>{p.name}</span>
                          <span className="b2-num shrink-0">{effectiveCondition(p, devById[p.id]).morale}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {railTab === "captains" && (
                  <div className="mt-3">
                    {captain && captain.clubId === career.contract.clubId ? (
                      <p className="text-sm text-[var(--cl-text)]">
                        Kapten:{" "}
                        <strong className="text-white">
                          {squadById.get(captain.playerId)?.name ??
                            captain.playerName}
                        </strong>{" "}
                        — ditunjuk{" "}
                        {new Date(captain.appointedAt).toLocaleDateString("id-ID")}.
                        Ganti kapten lewat tombol di profil pemain.
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--cl-text-2)]">
                        Belum ada kapten yang ditunjuk di karier ini. Buka profil
                        pemain lalu tekan “Tunjuk sebagai Kapten”. Saran game
                        berdasarkan atribut Kepemimpinan (estimasi game):
                      </p>
                    )}
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {captains.map((c, i) => (
                        <li key={c.p.id} className="flex justify-between gap-2">
                          <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>{i === 0 ? "Kapten (saran): " : i === 1 ? "Wakil (saran): " : ""}{c.p.name}</span>
                          <span className="b2-num shrink-0">{c.leadership}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {railTab === "medical" && (
                  <div className="mt-3">
                    {injuredPlayers.length === 0 ? (
                      <p className="text-sm text-[var(--cl-pitch-bright)]">Tidak ada pemain cedera saat ini.</p>
                    ) : (
                      <ul className="space-y-1.5 text-sm">
                        {injuredPlayers.map((p) => (
                          <li key={p.id} className="flex justify-between gap-2">
                            <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>{p.name}</span>
                            <span className="shrink-0 font-bold text-red-300">
                              {devById[p.id]?.injuryWeeksLeft} mgg lagi
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-3 text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">Kelelahan tinggi (&gt;75)</p>
                    {tiredPlayers.length === 0 ? (
                      <p className="mt-1 text-sm text-[var(--cl-text-2)]">Tidak ada.</p>
                    ) : (
                      <ul className="mt-1 space-y-1 text-sm">
                        {tiredPlayers.map((p) => (
                          <li key={p.id} className="flex justify-between gap-2">
                            <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>{p.name}</span>
                            <span className="b2-num shrink-0 text-amber-300">
                              {devById[p.id]?.fatigue ?? Math.max(0, 100 - p.fitness)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {railTab === "promises" && (
                  <div className="mt-3">
                    <p className="text-sm text-[var(--cl-text-2)]">
                      Segera Hadir — belum ada janji yang tercatat di karier ini. Janji kepada pemain (waktu bermain, peran, transfer) akan muncul di sini setelah fitur negosiasi tersedia.
                    </p>
                  </div>
                )}
              </section>

              {/* Detail pemain terpilih */}
              {selectedPlayer && selectedAttrs && selectedCondition && (
                <section className="cl-glass cl-anim-enter p-4">
                  <div className="flex items-start gap-3">
                    <PlayerAvatar name={selectedPlayer.name} playerId={selectedPlayer.id} position={selectedPlayer.position} size={56} number={selectedPlayer.number ?? undefined} />
                    <div className="min-w-0">
                      <h3 className="font-bold text-white" style={{ overflowWrap: "anywhere" }}>{selectedPlayer.name}</h3>
                      <p className="text-xs text-[var(--cl-text-2)]" style={{ overflowWrap: "anywhere" }}>
                        {joinWithSeparator(" · ", selectedPlayer.detail, POSITION_LABELS[selectedPlayer.position], selectedPlayer.nationality || "—")}
                      </p>
                      {selectedStatus && (
                        <span className="b2-status mt-1" data-tone={selectedStatus.tone} title={selectedStatus.label}>
                          {selectedStatus.code} — {selectedStatus.label}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-[var(--cl-text-2)]">
                    Atribut efektif = dasar + kenaikan latihan. Nilai adalah estimasi game; angka +hijau adalah kenaikan dari latihan.
                  </p>
                  <div className="mt-3 space-y-2">
                    {(["passing", "finishing", "tackling", "pace", "stamina", "decisions"] as const).map((k) => (
                      <div key={k} className="flex items-center gap-3">
                        <span className="w-32 shrink-0 text-sm text-[var(--cl-text-2)]" style={{ overflowWrap: "anywhere" }}>{ATTRIBUTE_LABELS[k]}</span>
                        <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--cl-surface-3)]">
                          <div className="h-full rounded-full bg-pitch-500" style={{ width: `${selectedAttrs[k]}%` }} />
                        </div>
                        <span className="w-8 shrink-0 text-right text-sm font-bold tabular-nums text-white">{selectedAttrs[k]}</span>
                        {selectedGains[k] ? (
                          <span className="w-8 shrink-0 text-right text-xs font-bold text-[var(--cl-pitch-bright)]">+{selectedGains[k]}</span>
                        ) : (
                          <span className="w-8 shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                    Kebugaran {selectedCondition.fitness} · Moral {selectedCondition.morale} · Ketajaman {selectedCondition.sharpness}
                    {selectedDev?.injuryWeeksLeft ? ` · Cedera ${selectedDev.injuryWeeksLeft} minggu lagi` : " · Fit"}
                  </p>
                  <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                    Nilai {formatEuro(selectedPlayer.marketValue)} · Gaji/thn {formatEuro(selectedPlayer.salary)} · Kontrak: durasi tidak tersedia di data riset musim 2026/27.
                  </p>
                  <Link href={`/players/${encodeURIComponent(selectedPlayer.id)}`} className="cl-btn-primary mt-3 inline-block">
                    Lihat Profil &amp; Rekomendasi Latihan
                  </Link>
                </section>
              )}
            </aside>
          </div>

          {/* Bilah ringkasan bawah ala konsep */}
          <footer className="cl-glass cl-squad-footerbar cl-anim-enter">
            <div className="cl-squad-stat">
              <span className="cl-squad-stat-label">Rata-rata Umur</span>
              <span className="cl-squad-stat-value">
                {avgAge === null
                  ? "—"
                  : `${avgAge.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} tahun`}
              </span>
            </div>
            <div className="cl-squad-stat">
              <span className="cl-squad-stat-label">Rata-rata Rating</span>
              <span className="cl-squad-stat-value">
                {avgOverallSquad}
                <span className="cl-squad-stat-sub"> · XI {avgOverall}</span>
              </span>
            </div>
            <div className="cl-squad-stat">
              <span className="cl-squad-stat-label">Formasi Aktif</span>
              <span className="cl-squad-stat-value">{formation.name}</span>
            </div>
            <div className="cl-squad-stat">
              <span className="cl-squad-stat-label">Cedera</span>
              <span className="cl-squad-stat-value">
                {injuredCount > 0 ? `${injuredCount} pemain` : "Tidak ada"}
                {lowFitness > 0 ? <span className="cl-squad-stat-sub"> · {lowFitness} kebugaran rendah</span> : null}
              </span>
            </div>
            <div className="cl-squad-footer-actions">
              <Link href="/players" className="cl-btn-ghost">
                + Rekrut Pemain
              </Link>
              <Link href="/play" className="cl-btn-primary">
                Simulasi Pertandingan →
              </Link>
            </div>
          </footer>
          <p className="mt-2 text-xs text-[var(--cl-text-3)]">
            Rating adalah estimasi game. “Kebugaran rendah” = kebugaran di bawah 60. Forma diturunkan dari ketajaman + moral (estimasi game, bukan rating laga nyata).
          </p>
        </>
      )}
    </main>
  );
}

export default function SquadPage() {
  return (
    <GameLegacyWrapper title="Skuad">
      <SquadPageInner />
    </GameLegacyWrapper>
  );
}
