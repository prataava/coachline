// COACHLINE Phase 3 — Career Hub route (game shell).
// Membaca career aktif dari coachline:game:career:* (key BARU).
// Tanpa career aktif tapi ada karier legacy (coachline:career) → tawarkan
// migrasi satu klik (F1) — key lama TIDAK dihapus. Tanpa keduanya →
// arahkan ke wizard.
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getClub, getClubs, getPlayerById, getPlayersByClub } from "@/lib/data/loader";
import type { Club, Player } from "@/lib/data/types";
import {
  advanceDate,
  applyInboxChoice,
  daysUntil,
  finaliseTransfer,
  formatGameDate,
  getRecruitment,
  loadUnifiedCareer,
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
  fixtureOnDate,
  nextFixture,
  opponentOf,
  type SeasonFixture,
} from "@/lib/game/fixtures";
import type { CareerState } from "@/lib/data/types";
import CareerHub, { transferToPlayer } from "@/components/game/career/CareerHub";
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
  // Batch 1 ROOT: error load data TIDAK ditelan — tampilkan error state
  // + tombol muat ulang (dulu catch kosong → hub tampil dengan skuad
  // kosong diam-diam).
  const [loadError, setLoadError] = useState<string | null>(null);
  // Ringkasan inline sesudah Continue (F1) — diteruskan ke CareerHub.
  const [advanceNote, setAdvanceNote] = useState<string | null>(null);

  const loadData = useCallback((active: CareerGame) => {
    let cancelled = false;
    setLoadError(null);
    (async () => {
      try {
        if (active.clubId) {
          const [c, players] = await Promise.all([
            getClub(active.clubId),
            getPlayersByClub(active.clubId),
          ]);
          if (cancelled) return;
          setClub(c ?? null);
          // Batch 4: gabungkan rekrutan musim ini ke skuad yang dimuat —
          // rekrutan bukan anggota database klub, jadi resolve catatan
          // lengkapnya via getPlayerById (klub diubah ke klub manajer);
          // bila tak termuat (mis. pemain generated), pakai
          // transferToPlayer. Dedupe per id: tidak ada yang ganda bila
          // rekrutan sudah ada di skuad klub.
          const rec = getRecruitment(active);
          const inSquad = new Set(players.map((p) => p.id));
          const recruited: Player[] = [];
          for (const t of rec.completed) {
            if (inSquad.has(t.playerId)) continue;
            const full = await getPlayerById(t.playerId);
            recruited.push(
              full
                ? { ...full, clubId: active.clubId }
                : transferToPlayer(
                    t,
                    active.clubId,
                    active.leagueIds[0] ?? null,
                  ),
            );
            inSquad.add(t.playerId);
          }
          if (cancelled) return;
          setSquad([...players, ...recruited]);
        }
        if (active.leagueIds.length > 0) {
          const all = await getClubs();
          if (!cancelled) {
            setLeagueClubs(
              all.filter((cl) => active.leagueIds.includes(cl.leagueId)),
            );
          }
        }
      } catch (err) {
        // Batch 1 ROOT: jangan telan error — tampilkan + tombol muat ulang.
        if (!cancelled) {
          setLeagueClubs([]);
          setLoadError(
            err instanceof Error
              ? `Gagal memuat data klub/skuad: ${err.message}`
              : "Gagal memuat data klub/skuad.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // Batch 1 ROOT: baca lewat loadUnifiedCareer — hub tidak buta bila
    // pointer `:active` hilang padahal slot berisi data.
    const unified = loadUnifiedCareer();
    const active = unified.game;
    setGame(active);
    setLegacy(active ? null : unified.legacy);
    setChecked(true);
    if (!active) return;
    return loadData(active);
  }, [loadData]);

  const persist = useCallback((next: CareerGame) => {
    setGame(next);
    saveGameCareer(next);
  }, []);

  // Kalender musim (F4) — audit live #4 (3 Des 2026): jadwal dibuat
  // SEKALI dan tersimpan bersama karier (`game.fixtures`). Bila karier
  // belum punya fixtures tersimpan (karier lama / baru dibuat),
  // bangun dari klub liga — lalu efek di bawah menyimpannya, jadi
  // kunjungan berikutnya memakai jadwal yang sama persis.
  const fixtures: SeasonFixture[] = useMemo(() => {
    if (game?.fixtures && game.fixtures.length > 0) return game.fixtures;
    return game?.clubId && leagueClubs.length > 1
      ? buildSeasonFixtures(leagueClubs, game.season)
      : [];
  }, [game?.fixtures, game?.clubId, game?.season, leagueClubs]);

  useEffect(() => {
    if (!game || (game.fixtures?.length ?? 0) > 0) return;
    if (!game.clubId || leagueClubs.length <= 1) return;
    const built = buildSeasonFixtures(leagueClubs, game.season);
    if (built.length === 0) return;
    try {
      persist({ ...game, fixtures: built });
    } catch {
      // Gagal simpan (mis. kuota) — jadwal tetap dipakai dari memori
      // sesi ini dan dibuat ulang saat load berikut.
    }
  }, [game, leagueClubs, persist]);

  // Continue (F4): maju langsung ke hari pertandingan berikutnya
  // (bukan +1 hari buta) — tanpa membanjiri inbox dengan event harian.
  // JANGAN PERNAH melompati laga yang belum dimainkan: bila laga
  // berikutnya adalah HARI INI dan belum ada hasilnya, Continue berhenti
  // di sini + menampilkan ajakan mainkan laga dulu (dulu: fallback
  // advanceDate(game, 1) melewati laga itu selamanya). Laga hari ini
  // yang SUDAH dimainkan boleh dilewati (+1 hari biasa).
  const handleAdvance = useCallback(() => {
    if (!game) return;
    if (game.clubId && fixtures.length > 0) {
      const next = nextFixture(fixtures, game.clubId, game.currentDate);
      if (next) {
        const played = game.results.some((r) => r.fixtureId === next.id);
        if (next.date === game.currentDate && !played) {
          const opp = opponentOf(next, game.clubId);
          setAdvanceNote(
            `Hari ini hari pertandingan — mainkan laga ${opp ? `vs ${opp.name} ` : ""}(Pekan ${next.round}) dulu sebelum melanjutkan.`,
          );
          return;
        }
        if (next.date > game.currentDate) {
          const days = daysUntil(game.currentDate, next.date);
          if (days > 0) {
            const advanced = advanceDate(game, days, {
              addDailyEvents: false,
            });
            persist(advanced);
            const opp = opponentOf(next, game.clubId);
            setAdvanceNote(
              `Maju ke ${formatGameDate(advanced.currentDate)} — hari pertandingan${opp ? ` vs ${opp.name}` : ""} (Pekan ${next.round}).`,
            );
            return;
          }
        }
      }
    }
    const advanced = advanceDate(game, 1);
    persist(advanced);
    const clubId = game.clubId;
    const following = clubId
      ? nextFixture(fixtures, clubId, advanced.currentDate)
      : null;
    if (following && clubId) {
      const opp = opponentOf(following, clubId);
      setAdvanceNote(
        `Maju ke ${formatGameDate(advanced.currentDate)} — laga berikutnya${opp ? ` vs ${opp.name}` : ""} (Pekan ${following.round}, ${formatGameDate(following.date)}).`,
      );
    } else if (clubId && fixtures.length > 0) {
      setAdvanceNote(
        `Maju ke ${formatGameDate(advanced.currentDate)} — tidak ada lagi laga musim ini.`,
      );
    } else {
      setAdvanceNote(`Maju ke ${formatGameDate(advanced.currentDate)}.`);
    }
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
            <div className="cl-hub-empty cl-anim-enter">
              <p className="cl-eyebrow">Belum Ada Karier</p>
              <h1 className="cl-display mt-2 text-4xl">Belum Ada Karier</h1>
              <div className="cl-wizard-step mt-6">
                <div className="cl-glass cl-hub-panel">
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada karier game yang tersimpan di perangkat ini dan
                    tidak ada karier lama yang bisa dimigrasikan. Mulai wizard
                    13 langkah untuk membuat karier manajer baru.
                  </p>
                  <ul className="mt-4 grid gap-2 text-sm">
                    <li className="cl-hub-empty-feat"><span className="cl-hub-check" aria-hidden="true" /><span>Pilih tipe karier, negara, liga, dan klub dari database 2026/27 (250 klub).</span></li>
                    <li className="cl-hub-empty-feat"><span className="cl-hub-check" aria-hidden="true" /><span>Buat profil manajer + avatar, atur gaya melatih dan kesulitan.</span></li>
                    <li className="cl-hub-empty-feat"><span className="cl-hub-check" aria-hidden="true" /><span>Mainkan musim lewat Career Hub: inbox, klasemen, jadwal, dan bursa transfer.</span></li>
                  </ul>
                  <Link href="/game/career" className="cl-btn-primary mt-5 inline-block">
                    Buat Karier
                  </Link>
                </div>
                <aside className="cl-wizard-side" aria-label="Yang menantimu">
                  <h3 className="cl-wizard-side-title">Yang Menantimu</h3>
                  <div className="cl-wizard-side-body">
                    <p className="cl-wizard-side-row"><span>Career Hub</span><strong>Beranda Klub kaca</strong></p>
                    <p className="cl-wizard-side-row"><span>Kotak Masuk</span><strong>Respons mengubah karier</strong></p>
                    <p className="cl-wizard-side-row"><span>Transfer</span><strong>Pusat Rekrutmen + negosiasi SMS</strong></p>
                    <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                      Karier tersimpan di perangkat ini (5 slot). Tidak ada
                      karier yang hilang bila kamu menutup game.
                    </p>
                  </div>
                </aside>
              </div>
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="cl-career">
      <div className="cl-career-shell cl-career-shell--wide">
        {loadError ? (
          <div role="alert" className="cl-career-panel" data-testid="hub-load-error">
            <p className="font-bold">Data klub/skuad gagal dimuat</p>
            <p className="mt-1 text-sm text-[var(--cl-text-2)]">{loadError}</p>
            <button
              type="button"
              className="cl-btn-primary mt-3"
              onClick={() => loadData(game)}
            >
              Muat Ulang
            </button>
          </div>
        ) : null}
        <CareerHub
          game={game}
          club={club}
          leagueClubs={leagueClubs}
          squad={squad}
          fixtures={fixtures}
          onAdvance={handleAdvance}
          advanceNote={advanceNote}
          onChoose={(messageId, choiceId) =>
            persist(applyInboxChoice(game, messageId, choiceId))
          }
          onOpen={(messageId) => persist(markInboxRead(game, messageId))}
          onMarkAllRead={() => persist(markAllInboxRead(game))}
          onGoToMatch={() => {
            // Kontrak dengan agen B2 (Wave 2): arahkan langsung ke
            // fixture HARI INI di /play/career — B2 mengimplementasikan
            // sisi penerima (auto-highlight fixture + teruskan
            // return=hub ke layar laga).
            const today = game.clubId
              ? fixtureOnDate(fixtures, game.clubId, game.currentDate)
              : null;
            router.push(
              today
                ? `/play/career?fixture=${encodeURIComponent(today.id)}&shell=1&return=hub`
                : "/play/career?shell=1&return=hub",
            );
          }}
          onRecruitment={(patch: Partial<CareerRecruitment>) =>
            persist(updateRecruitment(game, patch))
          }
          onFinalise={(transfer: CompletedTransfer) =>
            persist(finaliseTransfer(game, transfer))
          }
          // ROMBAK TOTAL (Agen 3): ganti taktik aktif memakai state
          // taktik YANG SUDAH ADA di CareerGame (tanpa hook engine baru).
          onSelectTactic={(tacticId: string) =>
            persist({ ...game, activeTacticId: tacticId })
          }
        />
      </div>
    </main>
  );
}
