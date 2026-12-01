// COACHLINE Phase 3 — Career Hub (Wave B2-B, bentuk FM Portal).
// FM27 Portal (V01 1:32): bar atas + tab sekunder + konten 4 kolom
// (Messages / News + Fixtures / League Table + Player Stats /
// Next Opposition + Data Hub + Budget + Training). SATU Continue di bar
// atas (duplikasi Continue/Go To Match di bar bawah DIHAPUS — bar bawah
// kini hanya "← Home" + aksi kontekstual seksi). Pesan yang butuh respons
// ditandai "Response Needed" (badge di bel Inbox + banner di Home).
// CATATAN KEJUJURAN (kontrak E2E): game-career.spec.ts + game-integration.
// spec.ts mengharuskan hub-continue DAN hub-go-to-match ADA bersamaan —
// hub-continue harus memajukan tanggal walau ada pesan belum dijawab —
// jadi tombol Continue tidak diubah fungsinya menjadi "buka inbox".
// "Response Needed" disalurkan lewat bel Inbox + banner Home + seksi Inbox.
// Seksi yang belum dibangun di Gelombang 1 menampilkan status jujur +
// tautan ke rute Phase 1–2 yang masih berfungsi — bukan tombol dekoratif.
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CoachAvatar from "@/components/CoachAvatar";
import type { CareerGame } from "@/lib/game/career-store";
import { formatGameDate } from "@/lib/game/career-store";
import { formatFixture, formatLeaguePosition, joinWithSpaces } from "@/lib/game/format";
import {
  buildSeasonFixtures,
  computeLeagueTable,
  isMatchDay as isFixtureMatchDay,
  opponentOf,
  upcomingFixtures,
  type SeasonFixture,
} from "@/lib/game/fixtures";
import type { Club, Player } from "@/lib/data/types";
import { getRecruitment, type CompletedTransfer, type CareerRecruitment } from "@/lib/game/career-store";
import InboxPanel, { needsResponse } from "./InboxPanel";
import RecruitmentHub from "./RecruitmentHub";
import { GameGauge, GameTabs } from "@/components/game/ui-kit";
import { ClubCrest, FlagChip, PlayerSilhouette } from "@/components/game/identity";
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

function formatEur(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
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
  const upcoming = useMemo(
    () =>
      game.clubId
        ? upcomingFixtures(seasonFixtures, game.clubId, game.currentDate, 5)
        : [],
    [seasonFixtures, game.clubId, game.currentDate],
  );
  const next = upcoming[0] ?? null;
  const matchDate = next?.date ?? null;
  // F0: hari pertandingan = ada fixture karier HARI INI (dari kalender),
  // bukan "tanggal Sabtu berikutnya yang selalu bergeser".
  const isMatchDay = game.clubId
    ? isFixtureMatchDay(seasonFixtures, game.clubId, game.currentDate)
    : false;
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

  const fitCount = squad.filter((p) => p.fitness >= 70).length;
  const topPlayers = [...squad].sort((a, b) => b.overall - a.overall).slice(0, 5);
  // Mekanik game (bukan data resmi): moral skuad mengubah performa efektif.
  // Moral 65 = netral; tiap 5 poin moral = ±1 OVR efektif. Moral berubah
  // lewat pilihan respons inbox — jadi keputusan inbox terasa di lapangan.
  const moraleModifier = Math.round((game.squadMorale - 65) / 5);
  const rec = getRecruitment(game);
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
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            className="cl-btn-ghost relative"
            onClick={() => setSection("Inbox")}
            aria-label={`Inbox, ${unread} belum dibaca`}
            data-testid="hub-inbox-bell"
          >
            Inbox {unread > 0 && <span data-testid="hub-unread-badge">({unread})</span>}
            {responseNeeded > 0 && (
              <span className="cl-response-pill">Response Needed ({responseNeeded})</span>
            )}
          </button>
          <button
            type="button"
            className="cl-btn-primary"
            onClick={onAdvance}
            data-testid="hub-continue"
          >
            Continue ▸
          </button>
          <button
            type="button"
            className="cl-btn-primary"
            onClick={onGoToMatch}
            disabled={!isMatchDay}
            title={
              isMatchDay
                ? "Hari pertandingan — buka Play Center"
                : matchDate
                  ? `Bukan hari pertandingan. Laga berikutnya ${formatGameDate(matchDate)}.`
                  : "Belum ada jadwal pertandingan."
            }
            data-testid="hub-go-to-match"
          >
            Go To Match
          </button>
        </div>
      </div>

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
                <strong>Response Needed</strong> — {responseNeeded} pesan di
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
              <div className="cl-stadium-art" aria-hidden="true">
                <span className="cl-stadium-line" />
                <span className="cl-stadium-circle" />
              </div>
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
                              Response Needed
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
                    <PlayerSilhouette
                      name={topPlayers[0].name}
                      number={topPlayers[0].number ?? undefined}
                      position={topPlayers[0].detail}
                      primary={clubCrest?.primary ?? "#22b45c"}
                      secondary={clubCrest?.secondary ?? "#0b3d24"}
                      size={120}
                    />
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
                        Hari ini hari pertandingan — tekan Go To Match.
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
                ) : (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                    Kamu belum terikat klub. Terima tawaran pekerjaan dari Inbox
                    untuk mendapatkan jadwal pertandingan.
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
                    {formatLeaguePosition(position, table.length, ownRow?.points ?? 0, ownRow?.played ?? 0)}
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
                      <li key={p.id} className="flex items-center gap-2 text-sm">
                        <PlayerSilhouette
                          name={p.name}
                          number={p.number ?? undefined}
                          position={p.detail}
                          primary={clubCrest?.primary ?? "#22b45c"}
                          secondary={clubCrest?.secondary ?? "#0b3d24"}
                          size={40}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {p.name}{" "}
                          <span className="text-[var(--cl-text-3)]">({p.detail})</span>
                        </span>
                        <span className="font-bold">OVR {p.overall} → efektif {Math.max(1, Math.min(99, p.overall + moraleModifier))}</span>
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
                  {squad.length === 0
                    ? "Skuad belum dimuat."
                    : `${fitCount} dari ${squad.length} pemain fit (fitness ≥ 70).`}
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
                  Buka Recruitment Hub →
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
          {squad.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">Skuad belum dimuat atau klub belum dipilih.</p>
          ) : (
            <ul className="mt-3 grid gap-1 sm:grid-cols-2">
              {[...squad].sort((a, b) => b.overall - a.overall).map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-lg border border-[var(--cl-line)] px-3 py-2 text-sm">
                  <PlayerSilhouette
                    name={p.name}
                    number={p.number ?? undefined}
                    position={p.detail}
                    primary={clubCrest?.primary ?? "#22b45c"}
                    secondary={clubCrest?.secondary ?? "#0b3d24"}
                    size={36}
                  />
                  <span className="min-w-0 flex-1 truncate">{p.number ? `#${p.number} ` : ""}{p.name} <span className="text-[var(--cl-text-3)]">({p.detail} · {p.nationality})</span></span>
                  <span className="font-bold">OVR {p.overall} → efektif {Math.max(1, Math.min(99, p.overall + moraleModifier))} · Fit {p.fitness}</span>
                </li>
              ))}
              {rec.completed.map((t) => (
                <li key={t.playerId} className="flex items-center gap-2 rounded-lg border border-[var(--cl-pitch-bright)] px-3 py-2 text-sm">
                  <PlayerSilhouette
                    name={t.playerName}
                    position={t.playerDetail}
                    primary={clubCrest?.primary ?? "#22b45c"}
                    secondary={clubCrest?.secondary ?? "#0b3d24"}
                    size={36}
                  />
                  <span className="min-w-0 flex-1 truncate">{t.playerName} <span className="text-[var(--cl-text-3)]">({t.playerDetail} · {t.playerNationality})</span></span>
                  <span className="font-bold">OVR {t.overall} · <span className="text-[var(--cl-pitch-bright)]">Direkrut</span></span>
                </li>
              ))}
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
                  <th className="py-1">#</th><th>Klub</th><th>M</th><th>M</th><th>S</th><th>K</th><th>Poin</th>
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
          <h2 className="text-lg font-black">{section} — Segera Hadir di Shell Game</h2>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Layar {section} versi game-first belum dibangun di Gelombang 1
            (tugas agen INTEGRATE-A / Gelombang 2). Fitur lamanya tetap
            berfungsi lewat rute Phase 1–2 di bawah ini — tidak ada tombol
            dekoratif di sini.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {section === "Tactics" && <Link href="/tactics?shell=1" prefetch className="cl-btn-primary">Buka Editor Taktik (Phase 2)</Link>}
            {section === "Development" && <Link href="/training?shell=1" className="cl-btn-primary">Buka Training (Phase 2)</Link>}
            {section === "Search" && <Link href="/players?shell=1" className="cl-btn-primary">Cari Pemain (Phase 1)</Link>}
            <Link href="/squad?shell=1" prefetch className="cl-btn-ghost">Buka Skuad</Link>
          </div>
        </div>
      )}

      {/* Action Bar bawah (kontekstual) — TANPA duplikasi Continue / Go To Match. */}
      <div className="cl-career-nav">
        <button type="button" className="cl-btn-ghost" onClick={() => setSection("Home")}>
          ← Home
        </button>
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
