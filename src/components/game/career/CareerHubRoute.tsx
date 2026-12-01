// COACHLINE Phase 3 — Career Hub route (game shell).
// Membaca career aktif dari coachline:game:career:* (key BARU).
// Tanpa career aktif tapi ada karier legacy (coachline:career) → tawarkan
// migrasi satu klik (F1) — key lama TIDAK dihapus. Tanpa keduanya →
// arahkan ke wizard.
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getClub, getClubs, getPlayersByClub } from "@/lib/data/loader";
import type { Club, Player } from "@/lib/data/types";
import {
  advanceDate,
  applyInboxChoice,
  daysUntil,
  finaliseTransfer,
  loadActiveGameCareer,
  markAllInboxRead,
  markInboxRead,
  saveGameCareer,
  updateRecruitment,
  type CareerGame,
  type CareerRecruitment,
  type CompletedTransfer,
} from "@/lib/game/career-store";
import {
  buildSeasonFixtures,
  nextFixture,
  type SeasonFixture,
} from "@/lib/game/fixtures";
import { detectLegacyCareer } from "@/lib/game/migration";
import type { CareerState } from "@/lib/data/types";
import CareerHub from "@/components/game/career/CareerHub";
import LegacyMigrationPanel from "@/components/game/career/LegacyMigrationPanel";
import "@/components/game/career/career.css";

/** Komponen hub yang sama, dipakai juga dari dalam shell game (GameScreen). */
export function GameCareerHubRoute() {
  const router = useRouter();
  const [game, setGame] = useState<CareerGame | null>(null);
  const [checked, setChecked] = useState(false);
  const [legacy, setLegacy] = useState<CareerState | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [leagueClubs, setLeagueClubs] = useState<Club[]>([]);
  const [squad, setSquad] = useState<Player[]>([]);

  const loadData = useCallback((active: CareerGame) => {
    let cancelled = false;
    (async () => {
      try {
        if (active.clubId) {
          const [c, players] = await Promise.all([
            getClub(active.clubId),
            getPlayersByClub(active.clubId),
          ]);
          if (cancelled) return;
          setClub(c ?? null);
          setSquad(players);
        }
        if (active.leagueIds.length > 0) {
          const all = await getClubs();
          if (!cancelled) {
            setLeagueClubs(
              all.filter((cl) => active.leagueIds.includes(cl.leagueId)),
            );
          }
        }
      } catch {
        if (!cancelled) setLeagueClubs([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const active = loadActiveGameCareer();
    setGame(active);
    setLegacy(active ? null : detectLegacyCareer().career);
    setChecked(true);
    if (!active) return;
    return loadData(active);
  }, [loadData]);

  const persist = useCallback((next: CareerGame) => {
    setGame(next);
    saveGameCareer(next);
  }, []);

  // Kalender musim (F4) — dihitung dari klub liga karier.
  const fixtures: SeasonFixture[] = useMemo(
    () =>
      game?.clubId && leagueClubs.length > 1
        ? buildSeasonFixtures(leagueClubs, game.season)
        : [],
    [game?.clubId, game?.season, leagueClubs],
  );

  // Continue (F4): maju langsung ke hari pertandingan berikutnya
  // (bukan +1 hari buta) — tanpa membanjiri inbox dengan event harian.
  const handleAdvance = useCallback(() => {
    if (!game) return;
    if (game.clubId && fixtures.length > 0) {
      const next = nextFixture(fixtures, game.clubId, game.currentDate);
      if (next && next.date > game.currentDate) {
        const days = daysUntil(game.currentDate, next.date);
        if (days > 0) {
          persist(advanceDate(game, days, { addDailyEvents: false }));
          return;
        }
      }
    }
    persist(advanceDate(game, 1));
  }, [game, fixtures, persist]);

  if (!checked) {
    return (
      <main className="cl-career">
        <div className="cl-career-shell">
          <p className="text-sm text-[var(--cl-text-2)]">Memuat karier…</p>
        </div>
      </main>
    );
  }

  if (!game) {
    return (
      <main className="cl-career">
        <div className="cl-career-shell">
          {legacy ? (
            <LegacyMigrationPanel
              legacy={legacy}
              onMigrated={(migrated) => {
                setGame(migrated);
                setLegacy(null);
                loadData(migrated);
              }}
            />
          ) : (
            <>
              <p className="cl-eyebrow">Manager Career · Game</p>
              <h1 className="cl-display mt-2 text-4xl">Belum Ada Karier</h1>
              <div className="cl-wizard-step mt-6">
                <div className="cl-career-panel">
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada karier game yang tersimpan di perangkat ini dan
                    tidak ada karier lama yang bisa dimigrasikan. Mulai wizard
                    13 langkah untuk membuat karier manajer baru.
                  </p>
                  <ul className="mt-4 grid gap-2 text-sm">
                    <li className="flex gap-2"><span aria-hidden>✓</span><span>Pilih tipe karier, negara, liga, dan klub dari database 2026/27 (250 klub).</span></li>
                    <li className="flex gap-2"><span aria-hidden>✓</span><span>Buat profil manajer + avatar, atur gaya melatih dan kesulitan.</span></li>
                    <li className="flex gap-2"><span aria-hidden>✓</span><span>Mainkan musim lewat Career Hub: inbox, klasemen, jadwal, dan bursa transfer.</span></li>
                  </ul>
                  <Link href="/game/career" className="cl-btn-primary mt-5 inline-block">
                    Mulai Wizard Karier
                  </Link>
                </div>
                <aside className="cl-wizard-side" aria-label="Yang menantimu">
                  <h3 className="cl-wizard-side-title">Yang Menantimu</h3>
                  <div className="cl-wizard-side-body">
                    <p className="cl-wizard-side-row"><span>Career Hub</span><strong>Portal 4 kolom</strong></p>
                    <p className="cl-wizard-side-row"><span>Inbox</span><strong>Respons mengubah karier</strong></p>
                    <p className="cl-wizard-side-row"><span>Transfers</span><strong>Recruitment Hub + negosiasi SMS</strong></p>
                    <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                      Karier tersimpan di perangkat ini (5 slot). Tidak ada
                      karier yang hilang bila kamu menutup game.
                    </p>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="cl-career">
      <div className="cl-career-shell cl-career-shell--wide">
        <CareerHub
          game={game}
          club={club}
          leagueClubs={leagueClubs}
          squad={squad}
          fixtures={fixtures}
          onAdvance={handleAdvance}
          onChoose={(messageId, choiceId) =>
            persist(applyInboxChoice(game, messageId, choiceId))
          }
          onOpen={(messageId) => persist(markInboxRead(game, messageId))}
          onMarkAllRead={() => persist(markAllInboxRead(game))}
          onGoToMatch={() => router.push("/play?shell=1")}
          onRecruitment={(patch: Partial<CareerRecruitment>) =>
            persist(updateRecruitment(game, patch))
          }
          onFinalise={(transfer: CompletedTransfer) =>
            persist(finaliseTransfer(game, transfer))
          }
        />
      </div>
    </main>
  );
}
