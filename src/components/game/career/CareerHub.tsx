// COACHLINE Phase 3 — Career Hub (Wave B2-B, bentuk FM Portal).
// FM27 Portal (V01 1:32): bar atas + tab sekunder + konten 4 kolom
// (Messages / News + Fixtures / League Table + Player Stats /
// Next Opposition + Data Hub + Budget + Training). SATU Continue di bar
// atas (duplikasi Continue/Go To Match di bar bawah DIHAPUS — bar bawah
// kini hanya "← Home" + aksi kontekstual seksi; "← Home" HANYA dirender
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

import { useMemo, useState } from "react";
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
import { GameGauge, GameTabs } from "@/components/game/ui-kit";
import { ClubCrest, FlagChip } from "@/components/game/identity";
import { INBOX_SENDERS, TOPIC_COLORS, countryCodeFor, crestColorsForClub, STADIUM_PHOTO_GENERIC, stadiumPhotoForClub } from "@/components/game/career/club-visual";

/** Foto stadion kandang di strip identitas hub — bila file foto spesifik
 *  klub belum ada / gagal dimuat, ganti ke foto stadion generik (jangan
 *  biarkan <img> rusak, dan jangan beri label nama stadion yang salah).
 *  Pemakai wajib memberi `key` = nama klub agar state fallback reset
 *  tiap ganti klub. */
function HubStadiumPhoto({ clubName }: { clubName: string | null }) {
  const photo = stadiumPhotoForClub(clubName);
  const [failed, setFailed] = useState(false);
  const shown = failed ? STADIUM_PHOTO_GENERIC : photo;
  return (
    <>
      <img
        src={shown.src}
        alt={
          shown.stadiumName
            ? `Foto ${shown.stadiumName}`
            : "Foto stadion generik"
        }
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        style={{
          width: "100%",
          height: 64,
          objectFit: "cover",
          display: "block",
          borderRadius: 12,
          border: "1px solid var(--cl-line)",
        }}
      />
      {shown.stadiumName ? null : (
        <p className="mt-1 text-xs text-[var(--cl-text-2)]">
          {shown.actionPhoto ? "Foto aksi generik" : "Foto stadion generik"}
        </p>
      )}
    </>
  );
}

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
}) {
  const [section, setSection] = useState<HubSection>("Home");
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
  const topPlayers = [...effectiveSquad]
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 5);
  // Mekanik game (bukan data resmi): moral skuad mengubah performa efektif.
  // Moral 65 = netral; tiap 5 poin moral = ±1 OVR efektif. Moral berubah
  // lewat pilihan respons inbox — jadi keputusan inbox terasa di lapangan.
  const moraleModifier = Math.round((game.squadMorale - 65) / 5);
  const clubCrest = game.clubName ? crestColorsForClub(game.clubName) : null;
  const oppCrest = opponent ? crestColorsForClub(opponent.name) : null;
  const ownRow = table.find((r) => r.clubId === game.clubId);

  const handleRecruitment = (patch: Partial<CareerRecruitment>) => {
    if (onRecruitment) onRecruitment(patch);
  };
  const handleFinalise = (t: CompletedTransfer) => {
    if (onFinalise) onFinalise(t);
  };

  return (
    <div data-testid="career-hub">
      {/* Title bar atas — SATU Continue + Go To Match (tidak diduplikasi di bawah). */}
      <div className="cl-career-titlebar">
        {clubCrest && game.clubName && (
          <ClubCrest
            name={game.clubName}
            primary={clubCrest.primary}
            secondary={clubCrest.secondary}
            shape={clubCrest.shape}
            pattern={clubCrest.pattern}
            size={36}
          />
        )}
        <div>
          <p className="text-sm font-black leading-tight" data-testid="hub-club-name">
            {game.clubName ?? "Tanpa Klub"}
          </p>
          <p className="text-xs text-[var(--cl-text-2)]" data-testid="hub-date">
            {formatGameDate(game.currentDate)} · Musim {game.season}
          </p>
        </div>
        <div className="ml-auto flex items-start gap-2">
          <button
            type="button"
            className="cl-btn-ghost relative"
            onClick={() => setSection("Inbox")}
            aria-label={`Kotak Masuk, ${unread} belum dibaca`}
            data-testid="hub-inbox-bell"
          >
            Kotak Masuk {unread > 0 && <span data-testid="hub-unread-badge">({unread})</span>}
            {responseNeeded > 0 && (
              <span className="cl-response-pill">Perlu respons ({responseNeeded})</span>
            )}
          </button>
          <button
            type="button"
            className="cl-btn-primary"
            onClick={onAdvance}
            data-testid="hub-continue"
          >
            Lanjutkan ▸
          </button>
          {/* Go To Match: label jujur (G1) + alasan nonaktif TERLIHAT.
              Temuan live: tombol nonaktif tampil hijau seperti aktif —
              .cl-btn-primary tidak punya aturan :disabled, jadi gaya
              nonaktif di-inline di sini + keterangan di bawah tombol
              (bukan hanya title hover). */}
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              className="cl-btn-primary"
              onClick={onGoToMatch}
              disabled={!isMatchDay}
              style={
                isMatchDay
                  ? undefined
                  : {
                      opacity: 1,
                      background: "#2a3a32",
                      color: "#e8f2ec",
                      border: "1px solid var(--cl-line-strong)",
                      boxShadow: "none",
                      cursor: "not-allowed",
                    }
              }
              title={
                isMatchDay
                  ? "Hari pertandingan — buka daftar laga karier"
                  : matchDate
                    ? `Bukan hari pertandingan. Laga berikutnya ${formatGameDate(matchDate)}.`
                    : "Belum ada jadwal pertandingan."
              }
              data-testid="hub-go-to-match"
            >
              {isMatchDay ? "Mainkan Laga Hari Ini" : "Laga Berikutnya"}
            </button>
            {!isMatchDay && (
              <p
                className="max-w-[240px] text-right text-[11px] leading-tight text-[var(--cl-text-2)]"
                data-testid="hub-go-to-match-note"
              >
                {!game.clubId
                  ? "Pilih klub dulu untuk mendapatkan jadwal."
                  : next && opponent
                    ? `Laga berikutnya: ${formatGameDate(next.date)} — vs ${opponent.name}`
                    : next
                      ? `Laga berikutnya: ${formatGameDate(next.date)}`
                      : seasonFixtures.length > 0
                        ? "Musim selesai — tidak ada laga berikutnya."
                        : "Jadwal belum tersedia — data liga tidak termuat."}
              </p>
            )}
          </div>
        </div>
      </div>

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
        <div className="mt-3">
          {responseNeeded > 0 && (
            <div className="cl-response-banner" role="alert">
              <span>
                <strong>Perlu respons</strong> — {responseNeeded} pesan di
                Inbox menunggu responsmu. Keputusanmu mengubah moral skuad,
                kepercayaan dewan, dan suporter.
              </span>
              <button type="button" className="cl-btn-primary" onClick={() => setSection("Inbox")}>
                Buka Inbox →
              </button>
            </div>
          )}

          {/* Strip identitas: crest + pelatih + stadion */}
          <div className="cl-portal-identity">
            <section className="cl-career-panel cl-identity-club">
              <div className="flex items-center gap-4">
                {clubCrest && game.clubName && (
                  <ClubCrest
                    name={game.clubName}
                    primary={clubCrest.primary}
                    secondary={clubCrest.secondary}
                    shape={clubCrest.shape}
                    pattern={clubCrest.pattern}
                    size={72}
                  />
                )}
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-black">{game.clubName ?? "Tanpa Klub"}</h2>
                  <p className="text-sm text-[var(--cl-text-2)]">
                    {joinWithSpaces(game.leagueName ?? "—", "·", club?.stadium ?? "—")}
                  </p>
                  <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                    Lambang original COACHLINE — bukan lambang resmi klub
                  </p>
                  <p className="mt-1 text-sm">
                    Target dewan: <strong>{club?.boardTarget ?? "—"}</strong>
                    {" · Rival: "}
                    <strong>{club?.rival || "—"}</strong>
                  </p>
                </div>
              </div>
            </section>
            <section className="cl-career-panel cl-identity-coach">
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
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-[var(--cl-text-2)]">Pelatih Kepala</p>
                  <p className="truncate font-black" data-testid="hub-manager-name">{game.manager.name}</p>
                  <p className="text-xs text-[var(--cl-text-2)]">
                    {joinWithSpaces(game.manager.license, "·", game.manager.experience)}
                  </p>
                  <p className="text-xs text-[var(--cl-text-2)]">
                    {joinWithSpaces(game.coachingStyle.leadership, "·", game.coachingStyle.philosophy)}
                  </p>
                </div>
              </div>
            </section>
            <section className="cl-career-panel cl-identity-stadium">
              <HubStadiumPhoto key={game.clubName ?? "tanpa-klub"} clubName={game.clubName} />
              <p className="mt-2 text-sm font-bold">{club?.stadium ?? "Stadion belum ditentukan"}</p>
              <p className="text-xs text-[var(--cl-text-2)]">
                {club
                  ? joinWithSpaces("Kandang", game.clubName ?? "", "·", club.country)
                  : "Pilih klub untuk melihat stadion kandangmu."}
              </p>
            </section>
          </div>

          {/* Portal 4 kolom ala FM27 (V01 1:32). */}
          <div className="cl-portal-grid mt-4">
            {/* Kolom 1 — Messages + Objectives */}
            <div className="cl-portal-col">
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Messages</h2>
                <ul className="mt-2 grid gap-2">
                  {game.inbox.slice(0, 4).map((m) => (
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
                            <span className="cl-career-tag mt-1" style={{ background: "rgba(231,84,158,0.2)", color: "#f472b6" }}>
                              Perlu respons
                            </span>
                          )}
                        </span>
                        {!m.read && <span aria-label="Belum dibaca">●</span>}
                      </button>
                    </li>
                  ))}
                  {game.inbox.length === 0 && (
                    <li className="text-sm text-[var(--cl-text-2)]">Belum ada berita.</li>
                  )}
                </ul>
                <button
                  type="button"
                  className="cl-btn-ghost mt-3"
                  onClick={() => setSection("Inbox")}
                >
                  Buka Inbox ({unread} belum dibaca)
                </button>
              </section>
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Objectives Musim Ini</h2>
                <ul className="mt-2 grid gap-2">
                  {game.objectives.map((o) => (
                    <li key={o.id} className="flex items-start gap-2 text-sm">
                      <span aria-hidden>{o.done ? "✓" : "○"}</span>
                      <span>{o.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Kolom 2 — News + Fixtures */}
            <div className="cl-portal-col">
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Berita Klub Terbaru</h2>
                {game.inbox.length > 0 && topPlayers.length > 0 && (
                  <div className="cl-news-feature mt-2">
                    <Link
                      href={`/players/${encodeURIComponent(topPlayers[0].id)}?shell=1`}
                      className="inline-block"
                      title={`Buka profil ${topPlayers[0].name}`}
                      aria-label={`Buka profil ${topPlayers[0].name}`}
                    >
                      <PlayerAvatar
                        name={topPlayers[0].name}
                        playerId={topPlayers[0].id}
                        position={positionForDetail(topPlayers[0].detail)}
                        number={topPlayers[0].number ?? undefined}
                        size={120}
                      />
                    </Link>
                    <p className="mt-2 text-sm font-bold">{game.inbox[0].title}</p>
                    <p className="text-xs text-[var(--cl-text-2)]">
                      {joinWithSpaces(game.inbox[0].category, "·", formatGameDate(game.inbox[0].date))}
                    </p>
                  </div>
                )}
                <ul className="mt-3 grid gap-2">
                  {game.inbox.slice(1, 4).map((m) => (
                    <li key={m.id} className="flex items-start gap-2 text-sm">
                      <span
                        className="cl-topic-dot"
                        style={{ background: TOPIC_COLORS[m.category] }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block font-bold">{m.title}</span>
                        <span className="block text-xs text-[var(--cl-text-2)]">
                          {joinWithSpaces(m.category, "·", formatGameDate(m.date), "·", m.source === "simulated" ? "SIMULASI" : "DATA NYATA")}
                        </span>
                      </span>
                    </li>
                  ))}
                  {game.inbox.length === 0 && (
                    <li className="text-sm text-[var(--cl-text-2)]">Belum ada berita.</li>
                  )}
                </ul>
              </section>
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Pertandingan Berikutnya</h2>
                {game.clubId && opponent && next ? (
                  <div className="mt-2" data-testid="hub-next-fixture">
                    <p className="text-lg font-black">
                      {formatFixture(next.homeName, next.awayName)}
                    </p>
                    <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                      {joinWithSpaces(formatGameDate(next.date), "· Pekan", next.round, "·", game.leagueName ?? "")}
                    </p>
                    <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                      Jadwal musim disusun dari klub-klub liga dan konsisten
                      sepanjang musim.
                    </p>
                    {isMatchDay ? (
                      <p className="mt-2 font-bold text-[var(--cl-pitch-bright)]">
                        Hari ini hari pertandingan — tekan Mainkan Laga Hari Ini.
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                        Tekan Continue untuk memajukan hari hingga hari pertandingan.
                      </p>
                    )}
                    {upcoming.length > 1 && (
                      <ul className="mt-3 grid gap-1 text-sm" data-testid="hub-upcoming-fixtures">
                        {upcoming.slice(1).map((f) => (
                          <li key={f.id} className="flex justify-between gap-2">
                            <span>
                              Pekan {f.round}: {formatFixture(f.homeName, f.awayName)}
                            </span>
                            <span className="text-[var(--cl-text-2)]">{formatGameDate(f.date)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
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
            </div>

            {/* Kolom 3 — League Table + Player Stats */}
            <div className="cl-portal-col">
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Klasemen {game.leagueName ?? "Liga"}</h2>
                {position > 0 ? (
                  <p className="mt-2 text-base font-black" data-testid="hub-league-position">
                    {formatLeaguePosition(position, table.length, ownRow?.points ?? 0, ownRow?.played ?? 0, leaguePlayed)}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">Belum ada klasemen — pilih klub dulu.</p>
                )}
                {table.length > 0 && (
                  <table className="mt-2 w-full text-sm">
                    <tbody>
                      {table.slice(0, 5).map((r, i) => {
                        const rc = crestColorsForClub(r.name);
                        return (
                          <tr key={r.clubId} className={r.clubId === game.clubId ? "font-black text-[var(--cl-pitch-bright)]" : ""}>
                            <td className="py-1 pr-1">{i + 1}</td>
                            <td className="py-1">
                              <span className="flex items-center gap-2">
                                <ClubCrest name={r.name} primary={rc.primary} secondary={rc.secondary} shape={rc.shape} pattern={rc.pattern} size={20} />
                                {r.name}
                              </span>
                            </td>
                            <td className="py-1 text-right">{r.played}</td>
                            <td className="py-1 text-right font-bold">{r.points}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                <button type="button" className="cl-btn-ghost mt-2" onClick={() => setSection("Competitions")}>
                  Klasemen lengkap →
                </button>
              </section>
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Pemain Top</h2>
                {topPlayers.length === 0 ? (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">Skuad belum dimuat.</p>
                ) : (
                  <ul className="mt-2 grid gap-2">
                    {topPlayers.map((p) => (
                      <li key={p.id} className="text-sm">
                        <Link
                          href={`/players/${encodeURIComponent(p.id)}?shell=1`}
                          className="flex items-center gap-2"
                          title={`Buka profil ${p.name}`}
                          aria-label={`Buka profil ${p.name}`}
                        >
                          <PlayerAvatar
                            name={p.name}
                            playerId={p.id}
                            position={positionForDetail(p.detail)}
                            number={p.number ?? undefined}
                            size={40}
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {p.name}{" "}
                            <span className="text-[var(--cl-text-3)]">({p.detail})</span>
                          </span>
                          <span className="font-bold">OVR {p.overall} → efektif {Math.max(1, Math.min(99, p.overall + moraleModifier))}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                  Rating pemain adalah estimasi game, bukan data resmi.
                </p>
              </section>
            </div>

            {/* Kolom 4 — Next Opposition + Data Hub + Budget + Training */}
            <div className="cl-portal-col">
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Lawan Berikutnya</h2>
                {opponent && next ? (
                  <div className="mt-2 flex items-center gap-3">
                    {oppCrest && (
                      <ClubCrest
                        name={opponent.name}
                        primary={oppCrest.primary}
                        secondary={oppCrest.secondary}
                        shape={oppCrest.shape}
                        pattern={oppCrest.pattern}
                        size={56}
                      />
                    )}
                    <div>
                      <p className="font-black">{opponent.name}</p>
                      <p className="text-xs text-[var(--cl-text-2)]">
                        {joinWithSpaces(opponent.home ? "Kandang" : "Tandang", "·", formatGameDate(next.date), "· Pekan", next.round)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">Belum ada lawan berikutnya.</p>
                )}
              </section>
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Data Hub</h2>
                <div className="mt-2 grid gap-3">
                  <div>
                    <GameGauge label="Moral skuad" value={game.squadMorale} />
                    <p className="mt-1 text-sm">Moral skuad: <strong data-testid="hub-squad-morale">{game.squadMorale}/100</strong></p>
                  </div>
                  <div>
                    <GameGauge label="Kepercayaan dewan" value={game.boardConfidence} />
                    <p className="mt-1 text-sm">Kepercayaan dewan: <strong data-testid="hub-board-confidence">{game.boardConfidence}/100</strong></p>
                  </div>
                  <div>
                    <GameGauge label="Kepercayaan suporter" value={game.supporterConfidence} />
                    <p className="mt-1 text-sm">Kepercayaan suporter: <strong data-testid="hub-supporter-confidence">{game.supporterConfidence}/100</strong></p>
                  </div>
                </div>
                <p className="mt-2 text-sm" data-testid="hub-availability">
                  {effectiveSquad.length === 0
                    ? "Skuad belum dimuat."
                    : `${fitCount} dari ${effectiveSquad.length} pemain fit (fitness ≥ 70).`}
                </p>
                <p className="mt-1 text-sm" data-testid="hub-morale-effect">
                  Efek moral skuad ({game.squadMorale}/100):{" "}
                  <strong>
                    {moraleModifier > 0 ? `+${moraleModifier}` : moraleModifier} OVR efektif
                  </strong>{" "}
                  untuk semua pemain — moral naik/turun lewat pilihan respons di Inbox.
                </p>
              </section>
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Anggaran</h2>
                <p className="mt-2 text-xl font-black" data-testid="hub-transfer-budget">{formatEur(game.transferBudget)}</p>
                <p className="text-xs text-[var(--cl-text-2)]">
                  Transfer · Gaji/tahun {formatEur(game.wageBudget)} (estimasi game)
                </p>
                <button type="button" className="cl-btn-ghost mt-2" onClick={() => setSection("Transfers")}>
                  Buka Pusat Rekrutmen →
                </button>
              </section>
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Training</h2>
                <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                  {joinWithSpaces("Gaya melatih:", game.coachingStyle.leadership, "·", game.coachingStyle.philosophy, "· Mentalitas", game.coachingStyle.mentality.toLowerCase(), "· Pressing", game.coachingStyle.pressing.toLowerCase(), "· Kesulitan", game.difficulty)}
                </p>
                <button type="button" className="cl-btn-ghost mt-2" onClick={() => setSection("Development")}>
                  Buka Training →
                </button>
              </section>
              <section className="cl-career-panel">
                <h2 className="text-sm font-black uppercase tracking-wide text-[var(--cl-text-2)]">Ruang Ganti</h2>
                <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                  Team talk, shouts, dinamika skuad, dan bicara dengan pemain — sebelum dan sesudah laga.
                </p>
                <Link href="/game/dressing-room" prefetch className="cl-btn-ghost mt-2 inline-block" data-testid="hub-dressing-room">
                  Buka Ruang Ganti →
                </Link>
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
              <h2 className="text-lg font-black">Informasi Klub</h2>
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
            <h2 className="text-lg font-black">Keuangan</h2>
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
        </div>
      )}

      {section === "Squad" && (
        <div className="mt-3 cl-career-panel">
          <h2 className="text-lg font-black">Skuad — {game.clubName ?? "Tanpa Klub"}</h2>
          {effectiveSquad.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">Skuad belum dimuat atau klub belum dipilih.</p>
          ) : (
            <ul className="mt-3 grid gap-1 sm:grid-cols-2">
              {[...effectiveSquad].sort((a, b) => b.overall - a.overall).map((p) => {
                const recruited = recruitedIds.has(p.id);
                return (
                <li key={p.id}>
                  <Link
                    href={`/players/${encodeURIComponent(p.id)}?shell=1`}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${recruited ? "border-[var(--cl-pitch-bright)]" : "border-[var(--cl-line)]"}`}
                    title={`Buka profil ${p.name}`}
                    aria-label={`Buka profil ${p.name}`}
                  >
                    <PlayerAvatar
                      name={p.name}
                      playerId={p.id}
                      position={positionForDetail(p.detail)}
                      number={p.number ?? undefined}
                      size={36}
                    />
                    <span className="min-w-0 flex-1 truncate">{p.number ? `#${p.number} ` : ""}{p.name} <span className="text-[var(--cl-text-3)]">({p.detail} · {p.nationality})</span></span>
                    <span className="font-bold">OVR {p.overall} → efektif {Math.max(1, Math.min(99, p.overall + moraleModifier))} · Fit {p.fitness}{recruited ? (<> · <span className="text-[var(--cl-pitch-bright)]">Direkrut</span></>) : null}</span>
                  </Link>
                </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2 text-xs text-[var(--cl-text-3)]">
            OVR efektif = OVR + efek moral skuad ({moraleModifier > 0 ? `+${moraleModifier}` : moraleModifier} saat ini).
            Moral berubah lewat pilihan respons di Inbox.
          </p>
          <p className="mt-3 text-xs text-[var(--cl-text-3)]">
            Rating/overall adalah estimasi game. Detail skuad lengkap tetap
            tersedia di halaman Skuad Phase 1.
          </p>
          <Link href="/squad?shell=1" prefetch className="cl-btn-ghost mt-3 inline-block">Buka Skuad (Phase 1)</Link>
        </div>
      )}

      {section === "Competitions" && (
        <div className="mt-3 cl-career-panel">
          <h2 className="text-lg font-black">
            Klasemen {game.leagueName ?? "Liga"}
          </h2>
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
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-[var(--cl-text-2)]">
                  <th className="py-1">#</th><th>Klub</th><th title="Main">Main</th><th title="Menang">Mng</th><th title="Seri">S</th><th title="Kalah">K</th><th>Poin</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r, i) => {
                  const rc = crestColorsForClub(r.name);
                  return (
                    <tr key={r.clubId} className={r.clubId === game.clubId ? "font-black text-[var(--cl-pitch-bright)]" : ""}>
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
              <h2 className="text-lg font-black">Profil Manajer</h2>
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
            <h2 className="text-lg font-black">Riwayat Karier (Log)</h2>
            <ul className="mt-3 grid gap-1 text-sm">
              {[...game.log].slice(-10).reverse().map((l, i) => (
                <li key={i} className="text-[var(--cl-text-2)]">
                  <span className="font-semibold text-[var(--cl-text)]">{formatGameDate(l.date)}</span> — {l.text}
                </li>
              ))}
            </ul>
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

      {(section === "Tactics" || section === "Development" || section === "Search") && (
        <div className="mt-3 cl-career-panel">
          <h2 className="text-lg font-black">{SECTION_INFO[section].title}</h2>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            {SECTION_INFO[section].desc} Versi game-first layar ini belum
            dibangun — fitur lamanya tetap berfungsi lewat rute Phase 1–2
            di bawah ini, bukan tombol dekoratif.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {section === "Tactics" && <Link href="/tactics?shell=1" prefetch className="cl-btn-primary">Buka Editor Taktik (Phase 2)</Link>}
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
