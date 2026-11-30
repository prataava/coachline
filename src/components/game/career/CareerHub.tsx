// COACHLINE Phase 3 — Career Hub (game hub, bukan admin web).
// Title bar atas (tanggal, Continue, Go To Match, notifikasi), navigasi
// internal game (Home, Inbox, Club, Squad, Tactics, Development,
// Transfers, Scouting, Competitions, Search, Manager), Action Bar bawah.
// Seksi yang belum dibangun di Gelombang 1 menampilkan status jujur +
// tautan ke rute Phase 1–2 yang masih berfungsi — bukan tombol dekoratif.
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { CareerGame } from "@/lib/game/career-store";
import { formatGameDate } from "@/lib/game/career-store";
import {
  buildSeasonFixtures,
  computeLeagueTable,
  isMatchDay as isFixtureMatchDay,
  opponentOf,
  upcomingFixtures,
  type SeasonFixture,
} from "@/lib/game/fixtures";
import type { Club, Player } from "@/lib/data/types";
import InboxPanel from "./InboxPanel";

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
}) {
  const [section, setSection] = useState<HubSection>("Home");
  const [menuOpen, setMenuOpen] = useState(true);
  const unread = game.inbox.filter((m) => !m.read).length;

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

  return (
    <div data-testid="career-hub">
      {/* Title bar atas */}
      <div className="cl-career-titlebar">
        <button
          type="button"
          className="cl-btn-ghost"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-label="Buka/tutup menu navigasi"
          data-testid="hub-menu-toggle"
        >
          {menuOpen ? "✕ Menu" : "☰ Menu"}
        </button>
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

      {/* Navigasi internal game */}
      {menuOpen && (
        <nav className="cl-career-menu" aria-label="Navigasi karier">
          {SECTIONS.map((s) => (
            <button
              key={s}
              type="button"
              data-active={section === s}
              onClick={() => setSection(s)}
              data-testid={`hub-nav-${s}`}
              aria-current={section === s ? "page" : undefined}
            >
              {s}
              {s === "Inbox" && unread > 0 ? ` (${unread})` : ""}
            </button>
          ))}
        </nav>
      )}

      {section === "Home" && (
        <div className="mt-2 grid gap-4 lg:grid-cols-2">
          <section className="cl-career-panel">
            <h2 className="text-lg font-black">Klub &amp; Manajer</h2>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Manajer</dt>
                <dd className="font-bold" data-testid="hub-manager-name">{game.manager.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Klub</dt>
                <dd className="font-bold">{game.clubName ?? "— (menganggur)"}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Liga</dt>
                <dd className="font-bold">{game.leagueName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Stadion</dt>
                <dd className="font-bold">{club?.stadium ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Kepercayaan dewan</dt>
                <dd className="font-bold" data-testid="hub-board-confidence">{game.boardConfidence}/100</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Kepercayaan suporter</dt>
                <dd className="font-bold" data-testid="hub-supporter-confidence">{game.supporterConfidence}/100</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Moral skuad</dt>
                <dd className="font-bold" data-testid="hub-squad-morale">{game.squadMorale}/100</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--cl-text-3)]">Anggaran transfer</dt>
                <dd className="font-bold" data-testid="hub-transfer-budget">{formatEur(game.transferBudget)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-[var(--cl-text-3)]">
              Gaya melatih: {game.coachingStyle.leadership} ·{" "}
              {game.coachingStyle.philosophy} · Mentalitas{" "}
              {game.coachingStyle.mentality.toLowerCase()} · Pressing{" "}
              {game.coachingStyle.pressing.toLowerCase()} · Kesulitan{" "}
              {game.difficulty}
            </p>
          </section>

          <section className="cl-career-panel">
            <h2 className="text-lg font-black">Pertandingan Berikutnya</h2>
            {game.clubId && opponent && next ? (
              <div className="mt-3" data-testid="hub-next-fixture">
                <p className="text-xl font-black">
                  {next.homeName} vs {next.awayName}
                </p>
                <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                  {formatGameDate(next.date)} · Pekan {next.round} ·{" "}
                  {game.leagueName}
                </p>
                <p className="mt-1 text-xs text-amber-300">
                  Jadwal game (round-robin dari klub liga — bukan jadwal
                  resmi liga). Lawan dan tanggal konsisten sepanjang musim.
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
                  <ul
                    className="mt-3 grid gap-1 text-sm"
                    data-testid="hub-upcoming-fixtures"
                  >
                    {upcoming.slice(1).map((f) => (
                      <li key={f.id} className="flex justify-between gap-2">
                        <span>
                          Pekan {f.round}: {f.homeName} vs {f.awayName}
                        </span>
                        <span className="text-[var(--cl-text-2)]">
                          {formatGameDate(f.date)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                Kamu belum terikat klub. Terima tawaran pekerjaan dari Inbox
                untuk mendapatkan jadwal pertandingan.
              </p>
            )}
            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              Posisi liga
            </h3>
            {position > 0 ? (
              <p className="mt-1 text-2xl font-black" data-testid="hub-league-position">
                #{position} <span className="text-sm font-semibold text-[var(--cl-text-2)]">dari {table.length} klub · {table.find((r) => r.clubId === game.clubId)?.points ?? 0} poin · {table.find((r) => r.clubId === game.clubId)?.played ?? 0} laga dimainkan</span>
              </p>
            ) : (
              <p className="mt-1 text-sm text-[var(--cl-text-2)]">Belum ada klasemen — pilih klub dulu.</p>
            )}
          </section>

          <section className="cl-career-panel">
            <h2 className="text-lg font-black">Objectives Musim Ini</h2>
            <ul className="mt-3 grid gap-2">
              {game.objectives.map((o) => (
                <li key={o.id} className="flex items-start gap-2 text-sm">
                  <span aria-hidden>{o.done ? "✓" : "○"}</span>
                  <span>{o.text}</span>
                </li>
              ))}
            </ul>
            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              Ketersediaan pemain
            </h3>
            <p className="mt-1 text-sm" data-testid="hub-availability">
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
            {topPlayers.length > 0 && (
              <ul className="mt-2 grid gap-1 text-sm">
                {topPlayers.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>{p.name} <span className="text-[var(--cl-text-3)]">({p.detail})</span></span>
                    <span className="font-bold">OVR {p.overall} → efektif {Math.max(1, Math.min(99, p.overall + moraleModifier))}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-[var(--cl-text-3)]">
              Rating pemain adalah estimasi game, bukan data resmi.
            </p>
          </section>

          <section className="cl-career-panel">
            <h2 className="text-lg font-black">Berita Klub Terbaru</h2>
            <ul className="mt-3 grid gap-2">
              {game.inbox.slice(0, 3).map((m) => (
                <li key={m.id} className="text-sm">
                  <span className="font-bold">{m.title}</span>
                  <span className="block text-xs text-[var(--cl-text-2)]">
                    {m.category} · {formatGameDate(m.date)} ·{" "}
                    {m.source === "simulated" ? "SIMULASI" : "DATA NYATA"}
                  </span>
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
        </div>
      )}

      {section === "Inbox" && (
        <div className="mt-2">
          <InboxPanel game={game} onChoose={onChoose} onOpen={onOpen} />
          <button
            type="button"
            className="cl-btn-ghost mt-3"
            onClick={onMarkAllRead}
            data-testid="inbox-mark-all-read"
          >
            Tandai semua sudah dibaca
          </button>
        </div>
      )}

      {section === "Club" && (
        <div className="mt-2 grid gap-4 lg:grid-cols-2">
          <section className="cl-career-panel">
            <h2 className="text-lg font-black">Informasi Klub</h2>
            {club ? (
              <dl className="mt-3 grid gap-2">
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Nama</dt><dd className="font-bold">{club.name}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Stadion</dt><dd className="font-bold">{club.stadium}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Negara</dt><dd className="font-bold">{club.country}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Reputasi</dt><dd className="font-bold">{club.reputation}/100</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Keuangan</dt><dd className="font-bold">{club.finances}/100</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Fasilitas</dt><dd className="font-bold">{club.facilities}/100</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--cl-text-2)]">Rival</dt><dd className="font-bold">{club.rival}</dd></div>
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
        <div className="mt-2 cl-career-panel">
          <h2 className="text-lg font-black">Skuad — {game.clubName ?? "Tanpa Klub"}</h2>
          {squad.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">Skuad belum dimuat atau klub belum dipilih.</p>
          ) : (
            <ul className="mt-3 grid gap-1 sm:grid-cols-2">
              {[...squad].sort((a, b) => b.overall - a.overall).map((p) => (
                <li key={p.id} className="flex justify-between gap-2 rounded-lg border border-[var(--cl-line)] px-3 py-2 text-sm">
                  <span>{p.number ? `#${p.number} ` : ""}{p.name} <span className="text-[var(--cl-text-3)]">({p.detail} · {p.nationality})</span></span>
                  <span className="font-bold">OVR {p.overall} → efektif {Math.max(1, Math.min(99, p.overall + moraleModifier))} · Fit {p.fitness}</span>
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
          <Link href="/squad?shell=1" className="cl-btn-ghost mt-3 inline-block">Buka Skuad (Phase 1)</Link>
        </div>
      )}

      {section === "Competitions" && (
        <div className="mt-2 cl-career-panel">
          <h2 className="text-lg font-black">
            Klasemen {game.leagueName ?? "Liga"}
          </h2>
          <p className="mt-1 text-xs text-amber-300">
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
                {table.map((r, i) => (
                  <tr key={r.clubId} className={r.clubId === game.clubId ? "font-black text-[var(--cl-pitch-bright)]" : ""}>
                    <td className="py-1">{i + 1}</td>
                    <td>{r.name}</td>
                    <td>{r.played}</td>
                    <td>{r.won}</td>
                    <td>{r.drawn}</td>
                    <td>{r.lost}</td>
                    <td>{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3 text-sm text-[var(--cl-text-2)]">Klasemen belum tersedia — pilih klub dulu.</p>
          )}
        </div>
      )}

      {section === "Manager" && (
        <div className="mt-2 grid gap-4 lg:grid-cols-2">
          <section className="cl-career-panel">
            <h2 className="text-lg font-black">Profil Manajer</h2>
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

      {(section === "Tactics" || section === "Development" || section === "Transfers" || section === "Scouting" || section === "Search") && (
        <div className="mt-2 cl-career-panel">
          <h2 className="text-lg font-black">{section} — Segera Hadir di Shell Game</h2>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Layar {section} versi game-first belum dibangun di Gelombang 1
            (tugas agen INTEGRATE-A / Gelombang 2). Fitur lamanya tetap
            berfungsi lewat rute Phase 1–2 di bawah ini — tidak ada tombol
            dekoratif di sini.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {section === "Tactics" && <Link href="/tactics?shell=1" className="cl-btn-primary">Buka Editor Taktik (Phase 2)</Link>}
            {section === "Development" && <Link href="/training?shell=1" className="cl-btn-primary">Buka Training (Phase 2)</Link>}
            {section === "Transfers" && <Link href="/players?shell=1" className="cl-btn-primary">Buka Database Pemain (Phase 1)</Link>}
            {section === "Scouting" && <Link href="/players?shell=1" className="cl-btn-primary">Buka Database Pemain (Phase 1)</Link>}
            {section === "Search" && <Link href="/players?shell=1" className="cl-btn-primary">Cari Pemain (Phase 1)</Link>}
            <Link href="/squad?shell=1" className="cl-btn-ghost">Buka Skuad</Link>
          </div>
        </div>
      )}

      {/* Action Bar bawah (kontekstual) */}
      <div className="cl-career-nav">
        <button type="button" className="cl-btn-ghost" onClick={() => setSection("Home")}>
          ← Home
        </button>
        <div className="flex gap-2">
          {section === "Inbox" ? (
            <button type="button" className="cl-btn-primary" onClick={onMarkAllRead}>
              Tandai Semua Dibaca
            </button>
          ) : (
            <button type="button" className="cl-btn-primary" onClick={onAdvance} data-testid="hub-continue-bottom">
              Continue ▸
            </button>
          )}
          <button
            type="button"
            className="cl-btn-primary"
            onClick={onGoToMatch}
            disabled={!isMatchDay}
            data-testid="hub-go-to-match-bottom"
          >
            Go To Match
          </button>
        </div>
      </div>
    </div>
  );
}
