// COACHLINE Phase 3 — Manager Career wizard (13 langkah, game-first).
// Alur FM27 Mobile §F spec: 1 Tipe Karier → 2 Gender/Tim → 3 Negara →
// 4 Liga → 5 Klub → 6 Dunia Game → 7 Profil Manajer → 8 Gaya Melatih →
// 9 Kesulitan → 10 Keuangan → 11 Opsi Lain → 12 Ringkasan → 13 Mulai.
// Tipe yang datanya belum ada (Women's, International) ditampilkan JUJUR
// dan memblokir lanjut — tidak ada karier rusak.
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import CoachAvatar, {
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_META,
  SKIN_TONES,
} from "@/components/CoachAvatar";
import { getClubs, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import type { Club, League } from "@/lib/data/types";
import {
  CAREER_TYPE_META,
  DIFFICULTY_META,
  canProceed,
  createCareerGame,
  defaultDraft,
  listGameCareerSlots,
  loadActiveGameCareer,
  saveGameCareer,
  validateDraft,
  type CareerDraft,
  type DifficultyId,
  type GameCareerType,
  type JobOffer,
} from "@/lib/game/career-store";
import { boardTargetFor } from "@/lib/engine/career-engine";
import WizardStepper, { WIZARD_STEPS } from "@/components/game/career/WizardStepper";
import "@/components/game/career/career.css";

const COUNTRIES = [
  "Indonesia", "Inggris", "Spanyol", "Jerman", "Italia", "Prancis",
  "Belanda", "Portugal", "Brasil", "Argentina", "Jepang",
  "Korea Selatan", "Arab Saudi", "Amerika Serikat", "Turki", "Kroasia",
];

const LEADERSHIP = ["Motivator", "Taktisi", "Disiplin", "Pengembang Muda", "Manajer Pemain"] as const;
const PHILOSOPHIES = [
  { id: "possession", label: "Possession Football" },
  { id: "tiki-taka", label: "Tiki-Taka" },
  { id: "gegenpressing", label: "Gegenpressing" },
  { id: "high-press", label: "High Press" },
  { id: "counter-attack", label: "Counter Attack" },
  { id: "direct", label: "Direct Football" },
  { id: "positional-play", label: "Positional Play" },
  { id: "low-block", label: "Low Block" },
  { id: "mid-block", label: "Mid Block" },
  { id: "vertical-tiki-taka", label: "Vertical Tiki-Taka" },
  { id: "custom", label: "Custom Philosophy" },
] as const;

/**
 * Wizard karier 13 langkah sebagai komponen — dipakai rute /game/career
 * DAN layar `career-wizard` di dalam shell game (F3). Bila `onStarted`
 * diisi (dipakai shell), selesai wizard memanggilnya alih-alih
 * router.push ke /game/career/hub — layar tetap di dalam shell.
 * `onOpenHub` yang sama dipakai tombol "Lanjutkan Karier" bila sudah
 * ada karier aktif (di dalam shell, jangan navigasi URL keluar shell).
 */
export function GameCareerWizard({
  onStarted,
  onOpenHub,
}: {
  onStarted?: () => void;
  onOpenHub?: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<CareerDraft>(() => defaultDraft());
  const [step, setStep] = useState(0);
  const [visited, setVisited] = useState<number[]>([0]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [active, setActive] = useState<ReturnType<typeof loadActiveGameCareer>>(null);
  const [slot, setSlot] = useState(1);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [occupiedSlots, setOccupiedSlots] = useState<number[]>([]);

  useEffect(() => {
    setActive(loadActiveGameCareer());
    setOccupiedSlots(listGameCareerSlots().map((s) => s.slot));
    const firstFree = listGameCareerSlots().map((s) => s.slot);
    setSlot([1, 2, 3, 4, 5].find((n) => !firstFree.includes(n)) ?? 1);
    let cancelled = false;
    Promise.all([getLeagues(), getClubs()])
      .then(([l, c]) => {
        if (!cancelled) {
          setLeagues(l);
          setClubs(c);
        }
      })
      .catch((err: unknown) =>
        !cancelled &&
        setLoadError(err instanceof Error ? err.message : "Gagal memuat data liga."),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  const errors = useMemo(() => validateDraft(draft), [draft]);
  const stepError = errors.find((e) => e.step === step)?.message ?? null;
  const canNext = canProceed(draft, step);

  const nationsInData = useMemo(
    () => [...new Set(leagues.map((l) => l.country))].sort(),
    [leagues],
  );
  const filteredLeagues = useMemo(
    () =>
      draft.nations && draft.nations.length > 0
        ? leagues.filter((l) => draft.nations!.includes(l.country))
        : leagues,
    [leagues, draft.nations],
  );
  const filteredClubs = useMemo(
    () =>
      draft.leagueIds && draft.leagueIds.length > 0
        ? clubs.filter((c) => draft.leagueIds!.includes(c.leagueId))
        : clubs,
    [clubs, draft.leagueIds],
  );
  const selectedClub = useMemo(
    () => clubs.find((c) => c.id === draft.clubId) ?? null,
    [clubs, draft.clubId],
  );
  const selectedType = CAREER_TYPE_META.find((m) => m.id === draft.careerType);

  function patch(p: Partial<CareerDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }
  function patchManager(p: Partial<NonNullable<CareerDraft["manager"]>>) {
    setDraft((d) => ({ ...d, manager: { ...d.manager, ...p } }));
  }
  function patchStyle(p: Partial<NonNullable<CareerDraft["coachingStyle"]>>) {
    setDraft((d) => ({ ...d, coachingStyle: { ...d.coachingStyle, ...p } }));
  }
  function toggle<T>(list: T[] | undefined, value: T): T[] {
    const arr = list ?? [];
    return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
  }

  function goTo(s: number) {
    if (s < 0 || s >= WIZARD_STEPS.length) return;
    if (s > step && !canProceed(draft, step)) return;
    setStep(s);
    setVisited((v) => (v.includes(s) ? v : [...v, s]));
  }

  async function startCareer() {
    setStartError(null);
    setStarting(true);
    try {
      let squadNames: string[] = [];
      let jobOffers: JobOffer[] = [];
      let boardTarget: string | undefined;
      if (draft.clubId) {
        const players = await getPlayersByClub(draft.clubId);
        squadNames = [...players]
          .sort((a, b) => b.overall - a.overall)
          .slice(0, 3)
          .map((p) => p.name);
        if (selectedClub) boardTarget = boardTargetFor(selectedClub);
      } else if (draft.careerType === "unemployed") {
        const offers = [...filteredClubs]
          .sort((a, b) => b.reputation - a.reputation)
          .slice(0, 3);
        jobOffers = offers.map((c) => ({
          clubId: c.id,
          clubName: c.name,
          leagueName: leagues.find((l) => l.id === c.leagueId)?.name ?? c.leagueId,
          boardTarget: boardTargetFor(c),
        }));
      }
      const game = createCareerGame(draft, {
        slot,
        squadNames,
        jobOffers,
        boardTarget,
      });
      saveGameCareer(game);
      if (onStarted) {
        onStarted();
      } else {
        router.push("/game/career/hub");
      }
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "Gagal memulai karier.");
    } finally {
      setStarting(false);
    }
  }

  if (active) {
    return (
      <main className="cl-career">
        <div className="cl-career-shell">
          <p className="cl-eyebrow">Manager Career · Game</p>
          <h1 className="cl-display mt-2 text-4xl">Karier Aktif</h1>
          <div className="cl-career-panel mt-6">
            <p className="text-xl font-black">{active.manager.name}</p>
            <p className="mt-1 text-sm text-[var(--cl-text-2)]">
              {active.clubName ?? "Tanpa Klub"} · {active.leagueName ?? "—"} · Musim {active.season}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {onOpenHub ? (
                <button
                  type="button"
                  className="cl-btn-primary"
                  data-testid="continue-active-career"
                  onClick={onOpenHub}
                >
                  Lanjutkan Karier
                </button>
              ) : (
                <Link href="/game/career/hub" className="cl-btn-primary" data-testid="continue-active-career">
                  Lanjutkan Karier
                </Link>
              )}
              <button
                type="button"
                className="cl-btn-ghost"
                onClick={() => {
                  setActive(null);
                  setDraft(defaultDraft());
                  setStep(0);
                  setVisited([0]);
                }}
              >
                Buat Karier Baru
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--cl-text-2)]";

  return (
    <main className="cl-career">
      <div className="cl-career-shell">
        <p className="cl-eyebrow">Manager Career · Musim 2026/27</p>
        <h1 className="cl-display mt-2 text-4xl">Buat Karier Manajer</h1>
        <p className="mt-1 text-sm text-[var(--cl-text-2)]">
          Langkah {step + 1} dari {WIZARD_STEPS.length}: {WIZARD_STEPS[step]}
        </p>

        <div className="mt-5">
          <WizardStepper step={step} onJump={goTo} visited={visited} />
        </div>

        {loadError && (
          <div className="cl-career-notice mt-4" role="alert">
            Data liga gagal dimuat: {loadError} Jalankan &quot;npm run data:split&quot; lalu muat ulang.
          </div>
        )}
        {stepError && (
          <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            {stepError}
          </p>
        )}

        <section className="cl-career-panel mt-4" aria-label={`Langkah ${step + 1}: ${WIZARD_STEPS[step]}`}>
          {/* 1 — Tipe Karier */}
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {CAREER_TYPE_META.map((t) => (
                <div key={t.id}>
                  <button
                    type="button"
                    className="cl-career-opt"
                    data-selected={draft.careerType === t.id}
                    onClick={() => patch({ careerType: t.id as GameCareerType })}
                    aria-pressed={draft.careerType === t.id}
                    data-testid={`career-type-${t.id}`}
                  >
                    <span className="block font-bold">{t.label}</span>
                    <span className="opt-desc block">{t.desc}</span>
                    {!t.available && (
                      <span className="mt-2 block text-xs font-bold text-amber-300">
                        Belum tersedia — {t.unavailableReason}
                      </span>
                    )}
                  </button>
                  {draft.careerType === t.id && !t.available && (
                    <p className="cl-career-notice mt-2">{t.unavailableReason}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 2 — Gender / Team Type */}
          {step === 1 && (
            <div className="grid gap-5">
              <div>
                <span className={labelCls}>Jenis kelamin manajer</span>
                <div className="flex gap-2">
                  {(["Pria", "Wanita"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      className="cl-career-opt"
                      style={{ width: "auto", padding: "10px 20px" }}
                      data-selected={draft.managerGender === g}
                      aria-pressed={draft.managerGender === g}
                      data-testid={`manager-gender-${g}`}
                      onClick={() => {
                        patch({ managerGender: g });
                        patchManager({ gender: g });
                      }}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className={labelCls}>Tipe tim</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="cl-career-opt"
                    style={{ width: "auto", padding: "10px 20px" }}
                    data-selected={draft.teamType === "mens"}
                    aria-pressed={draft.teamType === "mens"}
                    data-testid="team-type-mens"
                    onClick={() => patch({ teamType: "mens" })}
                  >
                    Tim Pria
                  </button>
                  <button
                    type="button"
                    className="cl-career-opt"
                    style={{ width: "auto", padding: "10px 20px" }}
                    data-selected={draft.teamType === "womens"}
                    aria-pressed={draft.teamType === "womens"}
                    data-testid="team-type-womens"
                    onClick={() => patch({ teamType: "womens" })}
                  >
                    Tim Wanita
                  </button>
                </div>
                {draft.teamType === "womens" && (
                  <p className="cl-career-notice mt-3">
                    Data liga wanita belum tersedia di database (baru 13 liga
                    pria). Pilih Tim Pria untuk melanjutkan — kami tidak akan
                    membiarkanmu masuk ke karier yang rusak.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 3 — Negara */}
          {step === 2 && (
            <div>
              <p className="text-sm text-[var(--cl-text-2)]">
                Pilih satu atau beberapa negara. Liga yang tersedia mengikuti
                pilihanmu. Data dari database riset 2026/27 (13 liga).
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(nationsInData.length > 0 ? nationsInData : COUNTRIES).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="cl-career-opt"
                    style={{ width: "auto", padding: "10px 16px" }}
                    data-selected={draft.nations?.includes(n)}
                    aria-pressed={draft.nations?.includes(n)}
                    data-testid={`nation-${n}`}
                    onClick={() => patch({ nations: toggle(draft.nations, n) })}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {leagues.length === 0 && !loadError && (
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">Memuat database liga…</p>
              )}
            </div>
          )}

          {/* 4 — Liga */}
          {step === 3 && (
            <div>
              <p className="text-sm text-[var(--cl-text-2)]">
                Pilih liga aktif musim ini. Bisa lebih dari satu bila perangkatmu
                memungkinkan.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {filteredLeagues.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="cl-career-opt"
                    data-selected={draft.leagueIds?.includes(l.id)}
                    aria-pressed={draft.leagueIds?.includes(l.id)}
                    data-testid={`league-${l.id}`}
                    onClick={() => patch({ leagueIds: toggle(draft.leagueIds, l.id) })}
                  >
                    <span className="block font-bold">{l.name}</span>
                    <span className="opt-desc block">{l.country} · {l.season}</span>
                  </button>
                ))}
              </div>
              {filteredLeagues.length === 0 && (
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Tidak ada liga untuk negara yang dipilih. Kembali dan pilih negara lain.
                </p>
              )}
            </div>
          )}

          {/* 5 — Klub */}
          {step === 4 && (
            <div>
              {draft.careerType === "unemployed" ? (
                <div className="cl-career-notice">
                  Karier menganggur: kamu tidak memilih klub sekarang. Tawaran
                  pekerjaan dari klub di liga yang kamu pilih akan masuk ke
                  Inbox begitu karier dimulai.
                </div>
              ) : (
                <>
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Pilih klub dari {filteredClubs.length} klub di liga terpilih
                    (data nyata musim 2026/27).
                  </p>
                  <div className="mt-3 grid max-h-[420px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredClubs.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="cl-career-opt"
                        data-selected={draft.clubId === c.id}
                        aria-pressed={draft.clubId === c.id}
                        data-testid={`club-${c.id}`}
                        onClick={() =>
                          patch({
                            clubId: c.id,
                            clubName: c.name,
                            leagueName: leagues.find((l) => l.id === c.leagueId)?.name ?? c.leagueId,
                            clubReputation: c.reputation,
                          })
                        }
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-bold">{c.name}</span>
                          <span className="rounded-lg bg-[var(--cl-surface-2)] px-2 py-1 text-xs font-semibold">
                            Rep. {c.reputation}
                          </span>
                        </span>
                        <span className="opt-desc block">{c.stadium} · {c.country}</span>
                        <span className="opt-desc block">Target: {c.boardTarget} · Rival: {c.rival}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 6 — Dunia Game */}
          {step === 5 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cl-line)] px-3 py-2.5 text-sm">
                <span>Gunakan pemain asli (database 2026/27)</span>
                <input
                  type="checkbox"
                  checked={draft.worldConfig?.useRealPlayers ?? true}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, useRealPlayers: e.target.checked } })}
                />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cl-line)] px-3 py-2.5 text-sm">
                <span>Gunakan pemain generated (SIMULASI)</span>
                <input
                  type="checkbox"
                  checked={draft.worldConfig?.useGeneratedPlayers ?? false}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, useGeneratedPlayers: e.target.checked } })}
                />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cl-line)] px-3 py-2.5 text-sm">
                <span>Attribute masking (atribut tersembunyi)</span>
                <input
                  type="checkbox"
                  checked={draft.worldConfig?.attributeMasking ?? true}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, attributeMasking: e.target.checked } })}
                />
              </label>
              <div>
                <label className={labelCls} htmlFor="db-date">Tanggal database</label>
                <input
                  id="db-date"
                  type="date"
                  className="cl-input w-full"
                  value={draft.worldConfig?.databaseDate ?? "2026-07-01"}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, databaseDate: e.target.value } })}
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="transfer-settings">Pengaturan transfer</label>
                <select
                  id="transfer-settings"
                  className="cl-input w-full"
                  value={draft.worldConfig?.transferSettings ?? "realistic"}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, transferSettings: e.target.value as "realistic" | "relaxed" | "strict" } })}
                >
                  <option value="realistic">Realistis</option>
                  <option value="relaxed">Longgar</option>
                  <option value="strict">Ketat</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="fin-reg">Regulasi finansial</label>
                <select
                  id="fin-reg"
                  className="cl-input w-full"
                  value={draft.worldConfig?.financialRegulation ?? "standard"}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, financialRegulation: e.target.value as "strict" | "standard" | "off" } })}
                >
                  <option value="strict">Ketat (FFP)</option>
                  <option value="standard">Standar</option>
                  <option value="off">Mati</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="league-activity">Aktivitas liga</label>
                <select
                  id="league-activity"
                  className="cl-input w-full"
                  value={draft.worldConfig?.leagueActivity ?? "selected"}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, leagueActivity: e.target.value as "all" | "selected" | "minimal" } })}
                >
                  <option value="selected">Liga terpilih saja</option>
                  <option value="all">Semua liga aktif</option>
                  <option value="minimal">Minimal</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="sim-detail">Detail simulasi</label>
                <select
                  id="sim-detail"
                  className="cl-input w-full"
                  value={draft.worldConfig?.simulationDetail ?? "key"}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, simulationDetail: e.target.value as "full" | "key" | "minimal" } })}
                >
                  <option value="key">Laga kunci saja</option>
                  <option value="full">Penuh</option>
                  <option value="minimal">Minimal</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="game-speed">Kecepatan game</label>
                <select
                  id="game-speed"
                  className="cl-input w-full"
                  value={draft.worldConfig?.gameSpeed ?? "normal"}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, gameSpeed: e.target.value as "slow" | "normal" | "fast" } })}
                >
                  <option value="slow">Lambat</option>
                  <option value="normal">Normal</option>
                  <option value="fast">Cepat</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="season-length">Panjang musim</label>
                <select
                  id="season-length"
                  className="cl-input w-full"
                  value={draft.worldConfig?.seasonLength ?? "full"}
                  onChange={(e) => patch({ worldConfig: { ...draft.worldConfig, seasonLength: e.target.value as "full" | "short" } })}
                >
                  <option value="full">Penuh</option>
                  <option value="short">Pendek</option>
                </select>
              </div>
            </div>
          )}

          {/* 7 — Profil Manajer */}
          {step === 6 && (
            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor="manager-name">Nama pelatih *</label>
                  <input
                    id="manager-name"
                    className="cl-input w-full"
                    value={draft.manager?.name ?? ""}
                    onChange={(e) => patchManager({ name: e.target.value })}
                    placeholder="cth. Farhan Agustian Pratama"
                    data-testid="manager-name"
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="manager-age">Umur (25–70) *</label>
                  <input
                    id="manager-age"
                    type="number"
                    min={25}
                    max={70}
                    className="cl-input w-full"
                    value={draft.manager?.age ?? 35}
                    onChange={(e) => patchManager({ age: Number(e.target.value) })}
                    data-testid="manager-age"
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="manager-nation">Kewarganegaraan</label>
                  <select
                    id="manager-nation"
                    className="cl-input w-full"
                    value={draft.manager?.nationality ?? "Indonesia"}
                    onChange={(e) => patchManager({ nationality: e.target.value })}
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="manager-license">Lisensi kepelatihan</label>
                  <select
                    id="manager-license"
                    className="cl-input w-full"
                    value={draft.manager?.license ?? "Tanpa Lisensi"}
                    onChange={(e) => patchManager({ license: e.target.value as NonNullable<CareerDraft["manager"]>["license"] })}
                  >
                    {["Tanpa Lisensi", "Lisensi C", "Lisensi B", "Lisensi A", "Lisensi Pro"].map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="manager-exp">Pengalaman melatih</label>
                  <select
                    id="manager-exp"
                    className="cl-input w-full"
                    value={draft.manager?.experience ?? "Tanpa Pengalaman"}
                    onChange={(e) => patchManager({ experience: e.target.value })}
                  >
                    {["Tanpa Pengalaman", "Akademi / Amatir", "Asisten Pelatih Profesional", "Pelatih Divisi Bawah", "Pelatih Liga Utama", "Pelatih Tim Nasional"].map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className={labelCls}>Warna kulit</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {SKIN_TONES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => patchManager({ skinTone: t.value })}
                        aria-pressed={draft.manager?.skinTone === t.value}
                        aria-label={`Warna kulit ${t.label}`}
                        className="h-9 w-9 rounded-full border-2"
                        style={{
                          backgroundColor: t.value,
                          borderColor: draft.manager?.skinTone === t.value ? "var(--cl-pitch-bright)" : "var(--cl-line)",
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Gaya rambut</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {HAIR_STYLES.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => patchManager({ hairStyle: h })}
                        aria-pressed={draft.manager?.hairStyle === h}
                        className="cl-career-opt"
                        style={{ width: "auto", padding: "8px 12px" }}
                        data-selected={draft.manager?.hairStyle === h}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Warna rambut</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {HAIR_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => patchManager({ hairColor: c.value })}
                        aria-pressed={draft.manager?.hairColor === c.value}
                        aria-label={`Warna rambut ${c.label}`}
                        className="h-9 w-9 rounded-full border-2"
                        style={{
                          backgroundColor: c.value,
                          borderColor: draft.manager?.hairColor === c.value ? "var(--cl-pitch-bright)" : "var(--cl-line)",
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className={labelCls} htmlFor="manager-outfit">Outfit</label>
                  <select
                    id="manager-outfit"
                    className="cl-input w-full"
                    value={draft.manager?.outfit ?? "formal"}
                    onChange={(e) => patchManager({ outfit: e.target.value as NonNullable<CareerDraft["manager"]>["outfit"] })}
                  >
                    {(Object.keys(OUTFIT_META) as (keyof typeof OUTFIT_META)[]).map((o) => (
                      <option key={o} value={o}>{OUTFIT_META[o].label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <aside>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                  Avatar 3D realistis
                </p>
                <CoachAvatar
                  key={`${draft.manager?.outfit}-${draft.manager?.skinTone}-${draft.manager?.hairStyle}-${draft.manager?.hairColor}`}
                  manager={{
                    skinTone: draft.manager?.skinTone ?? "#c98f5f",
                    hairStyle: draft.manager?.hairStyle ?? "Pendek",
                    hairColor: draft.manager?.hairColor ?? "#171412",
                    outfit: draft.manager?.outfit ?? "formal",
                    heightCm: draft.manager?.heightCm ?? 178,
                    build: draft.manager?.build ?? "Rata-rata",
                  }}
                  quality="medium"
                />
                <p className="mt-2 text-center text-sm font-semibold">
                  {draft.manager?.name || "Pelatih Baru"}
                </p>
              </aside>
            </div>
          )}

          {/* 8 — Gaya Melatih */}
          {step === 7 && (
            <div className="grid gap-5">
              <div>
                <span className={labelCls}>Gaya kepemimpinan</span>
                <div className="mt-1 flex flex-wrap gap-2">
                  {LEADERSHIP.map((l) => (
                    <button
                      key={l}
                      type="button"
                      className="cl-career-opt"
                      style={{ width: "auto", padding: "10px 16px" }}
                      data-selected={draft.coachingStyle?.leadership === l}
                      aria-pressed={draft.coachingStyle?.leadership === l}
                      data-testid={`leadership-${l}`}
                      onClick={() => {
                        patchStyle({ leadership: l });
                        patchManager({ leadership: l });
                      }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className={labelCls}>Filosofi permainan</span>
                <div className="mt-1 grid gap-2 sm:grid-cols-2">
                  {PHILOSOPHIES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="cl-career-opt"
                      data-selected={draft.coachingStyle?.philosophy === p.id}
                      aria-pressed={draft.coachingStyle?.philosophy === p.id}
                      data-testid={`philosophy-${p.id}`}
                      onClick={() => {
                        patchStyle({ philosophy: p.id });
                        patchManager({ philosophy: p.id });
                      }}
                    >
                      <span className="block font-bold">{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="mentality">Mentalitas tim</label>
                  <select
                    id="mentality"
                    className="cl-input w-full"
                    value={draft.coachingStyle?.mentality ?? "Seimbang"}
                    onChange={(e) => patchStyle({ mentality: e.target.value as "Bertahan" | "Seimbang" | "Menyerang" })}
                  >
                    <option value="Bertahan">Bertahan</option>
                    <option value="Seimbang">Seimbang</option>
                    <option value="Menyerang">Menyerang</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="pressing">Intensitas pressing</label>
                  <select
                    id="pressing"
                    className="cl-input w-full"
                    value={draft.coachingStyle?.pressing ?? "Sedang"}
                    onChange={(e) => patchStyle({ pressing: e.target.value as "Rendah" | "Sedang" | "Tinggi" | "Ekstrem" })}
                  >
                    <option value="Rendah">Rendah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Tinggi">Tinggi</option>
                    <option value="Ekstrem">Ekstrem</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 9 — Kesulitan */}
          {step === 8 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(Object.keys(DIFFICULTY_META) as DifficultyId[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  className="cl-career-opt"
                  data-selected={draft.difficulty === d}
                  aria-pressed={draft.difficulty === d}
                  data-testid={`difficulty-${d}`}
                  onClick={() => patch({ difficulty: d })}
                >
                  <span className="block font-bold">{DIFFICULTY_META[d].label}</span>
                  <span className="opt-desc block">{DIFFICULTY_META[d].desc}</span>
                  <span className="opt-desc block">
                    Kepercayaan dewan awal {DIFFICULTY_META[d].boardStart} · anggaran ×{DIFFICULTY_META[d].budgetMult}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* 10 — Keuangan */}
          {step === 9 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="ffp">Aturan Financial Fair Play</label>
                <select
                  id="ffp"
                  className="cl-input w-full"
                  value={draft.financialRules?.ffp ?? "standard"}
                  onChange={(e) => patch({ financialRules: { ...draft.financialRules, ffp: e.target.value as "strict" | "standard" | "off" } })}
                >
                  <option value="strict">Ketat</option>
                  <option value="standard">Standar</option>
                  <option value="off">Mati</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="budget-mode">Mode anggaran transfer</label>
                <select
                  id="budget-mode"
                  className="cl-input w-full"
                  value={draft.financialRules?.transferBudgetMode ?? "realistic"}
                  onChange={(e) => patch({ financialRules: { ...draft.financialRules, transferBudgetMode: e.target.value as "realistic" | "generous" | "tight" } })}
                >
                  <option value="realistic">Realistis</option>
                  <option value="generous">Longgar</option>
                  <option value="tight">Ketat</option>
                </select>
              </div>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cl-line)] px-3 py-2.5 text-sm">
                <span>Batas gaji (wage cap)</span>
                <input
                  type="checkbox"
                  checked={draft.financialRules?.wageCap ?? false}
                  onChange={(e) => patch({ financialRules: { ...draft.financialRules, wageCap: e.target.checked } })}
                />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cl-line)] px-3 py-2.5 text-sm">
                <span>Izinkan klub berutang</span>
                <input
                  type="checkbox"
                  checked={draft.financialRules?.allowDebt ?? false}
                  onChange={(e) => patch({ financialRules: { ...draft.financialRules, allowDebt: e.target.checked } })}
                />
              </label>
            </div>
          )}

          {/* 11 — Opsi Lain */}
          {step === 10 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["injuries", "Cedera aktif"],
                ["firstWindowOpen", "Bursa transfer pertama dibuka"],
                ["workPermits", "Izin kerja pemain asing"],
                ["disableSacking", "Nonaktifkan pemecatan (mode santai)"],
                ["youthIntake", "Pemain muda akademi tiap musim"],
                ["pressConferences", "Konferensi pers interaktif"],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cl-line)] px-3 py-2.5 text-sm">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={draft.options?.[key] ?? true}
                    onChange={(e) => patch({ options: { ...draft.options, [key]: e.target.checked } })}
                    data-testid={`option-${key}`}
                  />
                </label>
              ))}
            </div>
          )}

          {/* 12 — Ringkasan */}
          {step === 11 && (
            <div>
              <dl className="grid gap-2 sm:grid-cols-2">
                {[
                  ["Tipe karier", CAREER_TYPE_META.find((m) => m.id === draft.careerType)?.label ?? "—"],
                  ["Tim", draft.teamType === "mens" ? "Tim Pria" : "Tim Wanita"],
                  ["Negara", (draft.nations ?? []).join(", ") || "—"],
                  ["Liga", filteredLeagues.filter((l) => draft.leagueIds?.includes(l.id)).map((l) => l.name).join(", ") || "—"],
                  ["Klub", draft.clubName ?? (draft.careerType === "unemployed" ? "Tanpa klub (tawaran via inbox)" : "—")],
                  ["Manajer", `${draft.manager?.name ?? "—"} · ${draft.manager?.age ?? "—"} th · ${draft.manager?.nationality ?? "—"}`],
                  ["Lisensi / Pengalaman", `${draft.manager?.license ?? "—"} · ${draft.manager?.experience ?? "—"}`],
                  ["Gaya", `${draft.coachingStyle?.leadership ?? "—"} · ${draft.coachingStyle?.philosophy ?? "—"}`],
                  ["Kesulitan", DIFFICULTY_META[draft.difficulty ?? "normal"].label],
                  ["Keuangan", `FFP ${draft.financialRules?.ffp ?? "standard"} · anggaran ${draft.financialRules?.transferBudgetMode ?? "realistic"}`],
                  ["Dunia game", `Pemain asli: ${draft.worldConfig?.useRealPlayers ? "ya" : "tidak"} · tanggal DB ${draft.worldConfig?.databaseDate ?? "—"}`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">{k}</dt>
                    <dd className="text-sm font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              {errors.length > 0 && (
                <div className="cl-career-notice mt-4">
                  Masih ada yang belum lengkap: {errors.map((e) => e.message).join(" ")}
                </div>
              )}
            </div>
          )}

          {/* 13 — Mulai Karier */}
          {step === 12 && (
            <div>
              <p className="text-sm text-[var(--cl-text-2)]">
                Pilih slot penyimpanan (5 slot, seperti Phase 1). Karier
                tersimpan di perangkat ini dengan key baru{" "}
                <code>coachline:game:career:*</code> — karier lama tidak terganggu.
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Slot penyimpanan">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="cl-career-opt"
                    style={{ width: "auto", padding: "12px 20px" }}
                    data-selected={slot === n}
                    aria-pressed={slot === n}
                    data-testid={`slot-${n}`}
                    onClick={() => setSlot(n)}
                  >
                    Slot {n}
                    {occupiedSlots.includes(n) ? " (terisi — akan ditimpa)" : " (kosong)"}
                  </button>
                ))}
              </div>
              {startError && (
                <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
                  {startError}
                </p>
              )}
              <button
                type="button"
                className="cl-btn-primary mt-5 w-full justify-center"
                onClick={startCareer}
                disabled={starting || errors.length > 0}
                data-testid="start-career"
              >
                {starting ? "Memulai karier…" : "Mulai Karier"}
              </button>
              {errors.length > 0 && (
                <p className="mt-2 text-sm text-red-300">
                  Perbaiki dulu: {errors.map((e) => e.message).join(" ")}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Navigasi wizard */}
        <div className="cl-career-nav">
          <button
            type="button"
            onClick={() => goTo(step - 1)}
            disabled={step === 0}
            className="cl-btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="wizard-back"
          >
            ← Kembali
          </button>
          {step < WIZARD_STEPS.length - 1 && (
            <button
              type="button"
              onClick={() => goTo(step + 1)}
              disabled={!canNext}
              className="cl-btn-primary disabled:cursor-not-allowed disabled:opacity-40"
              data-testid="wizard-next"
            >
              Lanjut →
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
