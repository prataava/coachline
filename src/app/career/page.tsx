// COACHLINE — Career (Impl-2).
// Pilih liga → pilih klub → kontrak → tandatangani → /squad.
//
// Data liga/klub dari loader Impl-1 ("@/lib/data/loader") — database hasil
// riset manual musim 2026/27 (13 liga / 250 klub / 7.977 pemain).
"use client";

import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  boardTargetFor,
  generateContract,
  initialCareer,
} from "@/lib/engine/career-engine";
import {
  clearCareer,
  loadCareer,
  loadManagerDraft,
  saveCareer,
} from "@/lib/store/career-store";
import { getClubs, getLeagues } from "@/lib/data/loader";
import { ConfirmDialog } from "@/components/game/ui-kit";
import type { CareerState, Club, Contract, League, Manager } from "@/lib/data/types";

/** Data liga/klub dari loader (database riset manual 2026/27) — dimuat lazy. */
function loadLeagueData(): Promise<{ leagues: League[]; clubs: Club[] }> {
  return Promise.all([getLeagues(), getClubs()]).then(([leagues, clubs]) => ({
    leagues,
    clubs,
  }));
}

function formatEur(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

function financeLabel(finances: number): string {
  if (finances >= 75) return "Sehat";
  if (finances >= 50) return "Stabil";
  if (finances >= 30) return "Ketat";
  return "Kritis";
}

export default function CareerPage() {
  const router = useRouter();
  const [manager, setManager] = useState<Manager | null>(null);
  const [existing, setExisting] = useState<CareerState | null>(null);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leagueId, setLeagueId] = useState<string>("");
  const [clubId, setClubId] = useState<string>("");
  const [duration, setDuration] = useState(2);
  const [resetOpen, setResetOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setManager(loadManagerDraft());
    setExisting(loadCareer());
    let cancelled = false;
    (async () => {
      try {
        const [leaguesData, clubsData] = await Promise.all([
          getLeagues(),
          getClubs(),
        ]);
        if (!cancelled) {
          setLeagues(leaguesData);
          setClubs(clubsData);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Gagal memuat data liga.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredClubs = useMemo(
    () => (leagueId ? clubs.filter((c) => c.leagueId === leagueId) : clubs),
    [clubs, leagueId],
  );

  const selectedClub = useMemo(
    () => clubs.find((c) => c.id === clubId) ?? null,
    [clubs, clubId],
  );

  const contract: Contract | null = useMemo(() => {
    if (!selectedClub || !manager) return null;
    return generateContract(selectedClub, manager, duration);
  }, [selectedClub, manager, duration]);

  function pickLeague(id: string) {
    setLeagueId(id);
    setClubId("");
  }

  function signContract() {
    if (!manager || !contract) return;
    const career = initialCareer(manager, contract);
    saveCareer(career);
    router.push("/squad");
  }

  function resetCareer() {
    clearCareer();
    setExisting(null);
    setResetOpen(false);
  }

  // Karier sudah ada: tawarkan lanjut atau mulai baru.
  if (existing) {
    const clubName =
      clubs.find((c) => c.id === existing.contract.clubId)?.name ??
      existing.contract.clubId;
    return (
      <GameLegacyWrapper title="Karier">
        <main className="cl-legacy-page cl-fade-up mx-auto max-w-4xl px-4 py-8">
          <header className="cl-topbar">
            <div className="min-w-0">
              <p className="cl-eyebrow">Karier Aktif</p>
              <h1 className="cl-display mt-2 text-4xl sm:text-[2.75rem]">Karier Saya</h1>
            </div>
          </header>
        <div className="cl-glass-card cl-glass-card-active mt-6">
          <p className="text-sm text-[var(--cl-text-2)]">Pelatih</p>
          <p className="text-xl font-black">{existing.manager.name}</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            {clubName} · Musim {existing.season} · Minggu {existing.week}
          </p>
          <dl className="mt-4 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
              <dt className="text-xs text-[var(--cl-text-3)]">Gaji / tahun</dt>
              <dd className="font-bold">{formatEur(existing.contract.salaryPerYear)}</dd>
            </div>
            <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
              <dt className="text-xs text-[var(--cl-text-3)]">Target liga</dt>
              <dd className="font-bold">{existing.contract.leagueTarget}</dd>
            </div>
            <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
              <dt className="text-xs text-[var(--cl-text-3)]">Durasi kontrak</dt>
              <dd className="font-bold">{existing.contract.durationYears} tahun</dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => router.push("/squad")}
              className="cl-btn-primary"
            >
              Lanjutkan ke Skuad
            </button>
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="rounded-xl border border-red-400/60 px-5 py-2.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/10"
            >
              Mulai Karier Baru
            </button>
          </div>
        </div>

        {/* Konfirmasi reset karier */}
        <ConfirmDialog
          open={resetOpen}
          onConfirm={resetCareer}
          onCancel={() => setResetOpen(false)}
          title="Mulai Karier Baru?"
          message="Karier yang ada akan dihapus dan kamu memulai dari awal. Tindakan ini tidak bisa dibatalkan."
          confirmLabel="Ya, hapus karier ini"
          testId="reset-career-confirm-dialog"
        />
        </main>
      </GameLegacyWrapper>
    );
  }

  return (
    <GameLegacyWrapper title="Karier">
      <main className="cl-legacy-page cl-fade-up mx-auto max-w-6xl px-4 py-8">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-eyebrow">Karier · Pilih Klub</p>
          <h1 className="cl-display mt-2 text-4xl sm:text-[2.75rem]">Pilih Karier</h1>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            Pilih liga dan klub, pelajari target dewan, lalu tandatangani kontrakmu.
          </p>
        </div>
      </header>

      {!manager && (
        <div className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-5">
          <p className="font-bold text-amber-300">Kamu belum membuat pelatih.</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            Buat dulu identitas pelatihmu di Manager Creator sebelum memilih klub.
          </p>
          <button
            type="button"
            onClick={() => router.push("/creator")}
            className="cl-btn-primary mt-4"
          >
            Buka Manager Creator
          </button>
        </div>
      )}

      {manager && (
        <div className="mt-6 cl-glass-card p-4">
          <p className="text-sm text-[var(--cl-text-2)]">
            Melatih sebagai{" "}
            <span className="font-bold text-white">{manager.name}</span> ·{" "}
            {manager.license} · Reputasi {manager.reputation} ·{" "}
            {manager.nationality}
          </p>
        </div>
      )}

      {loadError && (
        <div className="mt-6 rounded-2xl border border-red-400/40 bg-red-500/10 p-5">
          <p className="font-bold text-red-300">Data liga gagal dimuat.</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoadError(null);
              loadLeagueData()
                .then(({ leagues: l, clubs: c }) => {
                  setLeagues(l);
                  setClubs(c);
                })
                .catch((err: unknown) =>
                  setLoadError(
                    err instanceof Error
                      ? err.message
                      : "Gagal memuat data liga.",
                  ),
                );
            }}
            className="cl-btn-primary mt-4"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {!loadError && leagues.length === 0 && (
        <div className="mt-6 cl-glass-card p-5">
          <p className="font-bold">Memuat database liga…</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            Daftar liga dan klub dunia (musim 2026/27) sedang dimuat. Setelah
            tersedia, daftar klub akan muncul di sini dan kamu bisa langsung
            memilih klub serta menandatangani kontrak.
          </p>
        </div>
      )}

      {manager && leagues.length > 0 && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
          {/* Pilih liga + klub */}
          <section>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--cl-text-2)]" htmlFor="liga">
              Liga
            </label>
            <select
              id="liga"
              className="w-full rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--cl-pitch-bright)]"
              value={leagueId}
              onChange={(e) => pickLeague(e.target.value)}
            >
              <option value="">Semua liga</option>
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.country})
                </option>
              ))}
            </select>

            <ul className="mt-4 grid gap-2">
              {filteredClubs.length === 0 && (
                <li className="rounded-xl border border-[var(--cl-line)] p-4 text-sm text-[var(--cl-text-2)]">
                  Tidak ada klub untuk pilihan ini.
                </li>
              )}
              {filteredClubs.map((club) => {
                const active = club.id === clubId;
                return (
                  <li key={club.id}>
                    <button
                      type="button"
                      onClick={() => setClubId(club.id)}
                      aria-pressed={active}
                      className={`w-full rounded-xl border p-4 text-left transition ${
                        active
                          ? "border-pitch-400 bg-pitch-500/10"
                          : "border-[var(--cl-line)] hover:border-[var(--cl-line-strong)]"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-bold">{club.name}</span>
                        <span className="rounded-lg bg-[var(--cl-surface-2)] px-2 py-1 text-xs font-semibold">
                          Rep. {club.reputation}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-[var(--cl-text-2)]">
                        {club.stadium} · {club.country}
                      </span>
                      <span className="mt-2 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-md bg-[var(--cl-surface-2)] px-2 py-1">
                          Keuangan: {financeLabel(club.finances)} ({club.finances})
                        </span>
                        <span className="rounded-md bg-[var(--cl-surface-2)] px-2 py-1">
                          Fasilitas: {club.facilities}
                        </span>
                        <span className="rounded-md bg-[var(--cl-surface-2)] px-2 py-1">
                          Target: {club.boardTarget}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Detail klub + kontrak */}
          <section>
            {!selectedClub && (
              <div className="cl-glass-card p-5 text-sm text-[var(--cl-text-2)]">
                Pilih sebuah klub untuk melihat detail dan kontrak yang ditawarkan.
              </div>
            )}
            {selectedClub && contract && (
              <div className="cl-glass-card p-5">
                <h2 className="text-xl font-black">{selectedClub.name}</h2>
                <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                  {selectedClub.stadium} · {selectedClub.country}
                </p>
                <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Reputasi klub</dt>
                    <dd className="font-bold">{selectedClub.reputation}</dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Kondisi finansial</dt>
                    <dd className="font-bold">
                      {financeLabel(selectedClub.finances)} ({selectedClub.finances})
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Fasilitas latihan</dt>
                    <dd className="font-bold">{selectedClub.facilities}</dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Rival utama</dt>
                    <dd className="font-bold">{selectedClub.rival}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-sm">
                  <span className="text-[var(--cl-text-3)]">Target dewan: </span>
                  <span className="font-semibold">{boardTargetFor(selectedClub)}</span>
                </p>

                <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                  Kontrak yang ditawarkan
                </h3>
                <div className="mt-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--cl-text-2)]" htmlFor="durasi">
                    Durasi kontrak
                  </label>
                  <div className="flex gap-2" role="group" aria-label="Durasi kontrak">
                    {[1, 2, 3].map((y) => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setDuration(y)}
                        aria-pressed={duration === y}
                        className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                          duration === y
                            ? "bg-pitch-500 text-night-900"
                            : "border border-[var(--cl-line-strong)] text-[var(--cl-text-2)] hover:bg-[var(--cl-surface-2)]"
                        }`}
                      >
                        {y} tahun
                      </button>
                    ))}
                  </div>
                </div>
                <dl className="mt-3 grid gap-2">
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Gaji per tahun</dt>
                    <dd className="text-lg font-black text-[var(--cl-pitch-bright)]">{formatEur(contract.salaryPerYear)}</dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Target liga</dt>
                    <dd className="font-semibold">{contract.leagueTarget}</dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Target piala</dt>
                    <dd className="font-semibold">{contract.cupTarget}</dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Target pemain muda</dt>
                    <dd className="font-semibold">{contract.youthTarget}</dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Bonus</dt>
                    <dd className="text-sm font-semibold">{contract.bonus}</dd>
                  </div>
                  <div className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">Klausul pemutusan</dt>
                    <dd className="text-sm font-semibold">{contract.releaseClause}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={signContract}
                  className="cl-btn-primary mt-5 w-full justify-center"
                >
                  Tandatangani Kontrak
                </button>
              </div>
            )}
          </section>
        </div>
      )}
      </main>
    </GameLegacyWrapper>
  );
}
