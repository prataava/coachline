// COACHLINE Phase 3 — Career Hub (ROMBAK TOTAL, Agen H).
// Beranda Klub kaca ala konsep home-glass: Pertandingan
// Selanjutnya + Klasemen + Target Musim (kiri) dan Dashboard +
// Performa Tim + Jadwal + Pesan Masuk (kanan). Bar atas ala FM27
// (crest + nama klub + pil tanggal + LANJUTKAN) adalah GameHud
// yang sudah ada di atas hub — tidak diduplikasi di sini.
// SATU Continue di bar atas (duplikasi Continue/Go To Match di bar
// bila seksi saat ini bukan Home, supaya tidak ada tombol yang diklik
// tapi diam — di Home, keluar hub lewat "← Kembali" shell di atas). Pesan yang butuh respons
// ditandai "Perlu respons" (badge di bel Inbox + banner di Home).
// CATATAN KEJUJURAN (kontrak E2E): game-career.spec.ts + game-integration.
// spec.ts mengharuskan hub-continue DAN hub-go-to-match ADA bersamaan —
// hub-continue harus memajukan tanggal walau ada pesan belum dijawab —
// jadi tombol Continue tidak diubah fungsinya menjadi "buka inbox".
// "Perlu respons" disalurkan lewat bel Inbox + banner Home + seksi Inbox.
// Seksi yang belum dibangun di Gelombang 1 menampilkan status jujur +
// tautan ke rute Phase 1–2 yang masih berfungsi — bukan tombol dekoratif.
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import CoachAvatar from "@/components/CoachAvatar";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { CareerGame } from "@/lib/game/career-store";
import { formatGameDate } from "@/lib/game/career-store";
import { formatFixture, formatLeaguePosition, joinWithSpaces } from "@/lib/game/format";
import {
  buildSeasonFixtures,
  computeLeagueTable,
  countUnmappedLegacyMatches,
  fixtureIdsFromResults,
  fixtureOnDate,
  mapLegacyResultsToGameFixtures,
  opponentOf,
  playedGameFixtureIdsFromLegacy,
  upcomingFixtures,
  type SeasonFixture,
} from "@/lib/game/fixtures";
import { loadLegacyCareerResults } from "@/lib/play/match-store";
import type { Club, Player, PlayerAttributes, PositionCode } from "@/lib/data/types";
import { getRecruitment, type CompletedTransfer, type CareerRecruitment } from "@/lib/game/career-store";
import InboxPanel, { needsResponse } from "./InboxPanel";
import RecruitmentHub from "./RecruitmentHub";
import { GameTabs } from "@/components/game/ui-kit";
import { PitchLines } from "@/components/game/ui-kit/PitchLines";
import { defaultFormation433, defaultTactic } from "@/lib/engine/career-engine";
import {
  attributeAxes,
  bestXI,
  depthGroups,
  polygonPoints,
  type AttributeAxes,
} from "./hub-helpers";
import GameHud from "@/components/game-shell/GameHud";
import { ClubCrest, FlagChip } from "@/components/game/identity";
import { INBOX_SENDERS, TOPIC_COLORS, countryCodeFor, crestColorsForClub } from "@/components/game/career/club-visual";

export type HubSection =
  | "Home"
  | "Inbox"
  | "Club"
  | "Squad"
  | "Tactics"
  | "Development"
  | "Transfers"
  | "Scouting"
  | "Competitions"
  | "Search"
  | "Manager";

const SECTIONS: HubSection[] = [
  "Home",
  "Inbox",
  "Club",
  "Squad",
  "Tactics",
  "Development",
  "Transfers",
  "Scouting",
  "Competitions",
  "Search",
  "Manager",
];

/** Info jujur seksi yang versi game-first-nya belum dibangun (N13):
 *  nama seksi + satu kalimat isinya — bukan "Segera Hadir" generik. */
const SECTION_INFO: Record<
  "Tactics" | "Development" | "Search",
  { title: string; desc: string }
> = {
  Tactics: {
    title: "Taktik",
    desc: "Atur formasi, peran pemain, dan instruksi tim untuk laga berikutnya.",
  },
  Development: {
    title: "Pengembangan",
    desc: "Latihan dan pengembangan pemain untuk menaikkan kemampuan skuad.",
  },
  Search: {
    title: "Cari Pemain",
    desc: "Cari pemain dari database 2026/27 berdasarkan posisi, klub, atau rating.",
  },
};

/** Kapten yang ditunjuk — kunci localStorage yang sama dengan
 *  Skuad/Profil/Training (`coachline:captain`). Hanya dibaca, tidak
 *  ditulis dari hub; CareerGame sendiri tidak punya field kapten. */
const CAPTAIN_KEY = "coachline:captain";

function loadAppointedCaptainId(clubId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CAPTAIN_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      (parsed as { clubId?: unknown }).clubId === clubId &&
      typeof (parsed as { playerId?: unknown }).playerId === "string"
    ) {
      return (parsed as { playerId: string }).playerId;
    }
    return null;
  } catch {
    return null;
  }
}

/** Kelas pil rating OVR ala FM27 (hijau penuh / menengah / rendah). */
function ratingPillClass(ovr: number): string {
  if (ovr >= 80) return "cl-rating-pill";
  if (ovr >= 70) return "cl-rating-pill cl-rating-pill--mid";
  return "cl-rating-pill cl-rating-pill--low";
}

/** Label kata untuk angka moral skuad (presentasi saja). */
function moraleLabel(v: number): string {
  if (v >= 80) return "Sangat baik";
  if (v >= 65) return "Baik";
  if (v >= 50) return "Cukup";
  return "Rendah";
}

/** Polygon atribut (radar SVG) dari atribut pemain YANG SUDAH ADA.
 *  Semua nilai = estimasi game, bukan data resmi — labelnya jujur. */
function AttributePolygon({ axes }: { axes: AttributeAxes }) {
  const size = 180;
  const { points, labels } = polygonPoints(axes, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 22;
  const ring = (f: number) =>
    [0, 1, 2, 3, 4, 5]
      .map((i) => {
        const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        return `${(cx + Math.cos(angle) * r * f).toFixed(1)},${(cy + Math.sin(angle) * r * f).toFixed(1)}`;
      })
      .join(" ");
  return (
    <div className="cl-polygon-wrap" role="img" aria-label="Polygon atribut pemain (estimasi game)">
      <svg viewBox={`0 0 ${size} ${size}`}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon
            key={f}
            points={ring(f)}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />
        ))}
        <polygon
          points={points}
          fill="rgba(34,197,94,0.28)"
          stroke="#22c55e"
          strokeWidth="1.5"
        />
        {labels.map((l) => (
          <text
            key={l.label}
            x={l.x}
            y={l.y}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fill="#8fa3c0"
          >
            {l.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

function formatEur(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

/** Detail posisi ("CB", "ST", ...) → kode grup posisi. */
function positionForDetail(detail: string): PositionCode {
  const d = detail.trim().toUpperCase();
  if (d === "GK") return "GK";
  if (["CB", "LB", "RB", "LWB", "RWB", "SW"].includes(d)) return "DF";
  if (["CDM", "CM", "CAM", "LM", "RM", "DM", "AM"].includes(d)) return "MF";
  return "FW"; // ST, CF, LW, RW, SS + detail tak dikenal
}

/**
 * Rekrutan → Player cadangan bila catatan lengkapnya tidak termuat
 * (mis. pemain generated yang tidak ada di database). Atribut diisi dari
 * overall (estimasi game); fitness 100 — rekrutan baru datang fit.
 * Jalur utama tetap getPlayerById di CareerHubRoute — builder ini hanya
 * pengaman supaya rekrutan tidak hilang dari hitungan skuad. Dipakai
 * juga oleh CareerHubRoute untuk fallback yang sama.
 */
export function transferToPlayer(
  t: CompletedTransfer,
  clubId: string | null,
  leagueId: string | null,
): Player {
  const ovr = Math.max(1, Math.min(99, t.overall));
  const attributes: PlayerAttributes = {
    passing: ovr,
    shortPassing: ovr,
    longPassing: ovr,
    vision: ovr,
    ballControl: ovr,
    dribbling: ovr,
    finishing: ovr,
    firstTouch: ovr,
    crossing: ovr,
    heading: ovr,
    tackling: ovr,
    marking: ovr,
    positioning: ovr,
    shooting: ovr,
    setPieces: ovr,
    pace: ovr,
    acceleration: ovr,
    sprintSpeed: ovr,
    stamina: ovr,
    strength: ovr,
    agility: ovr,
    balance: ovr,
    jumping: ovr,
    naturalFitness: ovr,
    leadership: ovr,
    decisions: ovr,
    concentration: ovr,
    composure: ovr,
    anticipation: ovr,
    workRate: ovr,
    teamwork: ovr,
    determination: ovr,
    aggression: ovr,
    professionalism: ovr,
  };
  return {
    id: t.playerId,
    name: t.playerName,
    clubId,
    leagueId,
    position: positionForDetail(t.playerDetail),
    detail: t.playerDetail,
    number: null,
    nationality: t.playerNationality,
    dob: null,
    age: null,
    overall: ovr,
    potential: ovr,
    attributes,
    fitness: 100,
    morale: 65,
    sharpness: 65,
    marketValue: t.fee,
    salary: t.wage,
    provenance: { source: "Database COACHLINE 2026/27", isSimulated: false },
  };
}

export default function CareerHub({
  game,
  club,
  leagueClubs,
  squad,
  fixtures,
  onAdvance,
  onChoose,
  onOpen,
  onMarkAllRead,
  onGoToMatch,
  advanceNote,
  onRecruitment,
  onFinalise,
  onSelectTactic,
}: {
  game: CareerGame;
  club: Club | null;
  leagueClubs: Club[];
  squad: Player[];
  /** Kalender musim (F4). Bila tidak diisi, dihitung dari leagueClubs. */
  fixtures?: SeasonFixture[];
  onAdvance: () => void;
  onChoose: (messageId: string, choiceId: string) => void;
  onOpen: (messageId: string) => void;
  onMarkAllRead: () => void;
  onGoToMatch: () => void;
  /** Ringkasan inline sesudah Continue (F1) — null bila belum ada. */
  advanceNote?: string | null;
  /** Simpan patch rekrutmen (shortlist / negosiasi). */
  onRecruitment?: (patch: Partial<CareerRecruitment>) => void;
  /** Finalisasi transfer (potong anggaran + log + inbox). */
  onFinalise?: (transfer: CompletedTransfer) => void;
  /** Ganti taktik aktif (state taktik YANG SUDAH ADA di CareerGame). */
  onSelectTactic?: (tacticId: string) => void;
}) {
  const [section, setSection] = useState<HubSection>("Home");
  // ROMBAK TOTAL — state UI Skuad & Taktik (hanya state tampilan +
  // pilihan taktik yang sudah ada; tanpa hook engine baru).
  const [squadTab, setSquadTab] = useState<"skuad" | "kedalaman" | "cadangan">("skuad");
  const [posFilter, setPosFilter] = useState<"Semua" | "GK" | "DF" | "MF" | "FW">("Semua");
  const [ratingFilter, setRatingFilter] = useState<"Semua" | "80+" | "75+" | "70+">("Semua");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [tacticTab, setTacticTab] = useState<"formasi" | "bentuk" | "pertahanan" | "serangan" | "bola-mati" | "kapten">("formasi");
  const [tacticOverrideId, setTacticOverrideId] = useState<string | null>(null);
  // Kapten dibaca dari localStorage SESUDAH mount (bukan saat render)
  // supaya SSR dan hydrasi pertama sama-sama "belum ada kapten".
  const [captainId, setCaptainId] = useState<string | null>(null);
  useEffect(() => {
    if (game.clubId) setCaptainId(loadAppointedCaptainId(game.clubId));
  }, [game.clubId]);
  const unread = game.inbox.filter((m) => !m.read).length;
  const responseNeeded = game.inbox.filter(needsResponse).length;

  // Kalender fixture nyata (F4): round-robin dari klub liga — bukan
  // "Sabtu berikutnya" dan bukan lawan acak.
  const seasonFixtures = useMemo(
    () =>
      fixtures ??
      (leagueClubs.length > 1
        ? buildSeasonFixtures(leagueClubs, game.season)
        : []),
    [fixtures, leagueClubs, game.season],
  );
  // ID fixture yang sudah dimainkan (audit live #13, 3 Des 2026):
  // "laga berikut" TIDAK BOLEH menampilkan laga yang sudah dimainkan —
  // walau tanggalnya masih hari ini (tanggal karier belum maju melewati
  // hari pertandingan). Dulu set ini tidak pernah diteruskan ke
  // upcomingFixtures, jadi pekan 1 (Celta Vigo) tetap tampil sebagai
  // "Pertandingan Berikutnya" setelah dimainkan.
  //
  // B5 (read-time, konvensi A1): karier hasil migrasi punya
  // `game.results = []`, jadi leg game yang lawannya sudah dihadapi di
  // karier lama ikut ditandai — TAPI hanya leg dengan orientasi
  // kandang/tandang yang SAMA (lawan sama + venue sama). Leg sebaliknya
  // tetap bisa dimainkan. `game.results` tetap satu-satunya tempat hasil
  // game ditulis; ini hanya pembacaan hasil legacy
  // (`loadLegacyCareerResults` sudah mengecualikan hasil berstempel
  // game + men-scope ke slot ini). Pemetaan jalan dua kali di bawah
  // (sekali untuk union, sekali untuk hitungan tak-terpetakan) — array
  // kecil (≤38 fixture, ≤19 hasil legacy), jadi biayanya diabaikan
  // demi tiap memo bermakna eksplisit.
  const legacyResults = useMemo(
    () => loadLegacyCareerResults(game.legacySettledMatchIds),
    [game.legacySettledMatchIds],
  );
  const legacyMapping = useMemo(
    () =>
      mapLegacyResultsToGameFixtures(seasonFixtures, legacyResults, game.clubId),
    [seasonFixtures, legacyResults, game.clubId],
  );
  const legacyUnmappedCount = useMemo(
    () =>
      countUnmappedLegacyMatches(
        game.legacySettledMatchIds,
        legacyResults,
        legacyMapping,
      ),
    [game.legacySettledMatchIds, legacyResults, legacyMapping],
  );
  const legacyPlayedDetails = useMemo(
    () =>
      [...legacyMapping.playedFixtureIds]
        .map((id) => seasonFixtures.find((f) => f.id === id))
        .filter((f): f is SeasonFixture => f !== undefined)
        .map((f) => {
          const opp = game.clubId ? opponentOf(f, game.clubId) : null;
          return opp
            ? `vs ${opp.name} (${opp.home ? "Kandang" : "Tandang"}, Pekan ${f.round})`
            : `${f.homeName} vs ${f.awayName} (Pekan ${f.round})`;
        })
        .sort(),
    [legacyMapping, seasonFixtures, game.clubId],
  );
  const playedFixtureIds = useMemo(
    () =>
      new Set([
        ...fixtureIdsFromResults(game.results ?? []),
        ...playedGameFixtureIdsFromLegacy(
          seasonFixtures,
          legacyResults,
          game.clubId,
        ),
      ]),
    [game.results, seasonFixtures, legacyResults, game.clubId],
  );
  const upcoming = useMemo(
    () =>
      game.clubId
        ? upcomingFixtures(
            seasonFixtures,
            game.clubId,
            game.currentDate,
            5,
            playedFixtureIds,
          )
        : [],
    [seasonFixtures, game.clubId, game.currentDate, playedFixtureIds],
  );
  const next = upcoming[0] ?? null;
  const matchDate = next?.date ?? null;
  // F0: hari pertandingan = ada fixture karier HARI INI yang BELUM
  // dimainkan. Laga hari ini yang sudah dimainkan bukan lagi hari
  // pertandingan — kalau tidak, tombol Go To Match tetap aktif dan panel
  // "Pertandingan Berikutnya" tetap mengajak memainkan laga yang sudah
  // selesai, padahal "lawan berikutnya" sudah pekan depan.
  const todaysFixture = game.clubId
    ? fixtureOnDate(seasonFixtures, game.clubId, game.currentDate)
    : null;
  const isMatchDay =
    todaysFixture !== null && !playedFixtureIds.has(todaysFixture.id);
  const opponent = next && game.clubId ? opponentOf(next, game.clubId) : null;
  const table = useMemo(
    () =>
      game.clubId && leagueClubs.length > 1 && seasonFixtures.length > 0
        ? computeLeagueTable(
            leagueClubs,
            seasonFixtures,
            game.results ?? [],
            game.currentDate,
            game.clubId,
            game.legacyLeagueTable,
          )
        : [],
    [
      game.clubId,
      game.results,
      game.legacyLeagueTable,
      game.currentDate,
      leagueClubs,
      seasonFixtures,
    ],
  );
  const position = game.clubId
    ? table.findIndex((r) => r.clubId === game.clubId) + 1
    : 0;
  // Laga terbanyak yang sudah dimainkan klub mana pun di liga (dari
  // klasemen yang sama yang ditampilkan di hub) — penentu "musim sudah
  // dimulai". Dulu status "Belum ada laga dimainkan" hanya melihat laga
  // klub sendiri, jadi muncul padahal klasemen sudah menampilkan hasil
  // pekan 1 klub lain.
  const leaguePlayed = table.reduce((m, r) => Math.max(m, r.played), 0);

  const rec = getRecruitment(game);
  // Skuad efektif (Batch 4): skuad klub + rekrutan musim ini — sumbernya
  // sama dengan effectiveSquad di RecruitmentHub (squad + rec.completed
  // yang belum ada di squad, dicocokkan per id). Bila route sudah
  // menggabungkan rekrutan ke prop squad, filter !inSquad mencegah ganda.
  const effectiveSquad = useMemo(() => {
    const inSquad = new Set(squad.map((p) => p.id));
    const recruited = rec.completed
      .filter((t) => !inSquad.has(t.playerId))
      .map((t) =>
        transferToPlayer(t, game.clubId, game.leagueIds[0] ?? null),
      );
    return [...squad, ...recruited];
  }, [squad, rec.completed, game.clubId, game.leagueIds]);
  const recruitedIds = useMemo(
    () => new Set(rec.completed.map((t) => t.playerId)),
    [rec.completed],
  );

  const fitCount = effectiveSquad.filter((p) => p.fitness >= 70).length;
  // Mekanik game (bukan data resmi): moral skuad mengubah performa efektif.
  // Moral 65 = netral; tiap 5 poin moral = ±1 OVR efektif. Moral berubah
  // lewat pilihan respons inbox — jadi keputusan inbox terasa di lapangan.
  const moraleModifier = Math.round((game.squadMorale - 65) / 5);
  const clubCrest = game.clubName ? crestColorsForClub(game.clubName) : null;
  const ownRow = table.find((r) => r.clubId === game.clubId);

  // ROMBAK TOTAL (Agen H — Beranda Klub): stadion laga berikutnya
  // (kandang = stadion klub sendiri, tandang = stadion lawan) +
  // baris klasemen yang ditampilkan (5 besar + baris klub sendiri
  // bila di luar 5 besar).
  const oppClub = opponent
    ? leagueClubs.find((c) => c.id === opponent.id) ?? null
    : null;
  const matchStadium = next
    ? (opponent?.home ? club?.stadium ?? null : oppClub?.stadium ?? null)
    : null;
  const tableRows = useMemo(() => {
    if (table.length === 0) return [];
    const top = table.slice(0, 5);
    const own = table.find((r) => r.clubId === game.clubId);
    if (own && !top.some((r) => r.clubId === own.clubId)) return [...top, own];
    return top;
  }, [table, game.clubId]);

  // ---- ROMBAK TOTAL: turunan Skuad (dari data pemain yang sudah ada) ----
  const xi = useMemo(() => bestXI(effectiveSquad), [effectiveSquad]);
  const xiIds = useMemo(() => new Set(xi.map((p) => p.id)), [xi]);
  const depth = useMemo(() => depthGroups(effectiveSquad), [effectiveSquad]);
  const filteredSquad = useMemo(() => {
    const min = ratingFilter === "80+" ? 80 : ratingFilter === "75+" ? 75 : ratingFilter === "70+" ? 70 : 0;
    return [...effectiveSquad]
      .filter((p) => (posFilter === "Semua" ? true : p.position === posFilter))
      .filter((p) => p.overall >= min)
      .sort((a, b) => b.overall - a.overall);
  }, [effectiveSquad, posFilter, ratingFilter]);
  const selectedPlayer = useMemo(
    () =>
      effectiveSquad.find((p) => p.id === selectedPlayerId) ??
      [...effectiveSquad].sort((a, b) => b.overall - a.overall)[0] ??
      null,
    [effectiveSquad, selectedPlayerId],
  );
  const selectedAxes = useMemo(
    () => (selectedPlayer ? attributeAxes(selectedPlayer.attributes) : null),
    [selectedPlayer],
  );
  const captain = useMemo(
    () => (captainId ? effectiveSquad.find((p) => p.id === captainId) ?? null : null),
    [captainId, effectiveSquad],
  );

  // ---- ROMBAK TOTAL: turunan Taktik (state taktik yang sudah ada) ----
  const effectiveTacticId =
    tacticOverrideId ?? game.activeTacticId ?? game.tactics?.[0]?.id ?? null;
  const activeTactic = useMemo(
    () =>
      game.tactics?.find((t) => t.id === effectiveTacticId) ??
      game.tactics?.[0] ??
      defaultTactic(),
    [game.tactics, effectiveTacticId],
  );
  const hasSavedTactic = (game.tactics?.length ?? 0) > 0;
  // Denah slot: customSlots bila ada; 4-3-3 bawaan bila formasinya 4-3-3;
  // formasi lain belum punya denah tersimpan → null (jujur, bukan ditebak).
  const tacticSlots = useMemo(
    () =>
      activeTactic.customSlots ??
      (activeTactic.formationId === "4-3-3" ? defaultFormation433().slots : null),
    [activeTactic],
  );
  // XI per slot: cocokkan detail posisi dulu, lalu lini, lalu OVR terbaik.
  const xiBySlot = useMemo(() => {
    if (!tacticSlots) return xi.map((p) => p);
    const used = new Set<string>();
    const pool = [...effectiveSquad].sort((a, b) => b.overall - a.overall);
    const pick = (pred: (p: Player) => boolean): Player | null => {
      const found = pool.find((p) => !used.has(p.id) && pred(p));
      if (!found) return null;
      used.add(found.id);
      return found;
    };
    return tacticSlots.map((slot) => {
      const byDetail = pick((p) => p.detail.toUpperCase() === slot.detail.toUpperCase());
      if (byDetail) return byDetail;
      const byLine = pick((p) => p.position === slot.position);
      if (byLine) return byLine;
      return pick(() => true);
    });
  }, [tacticSlots, effectiveSquad, xi]);
  const handleSelectTactic = (id: string) => {
    setTacticOverrideId(id);
    if (onSelectTactic) onSelectTactic(id);
  };

  const handleRecruitment = (patch: Partial<CareerRecruitment>) => {
    if (onRecruitment) onRecruitment(patch);
  };
  const handleFinalise = (t: CompletedTransfer) => {
    if (onFinalise) onFinalise(t);
  };

  return (
    <div data-testid="career-hub">
      {/* HUD atas ala game — SATU Continue + Go To Match (tidak
          diduplikasi di bawah). Nilai + handler sama seperti titlebar
          lama; testid dipertahankan (hub-continue, hub-go-to-match,
          hub-inbox-bell, hub-club-name, hub-date). */}
      <GameHud
        crest={
          clubCrest && game.clubName ? (
            <ClubCrest
              name={game.clubName}
              primary={clubCrest.primary}
              secondary={clubCrest.secondary}
              shape={clubCrest.shape}
              pattern={clubCrest.pattern}
              size={36}
            />
          ) : undefined
        }
        clubName={game.clubName}
        managerName={game.manager.name}
        dateLabel={`${formatGameDate(game.currentDate)} · Musim ${game.season}`}
        budgetLabel={formatEur(game.transferBudget)}
        wageLabel={`Gaji/tahun ${formatEur(game.wageBudget)}`}
        morale={game.squadMorale}
        unread={unread}
        responseNeeded={responseNeeded}
        onInbox={() => setSection("Inbox")}
        onAdvance={onAdvance}
        onGoToMatch={onGoToMatch}
        isMatchDay={isMatchDay}
        goToMatchTitle={
          isMatchDay
            ? "Hari pertandingan — buka daftar laga karier"
            : matchDate
              ? `Bukan hari pertandingan. Laga berikutnya ${formatGameDate(matchDate)}.`
              : "Belum ada jadwal pertandingan."
        }
        goToMatchNote={
          !game.clubId
            ? "Pilih klub dulu untuk mendapatkan jadwal."
            : next && opponent
              ? `Laga berikutnya: ${formatGameDate(next.date)} — vs ${opponent.name}`
              : next
                ? `Laga berikutnya: ${formatGameDate(next.date)}`
                : seasonFixtures.length > 0
                  ? "Musim selesai — tidak ada laga berikutnya."
                  : "Jadwal belum tersedia — data liga tidak termuat."
        }
      />

      {/* Ringkasan inline sesudah Continue (F1): apa yang berubah. */}
      {advanceNote ? (
        <p
          role="status"
          data-testid="hub-advance-note"
          className="mt-3 rounded-lg border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2 text-sm"
        >
          {advanceNote}
        </p>
      ) : null}

      {/* Navigasi internal game — tab sekunder ala FM Portal. */}
      <nav aria-label="Navigasi karier" className="mt-3">
        <GameTabs
          tabs={SECTIONS.map((s) => ({
            id: s,
            label: s,
            badge: s === "Inbox" ? unread : undefined,
          }))}
          active={section}
          onChange={(id) => setSection(id as HubSection)}
          testId="hub-nav"
        />
      </nav>

      {section === "Home" && (
        <div className="cl-hub-home cl-anim-enter mt-3">
          {responseNeeded > 0 && (
            <div className="cl-response-banner" role="alert">
              <span>
                <strong>Perlu respons</strong> — {responseNeeded} pesan di
                Inbox menunggu responsmu. Keputusanmu mengubah moral skuad,
                kepercayaan dewan, dan suporter.
              </span>
              <button type="button" className="cl-btn-primary" onClick={() => setSection("Inbox")}>
                Buka Inbox
              </button>
            </div>
          )}

          {/* Beranda Klub kaca ala konsep home-glass: kolom kiri =
              Pertandingan Selanjutnya + Klasemen + Target Musim;
              kolom kanan = Dashboard + Performa Tim + Jadwal + Pesan.
              Semua angka dari data karier asli; tanpa angka konsep. */}
          <div className="cl-hub-grid">
            <div className="cl-hub-col cl-stagger">
              {/* Pertandingan Selanjutnya */}
              <section className="cl-glass cl-hub-panel cl-hub-next" aria-label="Pertandingan Selanjutnya">
                <div className="cl-hub-head">
                  <h2 className="cl-hub-title">Pertandingan Selanjutnya</h2>
                  {next ? <span className="cl-date-pill">Pekan {next.round}</span> : null}
                </div>
                {game.clubId && opponent && next ? (
                  <div data-testid="hub-next-fixture">
                    <div className="cl-hub-vs-row">
                      <div className="cl-hub-vs-side">
                        <ClubCrest
                          name={next.homeName}
                          primary={crestColorsForClub(next.homeName).primary}
                          secondary={crestColorsForClub(next.homeName).secondary}
                          shape={crestColorsForClub(next.homeName).shape}
                          pattern={crestColorsForClub(next.homeName).pattern}
                          size={52}
                        />
                        <span className="cl-hub-vs-name">{next.homeName}</span>
                      </div>
                      <span className="cl-hub-vs-pill">VS</span>
                      <div className="cl-hub-vs-side">
                        <ClubCrest
                          name={next.awayName}
                          primary={crestColorsForClub(next.awayName).primary}
                          secondary={crestColorsForClub(next.awayName).secondary}
                          shape={crestColorsForClub(next.awayName).shape}
                          pattern={crestColorsForClub(next.awayName).pattern}
                          size={52}
                        />
                        <span className="cl-hub-vs-name">{next.awayName}</span>
                      </div>
                    </div>
                    <p className="cl-hub-meta-center mt-3">
                      {joinWithSpaces(formatGameDate(next.date), "·", opponent.home ? "Kandang" : "Tandang", "·", game.leagueName ?? "")}
                    </p>
                    {matchStadium ? (
                      <p className="cl-hub-meta-center">{matchStadium}</p>
                    ) : null}
                    <div className="cl-hub-actions">
                      <button type="button" className="cl-btn-ghost" onClick={() => setSection("Competitions")}>
                        Lihat Detail
                      </button>
                      {isMatchDay ? (
                        <button type="button" className="cl-btn-primary" onClick={onGoToMatch} data-testid="hub-next-play">
                          Mainkan Laga Hari Ini
                        </button>
                      ) : (
                        <p className="cl-hub-hint">
                          Tekan Lanjutkan di bar atas untuk memajukan hari hingga hari pertandingan.
                        </p>
                      )}
                    </div>
                  </div>
                ) : !game.clubId ? (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]" data-testid="hub-empty-no-club">
                    Kamu belum terikat klub. Terima tawaran pekerjaan dari Inbox
                    untuk mendapatkan jadwal pertandingan.
                  </p>
                ) : seasonFixtures.length === 0 ? (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]" data-testid="hub-empty-fixtures">
                    Jadwal pertandingan tidak termuat — data liga belum
                    lengkap atau gagal dibaca. Muat ulang halaman; bila
                    tetap kosong, mulai karier baru.
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]" data-testid="hub-empty-season">
                    Musim selesai — tidak ada lagi laga di jadwal musim ini.
                  </p>
                )}
                {legacyPlayedDetails.length > 0 && (
                  <p className="mt-3 text-sm text-[var(--cl-text-2)]" data-testid="hub-legacy-played">
                    Sudah dimainkan di karier lama ({legacyPlayedDetails.length}{" "}
                    laga): {legacyPlayedDetails.join("; ")}. Leg kandang/tandang
                    yang sama tidak bisa dimainkan ulang; leg sebaliknya tetap
                    bisa dimainkan. Skor lamanya tidak tersimpan, jadi tidak
                    ditampilkan.
                  </p>
                )}
                {legacyUnmappedCount > 0 && (
                  <p className="mt-1 text-sm text-[var(--cl-text-2)]" data-testid="hub-legacy-unmapped">
                    {legacyUnmappedCount} laga lama tidak bisa dipetakan ke
                    jadwal musim ini — skor lamanya tidak tersimpan, jadi laga
                    itu tidak ditandai sudah dimainkan.
                  </p>
                )}
              </section>

              {/* Klasemen */}
              <section className="cl-glass cl-hub-panel" aria-label={`Klasemen ${game.leagueName ?? "Liga"}`}>
                <div className="cl-hub-head">
                  <h2 className="cl-hub-title">Klasemen {game.leagueName ?? "Liga"}</h2>
                  <span className="cl-date-pill">{game.season}</span>
                </div>
                {table.length > 0 ? (
                  <div className="cl-hub-table-scroll">
                    <table className="cl-dense-table">
                      <thead>
                        <tr>
                          <th className="num">Pos</th>
                          <th>Klub</th>
                          <th className="num" title="Main">M</th>
                          <th className="num" title="Menang">Mn</th>
                          <th className="num" title="Seri">S</th>
                          <th className="num" title="Kalah">K</th>
                          <th className="num">Poin</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tableRows.map((r) => {
                          const rc = crestColorsForClub(r.name);
                          const pos = table.findIndex((x) => x.clubId === r.clubId) + 1;
                          return (
                            <tr key={r.clubId} className={r.clubId === game.clubId ? "cl-hub-own-row" : ""}>
                              <td className="num">{pos}</td>
                              <td>
                                <span className="cl-hub-club-cell">
                                  <ClubCrest name={r.name} primary={rc.primary} secondary={rc.secondary} shape={rc.shape} pattern={rc.pattern} size={20} />
                                  <span className="cl-hub-club-name">{r.name}</span>
                                </span>
                              </td>
                              <td className="num">{r.played}</td>
                              <td className="num">{r.won}</td>
                              <td className="num">{r.drawn}</td>
                              <td className="num">{r.lost}</td>
                              <td className="num font-bold">{r.points}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">Belum ada klasemen — pilih klub dulu.</p>
                )}
                <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                  Hasilmu hanya dari laga yang kamu mainkan; hasil antar klub lain disimulasikan deterministik oleh mesin game — bukan hasil resmi liga.
                </p>
                <button type="button" className="cl-btn-ghost mt-2" onClick={() => setSection("Competitions")}>
                  Lihat klasemen lengkap
                </button>
              </section>

              {/* Target Musim Ini */}
              <section className="cl-glass cl-hub-panel" aria-label="Target musim ini">
                <p className="cl-section-label">Target Musim Ini</p>
                {game.objectives.length > 0 ? (
                  <ul className="mt-2 grid gap-2">
                    {game.objectives.map((o) => (
                      <li key={o.id} className="cl-hub-obj">
                        <span className="cl-hub-obj-dot" data-done={o.done ? "true" : "false"} aria-hidden="true" />
                        <span className="text-sm">{o.text}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">Belum ada target musim ini.</p>
                )}
              </section>
            </div>

            <div className="cl-hub-col cl-stagger">
              {/* Dashboard */}
              <section className="cl-glass cl-hub-panel" aria-label="Dashboard klub">
                <div className="cl-hub-dash-top">
                  <div className="min-w-0 flex-1">
                    <p className="cl-section-label">Dashboard</p>
                    <h2 className="cl-hub-club">{game.clubName ?? "Tanpa Klub"}</h2>
                    <p className="cl-hub-meta">
                      {joinWithSpaces(game.leagueName ?? "Liga", "·", `Musim ${game.season}`)}
                    </p>
                    <p className="cl-hub-meta">{formatGameDate(game.currentDate)}</p>
                  </div>
                  <div className="cl-coach-bust" style={{ width: 64, height: 64 }}>
                    <CoachAvatar
                      manager={{
                        skinTone: game.manager.skinTone,
                        hairStyle: game.manager.hairStyle,
                        hairColor: game.manager.hairColor,
                        outfit: game.manager.outfit,
                        heightCm: game.manager.heightCm,
                        build: game.manager.build,
                        avatarPhoto: game.manager.avatarPhoto ?? null,
                      }}
                      quality="low"
                      framing="bust"
                    />
                  </div>
                </div>
                <div className="cl-hub-coach">
                  <p className="cl-section-label">Pelatih Kepala</p>
                  <p className="truncate font-black" data-testid="hub-manager-name">{game.manager.name}</p>
                  <p className="text-xs text-[var(--cl-text-2)]">
                    {joinWithSpaces(game.manager.license, "·", game.manager.experience)}
                  </p>
                  <p className="text-xs text-[var(--cl-text-2)]">
                    Reputasi: {game.manager.reputation}
                  </p>
                </div>
                <dl className="mt-3 grid gap-1">
                  <div className="cl-hub-kv"><dt>Anggaran transfer</dt><dd className="font-bold" data-testid="hub-transfer-budget">{formatEur(game.transferBudget)}</dd></div>
                  <div className="cl-hub-kv"><dt>Gaji/tahun</dt><dd className="font-bold">{formatEur(game.wageBudget)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                  Angka keuangan adalah estimasi game, bukan data resmi klub.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/game/dressing-room" prefetch className="cl-btn-ghost" data-testid="hub-dressing-room">
                    Buka Ruang Ganti
                  </Link>
                  <button type="button" className="cl-btn-ghost" onClick={() => setSection("Development")}>
                    Buka Training
                  </button>
                </div>
              </section>

              {/* Performa Tim */}
              <section className="cl-glass cl-hub-panel" aria-label="Performa tim">
                <div className="cl-hub-head">
                  <h2 className="cl-hub-title">Performa Tim</h2>
                </div>
                <div className="cl-hub-stats">
                  <div className="cl-hub-stat">
                    <p className="cl-hub-stat-label">Posisi Klasemen</p>
                    <p className="cl-hub-stat-num">{position > 0 ? `#${position}` : "—"}</p>
                    <p className="cl-hub-stat-sub">{game.leagueName ?? "Liga"}</p>
                  </div>
                  <div className="cl-hub-stat">
                    <p className="cl-hub-stat-label">Poin</p>
                    <p className="cl-hub-stat-num">{ownRow ? ownRow.points : "—"}</p>
                    <p className="cl-hub-stat-sub">{ownRow ? `dari ${ownRow.played} laga` : "belum ada laga"}</p>
                  </div>
                  <div className="cl-hub-stat">
                    <p className="cl-hub-stat-label">Moral Tim</p>
                    <p className="cl-hub-stat-num">
                      <span data-testid="hub-squad-morale">{game.squadMorale}<span className="cl-hub-stat-unit">/100</span></span>
                    </p>
                    <p className="cl-hub-stat-sub">{moraleLabel(game.squadMorale)}</p>
                  </div>
                </div>
                {position > 0 ? (
                  <p className="mt-2 text-sm font-bold" data-testid="hub-league-position">
                    {formatLeaguePosition(position, table.length, ownRow?.points ?? 0, ownRow?.played ?? 0, leaguePlayed)}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]" data-testid="hub-league-position">
                    Belum ada klasemen — pilih klub dulu.
                  </p>
                )}
                <dl className="mt-3 grid gap-1">
                  <div className="cl-hub-kv"><dt>Kepercayaan dewan</dt><dd><strong data-testid="hub-board-confidence">{game.boardConfidence}/100</strong></dd></div>
                  <div className="cl-hub-kv"><dt>Kepercayaan suporter</dt><dd><strong data-testid="hub-supporter-confidence">{game.supporterConfidence}/100</strong></dd></div>
                </dl>
                <p className="mt-2 text-sm" data-testid="hub-morale-effect">
                  Efek moral skuad ({game.squadMorale}/100):{" "}
                  <strong>
                    {moraleModifier > 0 ? `+${moraleModifier}` : moraleModifier} OVR efektif
                  </strong>{" "}
                  untuk semua pemain — moral naik/turun lewat pilihan respons di Inbox.
                </p>
                <p className="mt-1 text-sm text-[var(--cl-text-2)]" data-testid="hub-availability">
                  {effectiveSquad.length === 0
                    ? "Skuad belum dimuat."
                    : `${fitCount} dari ${effectiveSquad.length} pemain fit (fitness ≥ 70).`}
                </p>
              </section>

              {/* Jadwal Mendatang */}
              <section className="cl-glass cl-hub-panel" aria-label="Jadwal mendatang">
                <div className="cl-hub-head">
                  <h2 className="cl-hub-title">Jadwal Mendatang</h2>
                </div>
                {upcoming.length > 1 ? (
                  <ul className="grid gap-1 text-sm" data-testid="hub-upcoming-fixtures">
                    {upcoming.slice(1).map((f, i) => {
                      const opp = game.clubId ? opponentOf(f, game.clubId) : null;
                      return (
                        <li key={f.id} className="cl-hub-fixture">
                          <span className="min-w-0">
                            {formatGameDate(f.date)} · Pekan {f.round} ·{" "}
                            {opp
                              ? `vs ${opp.name} (${opp.home ? "Kandang" : "Tandang"})`
                              : formatFixture(f.homeName, f.awayName)}
                          </span>
                          {i === 0 ? <span className="cl-hub-pill-soft">Akan Datang</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-[var(--cl-text-2)]" data-testid="hub-upcoming-fixtures">
                    Tidak ada laga mendatang di jadwal musim ini.
                  </p>
                )}
                <button type="button" className="cl-btn-ghost mt-3" onClick={() => setSection("Competitions")}>
                  Lihat jadwal lengkap
                </button>
              </section>

              {/* Pesan Masuk */}
              <section className="cl-glass cl-hub-panel" aria-label="Pesan masuk">
                <div className="cl-hub-head">
                  <h2 className="cl-hub-title">Pesan Masuk</h2>
                  {unread > 0 ? (
                    <span className="cl-hub-badge" aria-label={`${unread} belum dibaca`}>{unread}</span>
                  ) : null}
                </div>
                {game.inbox.length > 0 ? (
                  <ul className="grid gap-2">
                    {game.inbox.slice(0, 3).map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          className="cl-portal-msg"
                          onClick={() => setSection("Inbox")}
                        >
                          <span
                            className="cl-inbox-avatar"
                            style={{ background: TOPIC_COLORS[m.category], color: "#101613" }}
                            aria-hidden="true"
                          >
                            {INBOX_SENDERS[m.category].initials}
                          </span>
                          <span className="min-w-0 flex-1 text-left">
                            <span className="block truncate text-sm font-bold">{m.title}</span>
                            <span className="block text-xs text-[var(--cl-text-2)]">
                              {joinWithSpaces(INBOX_SENDERS[m.category].name, "·", formatGameDate(m.date))}
                            </span>
                            {needsResponse(m) && (
                              <span className="cl-career-tag cl-career-tag-response mt-1">
                                Perlu respons
                              </span>
                            )}
                          </span>
                          {!m.read && <span className="cl-hub-unread-dot" aria-label="Belum dibaca" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[var(--cl-text-2)]">Belum ada pesan.</p>
                )}
                <button
                  type="button"
                  className="cl-btn-ghost mt-3"
                  onClick={() => setSection("Inbox")}
                >
                  Buka Inbox ({unread} belum dibaca)
                </button>
              </section>
            </div>
          </div>
        </div>
      )}

      {section === "Inbox" && (
        <div className="mt-3">
          <InboxPanel game={game} onChoose={onChoose} onOpen={onOpen} />
        </div>
      )}

      {section === "Club" && (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <section className="cl-career-panel">
            <div className="flex items-center gap-3">
              {clubCrest && game.clubName && (
                <ClubCrest
                  name={game.clubName}
                  primary={clubCrest.primary}
                  secondary={clubCrest.secondary}
                  shape={clubCrest.shape}
                  pattern={clubCrest.pattern}
                  size={56}
                />
              )}
              <h2 className="cl-h2">Informasi Klub</h2>
            </div>
            {club ? (
              <dl className="mt-3 grid gap-2">
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Nama</dt><dd className="font-bold">{club.name}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Stadion</dt><dd className="font-bold">{club.stadium}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Negara</dt><dd className="font-bold"><span className="flex items-center gap-2"><FlagChip code={countryCodeFor(club.country)} name={club.country} />{club.country}</span></dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Reputasi</dt><dd className="font-bold">{club.reputation}/100</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Keuangan</dt><dd className="font-bold">{club.finances}/100</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Fasilitas</dt><dd className="font-bold">{club.facilities}/100</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Rival</dt><dd className="font-bold">{club.rival || "—"}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Target dewan</dt><dd className="font-bold">{club.boardTarget}</dd></div>
              </dl>
            ) : (
              <p className="mt-3 text-sm text-[var(--cl-text-2)]">Belum ada klub.</p>
            )}
            <p className="mt-3 text-xs text-[var(--cl-text-3)]">
              Data klub dari database riset COACHLINE musim 2026/27.
            </p>
          </section>
          <section className="cl-career-panel">
            <h2 className="cl-h2">Keuangan</h2>
            <dl className="mt-3 grid gap-2">
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Anggaran transfer</dt><dd className="font-bold">{formatEur(game.transferBudget)}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Anggaran gaji/tahun</dt><dd className="font-bold">{formatEur(game.wageBudget)}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Aturan finansial</dt><dd className="font-bold">FFP {game.financialRules.ffp}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Mode anggaran</dt><dd className="font-bold">{game.financialRules.transferBudgetMode}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-[var(--cl-text-3)]">
              Angka keuangan adalah estimasi game, bukan data resmi klub.
            </p>
          </section>
          <section className="cl-career-panel">
            <p className="cl-section-label">Fasilitas &amp; Suporter</p>
            <dl className="mt-3 grid gap-2">
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Stadion</dt><dd className="font-bold">{club?.stadium ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Fasilitas latihan</dt><dd className="font-bold">{club ? `${club.facilities}/100` : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Kepercayaan suporter</dt><dd className="font-bold">{game.supporterConfidence}/100</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Kepercayaan dewan</dt><dd className="font-bold">{game.boardConfidence}/100</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Target dewan</dt><dd className="font-bold">{club?.boardTarget ?? "—"}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-[var(--cl-text-3)]">
              Akademi &amp; youth intake belum punya fasilitas sendiri di karier ini — lihat Training → Akademi untuk status jujurnya.
            </p>
          </section>
          <section className="cl-career-panel">
            <p className="cl-section-label">Staf &amp; Medis</p>
            <div className="cl-unavailable mt-2">
              <span className="cl-unavailable-tag">Belum tersedia</span>
              <p>
                Daftar staf (asisten, pelatih kiper, analis, fisio, dokter
                tim) serta ruang medis (cedera, pemulihan, risiko cedera)
                belum ada di karier ini — tidak ada data staf/cedera yang
                tersimpan, jadi tidak ada yang ditampilkan. Kondisi pemain
                (fit, moral, ketajaman) bisa dilihat di Skuad.
              </p>
            </div>
            <dl className="mt-3 grid gap-2">
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Pemain fit (fitness ≥ 70)</dt><dd className="font-bold">{fitCount} dari {effectiveSquad.length}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Moral skuad</dt><dd className="font-bold">{game.squadMorale}/100</dd></div>
            </dl>
          </section>
        </div>
      )}

      {section === "Squad" && (
        <div className="mt-3">
          <div className="cl-glass cl-topbar">
            <div className="cl-topbar-title">
              <h2>Skuad — {game.clubName ?? "Tanpa Klub"}</h2>
              <p className="cl-topbar-sub">
                {effectiveSquad.length} pemain · OVR efektif sudah termasuk efek moral skuad ({moraleModifier > 0 ? `+${moraleModifier}` : moraleModifier})
              </p>
            </div>
            <span className="cl-date-pill">{game.season}</span>
          </div>
          <div className="mt-3">
            <GameTabs
              tabs={[
                { id: "skuad", label: "Skuad" },
                { id: "kedalaman", label: "Kedalaman" },
                { id: "cadangan", label: "Cadangan" },
              ]}
              active={squadTab}
              onChange={(id) => setSquadTab(id as typeof squadTab)}
              testId="squad-tab"
            />
          </div>

          {/* Best XI + polygon atribut (data atribut pemain yang sudah ada). */}
          <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_280px]">
            <section className="cl-career-panel">
              <p className="cl-section-label">Best XI — 4-3-3 (OVR tertinggi per lini)</p>
              {xi.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--cl-text-2)]">Skuad belum dimuat atau klub belum dipilih.</p>
              ) : (
                <ul className="cl-tactic-xi mt-2">
                  {xi.map((p, i) => (
                    <li key={p.id} className="cl-tactic-xi-row">
                      <span className="cl-pos">{["GK", "LB", "CB", "CB", "RB", "CM", "CDM", "CM", "LW", "ST", "RW"][i] ?? p.detail}</span>
                      <span className="cl-xi-name">{p.number ? `#${p.number} ` : ""}{p.name}</span>
                      <span className="text-[var(--cl-text-2)]">{p.detail}</span>
                      <span className={ratingPillClass(p.overall)}>{p.overall}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="cl-career-panel">
              <p className="cl-section-label">Polygon Atribut</p>
              {selectedPlayer && selectedAxes ? (
                <>
                  <p className="mt-2 text-sm font-bold">{selectedPlayer.name} <span className="font-normal text-[var(--cl-text-2)]">({selectedPlayer.detail} · OVR {selectedPlayer.overall})</span></p>
                  <AttributePolygon axes={selectedAxes} />
                  <dl className="mt-1">
                    {([
                      ["Teknik", selectedAxes.teknik],
                      ["Menyerang", selectedAxes.menyerang],
                      ["Bertahan", selectedAxes.bertahan],
                      ["Fisik", selectedAxes.fisik],
                      ["Mental", selectedAxes.mental],
                      ["Kecepatan", selectedAxes.kecepatan],
                    ] as const).map(([label, v]) => (
                      <div key={label} className="cl-kv"><dt>{label}</dt><dd>{v}</dd></div>
                    ))}
                  </dl>
                  <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                    Atribut adalah estimasi game dari database 2026/27. Klik baris pemain di tabel untuk melihat polygon-nya.
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-[var(--cl-text-2)]">Pilih pemain di tabel untuk melihat polygon atributnya.</p>
              )}
            </section>
          </div>

          {squadTab === "kedalaman" && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(["GK", "DF", "MF", "FW"] as const).map((line) => (
                <section key={line} className="cl-career-panel">
                  <p className="cl-section-label">{line === "GK" ? "Kiper" : line === "DF" ? "Bertahan" : line === "MF" ? "Tengah" : "Serang"} — {depth[line].length} pemain</p>
                  <ul className="mt-2 grid gap-1 text-sm">
                    {depth[line].slice(0, 5).map((p) => (
                      <li key={p.id} className="flex justify-between gap-2">
                        <span className="min-w-0 truncate">{p.name} <span className="text-[var(--cl-text-3)]">({p.detail})</span></span>
                        <span className={ratingPillClass(p.overall)}>{p.overall}</span>
                      </li>
                    ))}
                    {depth[line].length === 0 && (
                      <li className="text-[var(--cl-text-2)]">Tidak ada pemain di lini ini.</li>
                    )}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {squadTab === "cadangan" && (
            <section className="cl-career-panel mt-3">
              <p className="cl-section-label">Cadangan — di luar Best XI ({effectiveSquad.length - xi.length} pemain)</p>
              <ul className="cl-tactic-xi mt-2">
                {[...effectiveSquad]
                  .filter((p) => !xiIds.has(p.id))
                  .sort((a, b) => b.overall - a.overall)
                  .map((p) => (
                    <li key={p.id} className="cl-tactic-xi-row">
                      <span className="cl-pos">{p.detail}</span>
                      <span className="cl-xi-name">{p.name}</span>
                      <span className="text-[var(--cl-text-2)]">Fit {p.fitness}</span>
                      <span className={ratingPillClass(p.overall)}>{p.overall}</span>
                    </li>
                  ))}
                {effectiveSquad.length - xi.length <= 0 && (
                  <li className="text-sm text-[var(--cl-text-2)]">Semua pemain masuk Best XI — tidak ada cadangan.</li>
                )}
              </ul>
            </section>
          )}

          {squadTab === "skuad" && (
          <div className="mt-3 cl-career-panel">
          <div className="cl-pill-row" role="group" aria-label="Filter posisi">
            {(["Semua", "GK", "DF", "MF", "FW"] as const).map((pos) => (
              <button key={pos} type="button" className="cl-pill" aria-pressed={posFilter === pos} onClick={() => setPosFilter(pos)}>
                {pos === "Semua" ? "Semua Posisi" : pos}
              </button>
            ))}
            <span className="mx-1 hidden self-center text-[var(--cl-text-3)] sm:inline">·</span>
            {(["Semua", "80+", "75+", "70+"] as const).map((r) => (
              <button key={r} type="button" className="cl-pill" aria-pressed={ratingFilter === r} onClick={() => setRatingFilter(r)}>
                {r === "Semua" ? "Semua Rating" : `OVR ${r}`}
              </button>
            ))}
          </div>
          {effectiveSquad.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">Skuad belum dimuat atau klub belum dipilih.</p>
          ) : filteredSquad.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">Tidak ada pemain yang cocok dengan filter ini.</p>
          ) : (
            <div className="cl-table-scroll mt-3">
            <table className="cl-dense-table">
              <thead>
                <tr>
                  <th className="num">#</th>
                  <th>Pemain</th>
                  <th>Pos</th>
                  <th className="num">OVR</th>
                  <th className="num">Efektif</th>
                  <th className="num">Fit</th>
                  <th className="num">Moral</th>
                  <th className="num">Nilai Pasar</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredSquad.map((p, idx) => {
                  const recruited = recruitedIds.has(p.id);
                  const effective = Math.max(1, Math.min(99, p.overall + moraleModifier));
                  return (
                    <tr
                      key={p.id}
                      className={selectedPlayer?.id === p.id ? "cl-row-selected" : ""}
                      onClick={() => setSelectedPlayerId(p.id)}
                      style={{ cursor: "pointer" }}
                    >
                      <td className="num">{idx + 1}</td>
                      <td>
                        <Link
                          href={`/players/${encodeURIComponent(p.id)}?shell=1`}
                          className="flex items-center gap-2"
                          title={`Buka profil ${p.name}`}
                          aria-label={`Buka profil ${p.name}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <PlayerAvatar
                            name={p.name}
                            playerId={p.id}
                            position={positionForDetail(p.detail)}
                            number={p.number ?? undefined}
                            size={36}
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {p.number ? `#${p.number} ` : ""}{p.name}
                            {captainId === p.id ? " (C)" : ""}
                          </span>
                        </Link>
                      </td>
                      <td>
                        {p.detail} <span className="text-[var(--cl-text-3)]">· {p.nationality}</span>
                      </td>
                      <td className="num"><span className={ratingPillClass(p.overall)}>{p.overall}</span></td>
                      <td className="num font-bold">{effective}</td>
                      <td className="num">{p.fitness}</td>
                      <td className="num">{p.morale}</td>
                      <td className="num">{formatEur(p.marketValue)}</td>
                      <td>
                        {recruited ? (
                          <span className="font-bold text-[var(--cl-pitch-bright)]">Direkrut</span>
                        ) : (
                          <span className="text-[var(--cl-text-3)]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
          <p className="mt-2 text-xs text-[var(--cl-text-3)]">
            OVR efektif = OVR + efek moral skuad ({moraleModifier > 0 ? `+${moraleModifier}` : moraleModifier} saat ini).
            Moral berubah lewat pilihan respons di Inbox. Klik baris pemain untuk melihat polygon atributnya.
          </p>
          <p className="mt-3 text-xs text-[var(--cl-text-3)]">
            Rating/overall dan nilai pasar adalah estimasi game. Detail skuad lengkap tetap
            tersedia di halaman Skuad Phase 1.
          </p>
          <Link href="/squad?shell=1" prefetch className="cl-btn-ghost mt-3 inline-block">Buka Skuad (Phase 1)</Link>
          </div>
          )}
        </div>
      )}

      {section === "Competitions" && (
        <div className="mt-3 grid gap-3">
        <div className="cl-career-panel">
          <p className="cl-section-label">Klasemen {game.leagueName ?? "Liga"}</p>
          <p className="mt-1 text-xs text-[var(--cl-text-2)]">
            Klasemen musim berjalan: mulai 0 poin semua. Hasilmu hanya dari
            laga yang kamu mainkan; hasil antar klub lain disimulasikan
            deterministik oleh mesin game (stabil per pekan) — bukan hasil
            resmi liga.
            {game.migratedFromLegacy
              ? " Klasemen parsial dari karier lamamu ikut dibawa sebagai titik awal."
              : ""}
          </p>
          {table.length > 0 ? (
            <table className="cl2-table mt-3">
              <thead>
                <tr className="text-left text-[var(--cl-text-2)]">
                  <th className="py-1">#</th><th>Klub</th><th title="Main">Main</th><th title="Menang">Mng</th><th title="Seri">S</th><th title="Kalah">K</th><th>Poin</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r, i) => {
                  const rc = crestColorsForClub(r.name);
                  return (
                    <tr key={r.clubId} className={r.clubId === game.clubId ? "cl2-row-own" : ""}>
                      <td className="py-1">{i + 1}</td>
                      <td>
                        <span className="flex items-center gap-2">
                          <ClubCrest name={r.name} primary={rc.primary} secondary={rc.secondary} shape={rc.shape} pattern={rc.pattern} size={22} />
                          {r.name}
                        </span>
                      </td>
                      <td>{r.played}</td>
                      <td>{r.won}</td>
                      <td>{r.drawn}</td>
                      <td>{r.lost}</td>
                      <td>{r.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">Klasemen belum tersedia — pilih klub dulu.</p>
          )}
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <section className="cl-career-panel">
            <p className="cl-section-label">Jadwal &amp; Hasil</p>
            {upcoming.length > 0 ? (
              <ul className="mt-2 grid gap-1 text-sm">
                {upcoming.slice(0, 6).map((f) => (
                  <li key={f.id} className="flex justify-between gap-2">
                    <span>Pekan {f.round}: {formatFixture(f.homeName, f.awayName)}</span>
                    <span className="text-[var(--cl-text-2)]">{formatGameDate(f.date)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">Tidak ada laga tersisa di jadwal musim ini.</p>
            )}
            <p className="mt-2 text-xs text-[var(--cl-text-3)]">
              Hasil laga yang kamu mainkan tercatat di log karier; hasil antar klub lain disimulasikan deterministik oleh mesin game.
            </p>
          </section>
          <section className="cl-career-panel">
            <p className="cl-section-label">Top Skor</p>
            <div className="cl-unavailable mt-2">
              <span className="cl-unavailable-tag">Belum tersedia</span>
              <p>
                Pencetak gol per laga belum dicatat di karier ini — mesin
                laga menyimpan skor, bukan daftar pencetak gol, jadi tidak
                ada top skor yang bisa ditampilkan dengan jujur.
              </p>
            </div>
          </section>
          <section className="cl-career-panel">
            <p className="cl-section-label">Piala &amp; Kontinental</p>
            <div className="cl-unavailable mt-2">
              <span className="cl-unavailable-tag">Belum tersedia</span>
              <p>
                Kompetisi piala dan kontinental (serta undian/cup draws dan
                berita dunia) belum ada di musim karier ini — jadwal karier
                hanya berisi liga. Liga, jadwal, dan klasemen di atas adalah
                cakupan kompetisi yang sudah berjalan.
              </p>
            </div>
          </section>
        </div>
        </div>
      )}

      {section === "Manager" && (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <section className="cl-career-panel">
            <div className="flex items-center gap-3">
              <div className="cl-coach-bust">
                <CoachAvatar
                  manager={{
                    skinTone: game.manager.skinTone,
                    hairStyle: game.manager.hairStyle,
                    hairColor: game.manager.hairColor,
                    outfit: game.manager.outfit,
                    heightCm: game.manager.heightCm,
                    build: game.manager.build,
                    avatarPhoto: game.manager.avatarPhoto ?? null,
                  }}
                  quality="low"
                  framing="bust"
                />
              </div>
              <h2 className="cl-h2">Profil Manajer</h2>
            </div>
            <dl className="mt-3 grid gap-2">
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Nama</dt><dd className="font-bold">{game.manager.name}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Umur</dt><dd className="font-bold">{game.manager.age} tahun</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Kewarganegaraan</dt><dd className="font-bold">{game.manager.nationality}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Lisensi</dt><dd className="font-bold">{game.manager.license}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Pengalaman</dt><dd className="font-bold">{game.manager.experience}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Reputasi</dt><dd className="font-bold">{game.manager.reputation}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Gaya</dt><dd className="font-bold">{game.coachingStyle.leadership} · {game.coachingStyle.philosophy}</dd></div>
            </dl>
          </section>
          <section className="cl-career-panel">
            <h2 className="cl-h2">Riwayat Karier (Log)</h2>
            <ul className="mt-3 grid gap-1 text-sm">
              {[...game.log].slice(-10).reverse().map((l, i) => (
                <li key={i} className="text-[var(--cl-text-2)]">
                  <span className="font-semibold text-[var(--cl-text)]">{formatGameDate(l.date)}</span> — {l.text}
                </li>
              ))}
            </ul>
          </section>
          <section className="cl-career-panel">
            <p className="cl-section-label">Lamar Pekerjaan</p>
            {game.clubId ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                Kamu sedang melatih {game.clubName ?? "sebuah klub"} — tawaran pekerjaan baru masuk lewat Inbox (dari dewan klub lain) dan bisa diterima atau ditolak di sana. Reputasimu saat ini: <strong className="text-[var(--cl-text)]">{game.manager.reputation}</strong>.
              </p>
            ) : (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                Kamu sedang menganggur — tawaran pekerjaan masuk lewat Inbox. Terima satu tawaran untuk mendapatkan klub, jadwal, dan skuad. Reputasimu saat ini: <strong className="text-[var(--cl-text)]">{game.manager.reputation}</strong>.
              </p>
            )}
            <button type="button" className="cl-btn-ghost mt-3" onClick={() => setSection("Inbox")}>
              Buka Inbox — lihat tawaran →
            </button>
          </section>
        </div>
      )}

      {(section === "Transfers" || section === "Scouting") && (
        <div className="mt-3">
          <RecruitmentHub
            game={game}
            club={club}
            squad={squad}
            onRecruitment={handleRecruitment}
            onFinalise={handleFinalise}
          />
        </div>
      )}

      {section === "Tactics" && (
        <div className="mt-3">
          <div className="cl-glass cl-topbar">
            <div className="cl-topbar-title">
              <h2>Taktik — {activeTactic.name}</h2>
              <p className="cl-topbar-sub">
                Formasi {activeTactic.formationId} · Mentalitas {game.coachingStyle.mentality} · Pressing {game.coachingStyle.pressing}
                {hasSavedTactic ? "" : " · Taktik bawaan 4-3-3 (belum ada taktik tersimpan)"}
              </p>
            </div>
            <span className="cl-date-pill">{activeTactic.formationId}</span>
          </div>
          <div className="mt-3">
            <GameTabs
              tabs={[
                { id: "formasi", label: "Formasi" },
                { id: "bentuk", label: "Bentuk" },
                { id: "pertahanan", label: "Pertahanan" },
                { id: "serangan", label: "Serangan" },
                { id: "bola-mati", label: "Bola Mati" },
                { id: "kapten", label: "Kapten" },
              ]}
              active={tacticTab}
              onChange={(id) => setTacticTab(id as typeof tacticTab)}
              testId="tactic-tab"
            />
          </div>

          {/* Lapangan kiri + daftar pemain kanan (flex, tanpa tinggi tetap). */}
          <div className="cl-tactic-layout mt-3">
            <div className="cl-tactic-pitch">
              <div className="cl-pitch-wrap" data-testid="tactic-pitch" aria-label={`Denah formasi ${activeTactic.formationId}`}>
                <PitchLines orientation="horizontal" />
                {tacticSlots ? (
                  xiBySlot.map((p, i) => {
                    const slot = tacticSlots[i];
                    if (!p || !slot) return null;
                    return (
                      <span
                        key={`${slot.detail}-${p.id}`}
                        className="cl-pitch-dot"
                        style={{ left: `${slot.y}%`, top: `${slot.x}%` }}
                        title={`${p.name} (${slot.detail})`}
                      >
                        <span className="cl-pitch-dot-ball">{p.number ?? slot.detail}</span>
                        <span className="cl-pitch-dot-name">{p.name.split(" ").slice(-1)[0]}</span>
                      </span>
                    );
                  })
                ) : (
                  <p className="absolute inset-x-0 bottom-2 z-[3] px-3 text-center text-xs font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                    Denah formasi {activeTactic.formationId} belum tersimpan — buka editor taktik untuk melihat denah lengkap.
                  </p>
                )}
              </div>
              <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                Denah memakai slot taktik yang tersimpan ({hasSavedTactic ? "dari editor taktik" : "bawaan 4-3-3"}).
                Susunan XI di bawah ini dari skuad kariermu, bukan tim lawan.
              </p>
            </div>
            <div className="cl-tactic-side">
              <section className="cl-career-panel">
                <p className="cl-section-label">Starting XI — {activeTactic.formationId}</p>
                <ul className="cl-tactic-xi mt-2">
                  {(tacticSlots ? xiBySlot : xi).map((p, i) => (
                    <li key={p ? p.id : `kosong-${i}`} className="cl-tactic-xi-row">
                      <span className="cl-pos">{tacticSlots?.[i]?.detail ?? p?.detail ?? "—"}</span>
                      <span className="cl-xi-name">{p ? p.name : "Slot kosong — skuad kurang pemain"}</span>
                      {p ? <span className={ratingPillClass(p.overall)}>{p.overall}</span> : null}
                    </li>
                  ))}
                </ul>
                <Link href="/tactics?shell=1" prefetch className="cl-btn-primary mt-3 inline-block">
                  Buka Editor Taktik (Phase 2)
                </Link>
              </section>
            </div>
          </div>

          {/* Isi tab taktik — dari state taktik & gaya melatih yang sudah ada. */}
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <section className="cl-career-panel">
              {tacticTab === "formasi" && (
                <>
                  <p className="cl-section-label">Formasi</p>
                  <dl className="mt-2">
                    <div className="cl-kv"><dt>Taktik aktif</dt><dd>{activeTactic.name}</dd></div>
                    <div className="cl-kv"><dt>Formasi</dt><dd>{activeTactic.formationId}</dd></div>
                    <div className="cl-kv"><dt>Peran terisi</dt><dd>{Object.keys(activeTactic.roles ?? {}).length} dari 11 slot</dd></div>
                    <div className="cl-kv"><dt>Instruksi individu</dt><dd>{Object.keys(activeTactic.individualInstructions ?? {}).length} pemain</dd></div>
                  </dl>
                  <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                    Formasi lain (4-2-3-1, 4-4-2, 3-5-2, dst.) dibuat di editor taktik — daftar di bawah ini hanya yang sudah tersimpan di karier ini.
                  </p>
                </>
              )}
              {tacticTab === "bentuk" && (
                <>
                  <p className="cl-section-label">Bentuk — saat menguasai bola</p>
                  <dl className="mt-2">
                    <div className="cl-kv"><dt>Mentalitas</dt><dd>{game.coachingStyle.mentality}</dd></div>
                    <div className="cl-kv"><dt>Filosofi</dt><dd>{game.coachingStyle.philosophy}</dd></div>
                    <div className="cl-kv"><dt>Kepemimpinan</dt><dd>{game.coachingStyle.leadership}</dd></div>
                    <div className="cl-kv"><dt>Lebar serangan</dt><dd>{activeTactic.teamInstructions.inPossession.width}</dd></div>
                    <div className="cl-kv"><dt>Tempo</dt><dd>{activeTactic.teamInstructions.inPossession.tempo}</dd></div>
                    <div className="cl-kv"><dt>Arah umpan</dt><dd>{activeTactic.teamInstructions.inPossession.passingDirectness}</dd></div>
                    <div className="cl-kv"><dt>Bangun serangan</dt><dd>{activeTactic.teamInstructions.inPossession.buildUp}</dd></div>
                  </dl>
                </>
              )}
              {tacticTab === "pertahanan" && (
                <>
                  <p className="cl-section-label">Pertahanan — tanpa bola</p>
                  <dl className="mt-2">
                    <div className="cl-kv"><dt>Garis bertahan</dt><dd>{activeTactic.teamInstructions.outOfPossession.defensiveLine}</dd></div>
                    <div className="cl-kv"><dt>Garis pressing</dt><dd>{activeTactic.teamInstructions.outOfPossession.lineOfEngagement}</dd></div>
                    <div className="cl-kv"><dt>Intensitas pressing</dt><dd>{activeTactic.teamInstructions.outOfPossession.pressingIntensity} ({game.coachingStyle.pressing})</dd></div>
                    <div className="cl-kv"><dt>Jebakan offside</dt><dd>{activeTactic.teamInstructions.outOfPossession.offsideTrap ? "Aktif" : "Mati"}</dd></div>
                    <div className="cl-kv"><dt>Tackling</dt><dd>{activeTactic.teamInstructions.outOfPossession.tackling}</dd></div>
                  </dl>
                </>
              )}
              {tacticTab === "serangan" && (
                <>
                  <p className="cl-section-label">Serangan — transisi &amp; penyelesaian</p>
                  <dl className="mt-2">
                    <div className="cl-kv"><dt>Counter-press</dt><dd>{activeTactic.teamInstructions.inTransition.counterPress ? "Aktif" : "Mati"}</dd></div>
                    <div className="cl-kv"><dt>Serangan balik</dt><dd>{activeTactic.teamInstructions.inTransition.counterAttack ? "Aktif" : "Mati"}</dd></div>
                    <div className="cl-kv"><dt>Berkumpul (regroup)</dt><dd>{activeTactic.teamInstructions.inTransition.regroup ? "Aktif" : "Mati"}</dd></div>
                    <div className="cl-kv"><dt>Distribusi kiper</dt><dd>{activeTactic.teamInstructions.inTransition.gkDistribution}</dd></div>
                    <div className="cl-kv"><dt>Umpan ke kotak penalti</dt><dd>{activeTactic.teamInstructions.inPossession.workBallIntoBox ? "Aktif" : "Mati"}</dd></div>
                    <div className="cl-kv"><dt>Umpan silang cepat</dt><dd>{activeTactic.teamInstructions.inPossession.earlyCrosses ? "Aktif" : "Mati"}</dd></div>
                  </dl>
                </>
              )}
              {tacticTab === "bola-mati" && (
                <>
                  <p className="cl-section-label">Bola Mati</p>
                  <div className="cl-unavailable mt-2">
                    <span className="cl-unavailable-tag">Belum tersedia</span>
                    <p>
                      Instruksi bola mati (tendangan sudut, tendangan bebas,
                      penalti, lemparan jauh) belum tersimpan di taktik ini —
                      team instructions karier hanya menyimpan instruksi
                      permainan terbuka. Atur bola mati di editor taktik.
                    </p>
                  </div>
                </>
              )}
              {tacticTab === "kapten" && (
                <>
                  <p className="cl-section-label">Kapten</p>
                  {captain ? (
                    <dl className="mt-2">
                      <div className="cl-kv"><dt>Kapten tim</dt><dd>{captain.name} (C)</dd></div>
                      <div className="cl-kv"><dt>Posisi</dt><dd>{captain.detail}</dd></div>
                      <div className="cl-kv"><dt>OVR</dt><dd>{captain.overall}</dd></div>
                      <div className="cl-kv"><dt>Moral</dt><dd>{captain.morale}/100</dd></div>
                    </dl>
                  ) : (
                    <div className="cl-unavailable mt-2">
                      <span className="cl-unavailable-tag">Kapten belum ditunjuk</span>
                      <p>
                        Belum ada kapten yang ditunjuk untuk klub ini. Pilih
                        kapten di halaman Skuad / Profil pemain — pilihanmu
                        tersimpan dan tampil di sini.
                      </p>
                    </div>
                  )}
                  <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                    Drag &amp; drop kapten di lapangan belum tersedia — kapten dipilih lewat Skuad/Profil.
                  </p>
                </>
              )}
            </section>

            {/* Tactical Effectiveness — JUJUR belum tersedia (tidak ada datanya). */}
            <section className="cl-career-panel">
              <p className="cl-section-label">Tactical Effectiveness</p>
              <div className="cl-unavailable mt-2">
                <span className="cl-unavailable-tag">Belum tersedia</span>
                <p>
                  Pemahaman pemain terhadap taktik, kemampuan menjalankan
                  peran, dan buy-in skuad belum dilacak oleh engine — tidak
                  ada angka pemahaman/kemampuan/buy-in yang tersimpan di
                  karier ini, jadi tidak ada yang ditampilkan di sini.
                  Latihan taktik (Training → Tactical Training) tetap
                  berjalan dan menaikkan atribut pemain.
                </p>
              </div>
              <dl className="mt-3">
                <div className="cl-kv"><dt>Pemahaman taktik</dt><dd>Belum dilacak</dd></div>
                <div className="cl-kv"><dt>Kemampuan peran</dt><dd>Belum dilacak</dd></div>
                <div className="cl-kv"><dt>Buy-in skuad</dt><dd>Belum dilacak</dd></div>
              </dl>
            </section>
          </div>

          {/* Tactical Tweaks — kontrol dari state taktik yang sudah ada. */}
          <section className="cl-career-panel mt-3">
            <p className="cl-section-label">Tactical Tweaks — penyesuaian saat laga berjalan</p>
            <p className="mt-2 text-sm text-[var(--cl-text-2)]">
              Ganti taktik aktif di sini (tersimpan ke karier). Mentalitas &amp;
              pressing tampil sesuai gaya melatihmu — ubah lewat editor
              taktik / pembuatan karier; tweak lanjutan saat laga ada di
              layar laga (shouts ruang ganti).
            </p>
            <div className="cl-pill-row mt-3" role="group" aria-label="Pilih taktik aktif">
              {hasSavedTactic ? (
                game.tactics!.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="cl-pill"
                    aria-pressed={effectiveTacticId === t.id}
                    onClick={() => handleSelectTactic(t.id)}
                  >
                    {t.name} ({t.formationId})
                  </button>
                ))
              ) : (
                <span className="text-sm text-[var(--cl-text-2)]">
                  Belum ada taktik tersimpan — yang aktif sekarang taktik bawaan “{activeTactic.name}”. Buat taktikmu di editor taktik.
                </span>
              )}
            </div>
            <dl className="mt-3">
              <div className="cl-kv"><dt>Mentalitas saat ini</dt><dd>{game.coachingStyle.mentality}</dd></div>
              <div className="cl-kv"><dt>Pressing saat ini</dt><dd>{game.coachingStyle.pressing}</dd></div>
              <div className="cl-kv"><dt>Filosofi</dt><dd>{game.coachingStyle.philosophy}</dd></div>
            </dl>
            <Link href="/game/dressing-room" prefetch className="cl-btn-ghost mt-2 inline-block">
              Shouts &amp; Team Talk (Ruang Ganti) →
            </Link>
          </section>
        </div>
      )}

      {(section === "Development" || section === "Search") && (
        <div className="mt-3 cl-career-panel">
          <h2 className="cl-h2">{SECTION_INFO[section].title}</h2>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            {SECTION_INFO[section].desc} Versi game-first layar ini belum
            dibangun — fitur lamanya tetap berfungsi lewat rute Phase 1–2
            di bawah ini, bukan tombol dekoratif.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {section === "Development" && <Link href="/training?shell=1" className="cl-btn-primary">Buka Training (Phase 2)</Link>}
            {section === "Search" && <Link href="/players?shell=1" className="cl-btn-primary">Cari Pemain (Phase 1)</Link>}
            <Link href="/squad?shell=1" prefetch className="cl-btn-ghost">Buka Skuad</Link>
          </div>
        </div>
      )}

      {/* Action Bar bawah (kontekstual) — TANPA duplikasi Continue / Go To Match.
          "← Home" hanya ada bila seksi saat ini BUKAN Home: di Home,
          setSection("Home") adalah no-op tanpa umpan balik (temuan live
          3 Des 2026 — diklik 2× diam). Keluar dari hub tetap lewat
          "← Kembali" shell di atas (aturan satu tombol kembali GameScreen).
          Span kosong menjaga info kanan tetap di kanan (space-between). */}
      <div className="cl-career-nav">
        {section !== "Home" ? (
          <button type="button" className="cl-btn-ghost" onClick={() => setSection("Home")}>
            ← Home
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
        {section === "Inbox" ? (
          <button
            type="button"
            className="cl-btn-primary"
            onClick={onMarkAllRead}
            data-testid="inbox-mark-all-read"
          >
            Tandai Semua Dibaca
          </button>
        ) : (
          <p className="self-center text-right text-xs text-[var(--cl-text-2)]">
            {joinWithSpaces("Musim", game.season, "·", game.clubName ?? "Tanpa Klub", "·", unread > 0 ? `${unread} pesan belum dibaca` : "Inbox bersih")}
          </p>
        )}
      </div>
    </div>
  );
}
