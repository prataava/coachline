// COACHLINE Phase 3 — Manager Career wizard (13 langkah, game-first).
// Wave B2-B (FM VIDEO REBUILD): stepper kit (semua 13 langkah muat dalam
// satu pandang), SEMUA <select>/<input type=checkbox> diganti GameSelect /
// GameToggle / GameCheckbox, langkah kosong (2, 8–11) diisi layout
// dua-kolom landscape (opsi kiri, pratinjau kanan), kartu negara/liga/klub
// memakai FlagChip + ClubCrest original, SATU pemberitahuan jujur untuk
// tipe yang datanya belum ada (bukan peringatan kuning berulang).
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
import { joinWithSpaces } from "@/lib/game/format";
import WizardStepper, { WIZARD_STEPS } from "@/components/game/career/WizardStepper";
import { GameCheckbox, GameGauge, GameSelect, GameToggle } from "@/components/game/ui-kit";
import { ClubCrest, FlagChip, PlayerSilhouette } from "@/components/game/identity";
import { countryCodeFor, crestColorsForClub } from "@/components/game/career/club-visual";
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

const DB_DATE_OPTIONS = [
  { value: "2026-07-01", label: "1 Jul 2026 — awal pramusim" },
  { value: "2026-08-01", label: "1 Agu 2026 — awal musim" },
  { value: "2026-09-01", label: "1 Sep 2026 — bursa ditutup" },
];

/** Panel pratinjau kanan (kolom kedua landscape) — langkah tidak pernah kosong. */
function SidePanel({
  title,
  children,
  art,
}: {
  title: string;
  children: React.ReactNode;
  art?: React.ReactNode;
}) {
  return (
    <aside className="cl-wizard-side" aria-label={title}>
      {art}
      <h3 className="cl-wizard-side-title">{title}</h3>
      <div className="cl-wizard-side-body">{children}</div>
    </aside>
  );
}

function SideRow({ label, value }: { label: string; value: string }) {
  return (
    <p className="cl-wizard-side-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </p>
  );
}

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
  const selectedLeague = useMemo(
    () => leagues.find((l) => l.id === draft.leagueIds?.[0]) ?? null,
    [leagues, draft.leagueIds],
  );
  const difficulty = draft.difficulty ?? "normal";
  const difficultyMeta = DIFFICULTY_META[difficulty as DifficultyId];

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
    const activeCrest = active.clubName
      ? crestColorsForClub(active.clubName)
      : null;
    return (
      <main className="cl-career">
        <div className="cl-career-shell">
          <p className="cl-eyebrow">Manager Career · Game</p>
          <h1 className="cl-display mt-2 text-4xl">Karier Aktif</h1>
          <div className="cl-wizard-step mt-6">
            <div className="cl-career-panel">
              <div className="flex items-center gap-4">
                {activeCrest && (
                  <ClubCrest
                    name={active.clubName ?? "Klub"}
                    primary={activeCrest.primary}
                    secondary={activeCrest.secondary}
                    shape={activeCrest.shape}
                    pattern={activeCrest.pattern}
                    size={72}
                  />
                )}
                <div>
                  <p className="text-xl font-black">{active.manager.name}</p>
                  <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                    {joinWithSpaces(
                      active.clubName ?? "Tanpa Klub",
                      "·",
                      active.leagueName ?? "—",
                      "· Musim",
                      active.season,
                    )}
                  </p>
                </div>
              </div>
              <dl className="mt-5 grid gap-2 sm:grid-cols-2">
                {[
                  ["Tanggal", active.currentDate],
                  ["Laga dimainkan", String(active.matchesPlayed)],
                  ["Moral skuad", `${active.squadMorale}/100`],
                  ["Kepercayaan dewan", `${active.boardConfidence}/100`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">{k}</dt>
                    <dd className="text-sm font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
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
            <SidePanel
              title="Lanjutkan dari Terakhir Main"
              art={
                <PlayerSilhouette
                  name={active.manager.name}
                  position="MGR"
                  primary="#22b45c"
                  secondary="#0b3d24"
                  size={150}
                />
              }
            >
              <SideRow label="Klub" value={active.clubName ?? "Tanpa klub"} />
              <SideRow label="Liga" value={active.leagueName ?? "—"} />
              <SideRow label="Target dewan" value={active.objectives[0]?.text ?? "—"} />
              <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                Kariermu tersimpan di perangkat ini. Lanjutkan tepat dari tanggal
                terakhir kamu bermain — tidak ada progres yang hilang.
              </p>
            </SidePanel>
          </div>
        </div>
      </main>
    );
  }

  const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--cl-text-2)]";
  const world = draft.worldConfig ?? {};

  return (
    <main className="cl-career">
      <div className="cl-career-shell">
        <p className="cl-eyebrow">Manager Career · Musim 2026/27</p>
        <h1 className="cl-display mt-2 text-4xl">Buat Karier Manajer</h1>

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
            <div className="cl-wizard-step">
              <div className="grid gap-3 sm:grid-cols-2">
                {CAREER_TYPE_META.map((t) => (
                  <button
                    key={t.id}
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
                ))}
              </div>
              <SidePanel
                title="Rekomendasi Setup"
                art={
                  <PlayerSilhouette
                    name={draft.manager?.name || "Manajer Baru"}
                    position="MGR"
                    primary="#22b45c"
                    secondary="#0b3d24"
                    size={150}
                  />
                }
              >
                <SideRow label="Tipe dipilih" value={selectedType?.label ?? "—"} />
                <SideRow label="Negara tersedia" value={`${nationsInData.length || 16} negara`} />
                <SideRow label="Liga tersedia" value={`${leagues.length || 13} liga`} />
                <SideRow label="Klub tersedia" value={`${clubs.length || 250} klub`} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Seperti Football Manager, game merekomendasikan setup dari
                  pilihanmu: pilih tipe karier dulu, lalu negara, liga, dan klub
                  akan mengikuti. Data dari riset musim 2026/27.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 2 — Gender / Team Type */}
          {step === 1 && (
            <div className="cl-wizard-step">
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
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                    {draft.managerGender === "Wanita"
                      ? "Kamu akan melatih sebagai manajer wanita — avatar dan sapaan di inbox menyesuaikan."
                      : "Kamu akan melatih sebagai manajer pria — avatar dan sapaan di inbox menyesuaikan."}
                  </p>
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
                      pria). Pilih Tim Pria untuk melanjutkan.
                    </p>
                  )}
                </div>
              </div>
              <SidePanel
                title="Profil Manajermu"
                art={
                  <PlayerSilhouette
                    name={draft.manager?.name || "Manajer Baru"}
                    position={draft.managerGender === "Wanita" ? "MGR-W" : "MGR"}
                    primary="#22b45c"
                    secondary="#0b3d24"
                    size={150}
                  />
                }
              >
                <SideRow label="Jenis kelamin" value={draft.managerGender ?? "—"} />
                <SideRow label="Tipe tim" value={draft.teamType === "mens" ? "Tim Pria" : "Tim Wanita"} />
                <SideRow label="Tipe karier" value={selectedType?.label ?? "—"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Pilihan ini menentukan database yang dipakai kariermu. Tim pria
                  memakai 13 liga dan 250 klub musim 2026/27 yang sudah terverifikasi.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 3 — Negara */}
          {step === 2 && (
            <div className="cl-wizard-step">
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
                      <span className="flex items-center gap-2">
                        <FlagChip code={countryCodeFor(n)} name={n} />
                        {n}
                      </span>
                    </button>
                  ))}
                </div>
                {leagues.length === 0 && !loadError && (
                  <p className="mt-3 text-sm text-[var(--cl-text-2)]">Memuat database liga…</p>
                )}
              </div>
              <SidePanel title="Negara Terpilih">
                {(draft.nations ?? []).length === 0 ? (
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada negara dipilih. Pilih minimal satu untuk membuka
                    daftar liga — makin banyak negara, makin besar database yang
                    dimuat.
                  </p>
                ) : (
                  <>
                    {(draft.nations ?? []).map((n) => (
                      <p key={n} className="cl-wizard-side-row">
                        <span className="flex items-center gap-2">
                          <FlagChip code={countryCodeFor(n)} name={n} />
                          {n}
                        </span>
                        <strong>
                          {leagues.filter((l) => l.country === n).length} liga
                        </strong>
                      </p>
                    ))}
                    <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                      {filteredLeagues.length} liga akan aktif di kariermu.
                    </p>
                  </>
                )}
              </SidePanel>
            </div>
          )}

          {/* 4 — Liga */}
          {step === 3 && (
            <div className="cl-wizard-step">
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
                      <span className="flex items-center gap-2 font-bold">
                        <FlagChip code={countryCodeFor(l.country)} name={l.country} />
                        {l.name}
                      </span>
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
              <SidePanel title="Liga Terpilih">
                {(draft.leagueIds ?? []).length === 0 ? (
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada liga dipilih. Liga menentukan klub yang bisa kamu
                    latih dan jadwal musim kariermu.
                  </p>
                ) : (
                  <>
                    {filteredLeagues
                      .filter((l) => draft.leagueIds?.includes(l.id))
                      .map((l) => (
                        <p key={l.id} className="cl-wizard-side-row">
                          <span className="flex items-center gap-2">
                            <FlagChip code={countryCodeFor(l.country)} name={l.country} />
                            {l.name}
                          </span>
                          <strong>
                            {clubs.filter((c) => c.leagueId === l.id).length} klub
                          </strong>
                        </p>
                      ))}
                    <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                      {filteredClubs.length} klub tersedia untuk dipilih di langkah
                      berikutnya.
                    </p>
                  </>
                )}
              </SidePanel>
            </div>
          )}

          {/* 5 — Klub */}
          {step === 4 && (
            <div className="cl-wizard-step">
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
                      {filteredClubs.map((c) => {
                        const crest = crestColorsForClub(c.name);
                        return (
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
                            <span className="flex items-center gap-3">
                              <ClubCrest
                                name={c.name}
                                primary={crest.primary}
                                secondary={crest.secondary}
                                shape={crest.shape}
                                pattern={crest.pattern}
                                size={40}
                              />
                              <span className="min-w-0">
                                <span className="block truncate font-bold">{c.name}</span>
                                <span className="opt-desc block">
                                  {joinWithSpaces(c.stadium, "·", c.country)}
                                </span>
                              </span>
                              <span className="ml-auto rounded-lg bg-[var(--cl-surface-2)] px-2 py-1 text-xs font-semibold">
                                Rep. {c.reputation}
                              </span>
                            </span>
                            <span className="opt-desc mt-2 block">
                              {joinWithSpaces("Target:", c.boardTarget || "—", "· Rival:", c.rival || "—")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
              <SidePanel title="Klub Pilihanmu">
                {!selectedClub ? (
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada klub dipilih. Klub menentukan skuad, stadion,
                    anggaran, dan target dewan musim ini.
                  </p>
                ) : (
                  <>
                    {(() => {
                      const crest = crestColorsForClub(selectedClub.name);
                      return (
                        <div className="flex items-center gap-3">
                          <ClubCrest
                            name={selectedClub.name}
                            primary={crest.primary}
                            secondary={crest.secondary}
                            shape={crest.shape}
                            pattern={crest.pattern}
                            size={64}
                          />
                          <div>
                            <p className="font-black">{selectedClub.name}</p>
                            <p className="text-sm text-[var(--cl-text-2)]">
                              {joinWithSpaces(selectedLeague?.name ?? "", "·", selectedClub.country)}
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                    <div className="mt-3">
                      <SideRow label="Stadion" value={selectedClub.stadium} />
                      <SideRow label="Reputasi" value={`${selectedClub.reputation}/100`} />
                      <SideRow label="Target dewan" value={selectedClub.boardTarget || "—"} />
                      <SideRow label="Rival" value={selectedClub.rival || "—"} />
                    </div>
                  </>
                )}
              </SidePanel>
            </div>
          )}

          {/* 6 — Dunia Game */}
          {step === 5 && (
            <div className="cl-wizard-step">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Gunakan pemain asli (database 2026/27)"
                    checked={world.useRealPlayers ?? true}
                    onChange={(v) => patch({ worldConfig: { ...world, useRealPlayers: v } })}
                  />
                </div>
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Gunakan pemain generated (SIMULASI)"
                    checked={world.useGeneratedPlayers ?? false}
                    onChange={(v) => patch({ worldConfig: { ...world, useGeneratedPlayers: v } })}
                  />
                </div>
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Attribute masking (atribut tersembunyi)"
                    checked={world.attributeMasking ?? true}
                    onChange={(v) => patch({ worldConfig: { ...world, attributeMasking: v } })}
                  />
                </div>
                <GameSelect
                  label="Tanggal database"
                  options={DB_DATE_OPTIONS}
                  value={world.databaseDate ?? "2026-07-01"}
                  onChange={(v) => patch({ worldConfig: { ...world, databaseDate: v } })}
                />
                <GameSelect
                  label="Pengaturan transfer"
                  options={[
                    { value: "realistic", label: "Realistis" },
                    { value: "relaxed", label: "Longgar" },
                    { value: "strict", label: "Ketat" },
                  ]}
                  value={world.transferSettings ?? "realistic"}
                  onChange={(v) => patch({ worldConfig: { ...world, transferSettings: v as "realistic" | "relaxed" | "strict" } })}
                />
                <GameSelect
                  label="Regulasi finansial"
                  options={[
                    { value: "strict", label: "Ketat (FFP)" },
                    { value: "standard", label: "Standar" },
                    { value: "off", label: "Mati" },
                  ]}
                  value={world.financialRegulation ?? "standard"}
                  onChange={(v) => patch({ worldConfig: { ...world, financialRegulation: v as "strict" | "standard" | "off" } })}
                />
                <GameSelect
                  label="Aktivitas liga"
                  options={[
                    { value: "selected", label: "Liga terpilih saja" },
                    { value: "all", label: "Semua liga aktif" },
                    { value: "minimal", label: "Minimal" },
                  ]}
                  value={world.leagueActivity ?? "selected"}
                  onChange={(v) => patch({ worldConfig: { ...world, leagueActivity: v as "all" | "selected" | "minimal" } })}
                />
                <GameSelect
                  label="Detail simulasi"
                  options={[
                    { value: "key", label: "Laga kunci saja" },
                    { value: "full", label: "Penuh" },
                    { value: "minimal", label: "Minimal" },
                  ]}
                  value={world.simulationDetail ?? "key"}
                  onChange={(v) => patch({ worldConfig: { ...world, simulationDetail: v as "full" | "key" | "minimal" } })}
                />
                <GameSelect
                  label="Kecepatan game"
                  options={[
                    { value: "slow", label: "Lambat" },
                    { value: "normal", label: "Normal" },
                    { value: "fast", label: "Cepat" },
                  ]}
                  value={world.gameSpeed ?? "normal"}
                  onChange={(v) => patch({ worldConfig: { ...world, gameSpeed: v as "slow" | "normal" | "fast" } })}
                />
                <GameSelect
                  label="Panjang musim"
                  options={[
                    { value: "full", label: "Penuh" },
                    { value: "short", label: "Pendek" },
                  ]}
                  value={world.seasonLength ?? "full"}
                  onChange={(v) => patch({ worldConfig: { ...world, seasonLength: v as "full" | "short" } })}
                />
              </div>
              <SidePanel title="Dunia Gamemu">
                <SideRow label="Pemain asli" value={world.useRealPlayers ?? true ? "Ya" : "Tidak"} />
                <SideRow label="Pemain generated" value={world.useGeneratedPlayers ? "Ya (SIMULASI)" : "Tidak"} />
                <SideRow label="Attribute masking" value={world.attributeMasking ?? true ? "Aktif" : "Mati"} />
                <SideRow label="Tanggal database" value={world.databaseDate ?? "2026-07-01"} />
                <SideRow label="Transfer" value={world.transferSettings ?? "realistic"} />
                <SideRow label="Regulasi finansial" value={world.financialRegulation ?? "standard"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Pengaturan ini menentukan seberapa dalam simulasi berjalan.
                  Pemain asli memakai database riset 2026/27; pemain generated
                  ditandai SIMULASI.
                </p>
              </SidePanel>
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
                <GameSelect
                  label="Kewarganegaraan"
                  options={COUNTRIES.map((c) => ({ value: c, label: c }))}
                  value={draft.manager?.nationality ?? "Indonesia"}
                  onChange={(v) => patchManager({ nationality: v })}
                />
                <GameSelect
                  label="Lisensi kepelatihan"
                  options={["Tanpa Lisensi", "Lisensi C", "Lisensi B", "Lisensi A", "Lisensi Pro"].map((l) => ({ value: l, label: l }))}
                  value={draft.manager?.license ?? "Tanpa Lisensi"}
                  onChange={(v) => patchManager({ license: v as NonNullable<CareerDraft["manager"]>["license"] })}
                />
                <GameSelect
                  label="Pengalaman melatih"
                  options={["Tanpa Pengalaman", "Akademi / Amatir", "Asisten Pelatih Profesional", "Pelatih Divisi Bawah", "Pelatih Liga Utama", "Pelatih Tim Nasional"].map((x) => ({ value: x, label: x }))}
                  value={draft.manager?.experience ?? "Tanpa Pengalaman"}
                  onChange={(v) => patchManager({ experience: v })}
                />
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
                <GameSelect
                  label="Outfit"
                  options={(Object.keys(OUTFIT_META) as (keyof typeof OUTFIT_META)[]).map((o) => ({ value: o, label: OUTFIT_META[o].label }))}
                  value={draft.manager?.outfit ?? "formal"}
                  onChange={(v) => patchManager({ outfit: v as NonNullable<CareerDraft["manager"]>["outfit"] })}
                />
              </div>
              <aside>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                  Avatar 3D pelatih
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
                <p className="mt-1 text-center text-xs text-[var(--cl-text-2)]">
                  {joinWithSpaces(
                    draft.manager?.nationality ?? "Indonesia",
                    "·",
                    draft.manager?.license ?? "Tanpa Lisensi",
                  )}
                </p>
              </aside>
            </div>
          )}

          {/* 8 — Gaya Melatih */}
          {step === 7 && (
            <div className="cl-wizard-step">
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
                  <GameSelect
                    label="Mentalitas tim"
                    options={[
                      { value: "Bertahan", label: "Bertahan" },
                      { value: "Seimbang", label: "Seimbang" },
                      { value: "Menyerang", label: "Menyerang" },
                    ]}
                    value={draft.coachingStyle?.mentality ?? "Seimbang"}
                    onChange={(v) => patchStyle({ mentality: v as "Bertahan" | "Seimbang" | "Menyerang" })}
                  />
                  <GameSelect
                    label="Intensitas pressing"
                    options={[
                      { value: "Rendah", label: "Rendah" },
                      { value: "Sedang", label: "Sedang" },
                      { value: "Tinggi", label: "Tinggi" },
                      { value: "Ekstrem", label: "Ekstrem" },
                    ]}
                    value={draft.coachingStyle?.pressing ?? "Sedang"}
                    onChange={(v) => patchStyle({ pressing: v as "Rendah" | "Sedang" | "Tinggi" | "Ekstrem" })}
                  />
                </div>
              </div>
              <SidePanel
                title="Pratinjau Gayamu"
                art={
                  <PlayerSilhouette
                    name={draft.manager?.name || "Manajer Baru"}
                    position="MGR"
                    primary="#22b45c"
                    secondary="#0b3d24"
                    size={150}
                  />
                }
              >
                <SideRow label="Kepemimpinan" value={draft.coachingStyle?.leadership ?? "—"} />
                <SideRow label="Filosofi" value={PHILOSOPHIES.find((p) => p.id === draft.coachingStyle?.philosophy)?.label ?? "—"} />
                <SideRow label="Mentalitas" value={draft.coachingStyle?.mentality ?? "Seimbang"} />
                <SideRow label="Pressing" value={draft.coachingStyle?.pressing ?? "Sedang"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  {joinWithSpaces(
                    "Gaya melatih:",
                    draft.coachingStyle?.leadership ?? "—",
                    "·",
                    PHILOSOPHIES.find((p) => p.id === draft.coachingStyle?.philosophy)?.label ?? "—",
                    "· Mentalitas",
                    (draft.coachingStyle?.mentality ?? "Seimbang").toLowerCase(),
                    "· Pressing",
                    (draft.coachingStyle?.pressing ?? "Sedang").toLowerCase(),
                  )}
                </p>
              </SidePanel>
            </div>
          )}

          {/* 9 — Kesulitan */}
          {step === 8 && (
            <div className="cl-wizard-step">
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
                      {joinWithSpaces(
                        "Kepercayaan dewan awal",
                        DIFFICULTY_META[d].boardStart,
                        "· anggaran ×",
                        DIFFICULTY_META[d].budgetMult,
                      )}
                    </span>
                  </button>
                ))}
              </div>
              <SidePanel title="Dampak Kesulitan">
                <GameGauge
                  label="Kepercayaan dewan awal"
                  value={difficultyMeta.boardStart}
                  showValue
                />
                <div className="mt-4">
                  <SideRow label="Tingkat" value={difficultyMeta.label} />
                  <SideRow label="Pengali anggaran" value={`×${difficultyMeta.budgetMult}`} />
                  <SideRow label="Dewan awal" value={`${difficultyMeta.boardStart}/100`} />
                </div>
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  {difficultyMeta.desc} Makin sulit, makin kecil toleransi dewan
                  terhadap hasil buruk — dan makin ketat anggaran transfermu.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 10 — Keuangan */}
          {step === 9 && (
            <div className="cl-wizard-step">
              <div className="grid gap-4 sm:grid-cols-2">
                <GameSelect
                  label="Aturan Financial Fair Play"
                  options={[
                    { value: "strict", label: "Ketat" },
                    { value: "standard", label: "Standar" },
                    { value: "off", label: "Mati" },
                  ]}
                  value={draft.financialRules?.ffp ?? "standard"}
                  onChange={(v) => patch({ financialRules: { ...draft.financialRules, ffp: v as "strict" | "standard" | "off" } })}
                />
                <GameSelect
                  label="Mode anggaran transfer"
                  options={[
                    { value: "realistic", label: "Realistis" },
                    { value: "generous", label: "Longgar" },
                    { value: "tight", label: "Ketat" },
                  ]}
                  value={draft.financialRules?.transferBudgetMode ?? "realistic"}
                  onChange={(v) => patch({ financialRules: { ...draft.financialRules, transferBudgetMode: v as "realistic" | "generous" | "tight" } })}
                />
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Batas gaji (wage cap)"
                    checked={draft.financialRules?.wageCap ?? false}
                    onChange={(v) => patch({ financialRules: { ...draft.financialRules, wageCap: v } })}
                  />
                </div>
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Izinkan klub berutang"
                    checked={draft.financialRules?.allowDebt ?? false}
                    onChange={(v) => patch({ financialRules: { ...draft.financialRules, allowDebt: v } })}
                  />
                </div>
              </div>
              <SidePanel title="Anggaranmu">
                <SideRow label="FFP" value={draft.financialRules?.ffp ?? "standard"} />
                <SideRow label="Mode anggaran" value={draft.financialRules?.transferBudgetMode ?? "realistic"} />
                <SideRow label="Batas gaji" value={draft.financialRules?.wageCap ? "Aktif" : "Mati"} />
                <SideRow label="Berutang" value={draft.financialRules?.allowDebt ? "Diizinkan" : "Tidak diizinkan"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Anggaran transfer awal dihitung dari reputasi klub dikali
                  pengali kesulitan. FFP ketat membatasi belanja di atas
                  pemasukan klub — angka keuangan adalah estimasi game, bukan
                  data resmi klub.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 11 — Opsi Lain */}
          {step === 10 && (
            <div className="cl-wizard-step">
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["injuries", "Cedera aktif", "Pemain bisa cedera di laga dan latihan."],
                  ["firstWindowOpen", "Bursa transfer pertama dibuka", "Kamu bisa belanja pemain begitu karier dimulai."],
                  ["workPermits", "Izin kerja pemain asing", "Pemain non-Uni Eropa butuh izin kerja sebelum bermain."],
                  ["disableSacking", "Nonaktifkan pemecatan (mode santai)", "Dewan tidak akan memecatmu apa pun hasilnya."],
                  ["youthIntake", "Pemain muda akademi tiap musim", "Akademi menghasilkan pemain muda baru setiap musim."],
                  ["pressConferences", "Konferensi pers interaktif", "Media bertanya sebelum dan sesudah laga."],
                ] as const).map(([key, label, desc]) => (
                  <div key={key} className="cl-toggle-card">
                    <GameCheckbox
                      label={label}
                      checked={draft.options?.[key] ?? true}
                      onChange={(v) => patch({ options: { ...draft.options, [key]: v } })}
                      testId={`option-${key}`}
                    />
                    <p className="mt-1 text-xs text-[var(--cl-text-2)]">{desc}</p>
                  </div>
                ))}
              </div>
              <SidePanel title="Apa Artinya?">
                <p className="text-sm text-[var(--cl-text-2)]">
                  Opsi ini menyalakan atau mematikan sistem di dunia gamemu.
                  Semuanya bisa diubah dari Pengaturan setelah karier dimulai —
                  tidak ada yang permanen di sini.
                </p>
                <div className="mt-3">
                  <SideRow label="Opsi aktif" value={`${Object.values(draft.options ?? {}).filter(Boolean).length} dari 6`} />
                  <SideRow label="Mode santai" value={draft.options?.disableSacking ? "Aktif" : "Mati"} />
                </div>
              </SidePanel>
            </div>
          )}

          {/* 12 — Ringkasan */}
          {step === 11 && (
            <div className="cl-wizard-step">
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
                    ["Gaya", joinWithSpaces(draft.coachingStyle?.leadership ?? "—", "·", draft.coachingStyle?.philosophy ?? "—")],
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
              <SidePanel
                title="Siap Dimulai?"
                art={
                  selectedClub ? (
                    (() => {
                      const crest = crestColorsForClub(selectedClub.name);
                      return (
                        <ClubCrest
                          name={selectedClub.name}
                          primary={crest.primary}
                          secondary={crest.secondary}
                          shape={crest.shape}
                          pattern={crest.pattern}
                          size={96}
                        />
                      );
                    })()
                  ) : (
                    <PlayerSilhouette
                      name={draft.manager?.name || "Manajer Baru"}
                      position="MGR"
                      primary="#22b45c"
                      secondary="#0b3d24"
                      size={150}
                    />
                  )
                }
              >
                <SideRow label="Manajer" value={draft.manager?.name ?? "—"} />
                <SideRow label="Klub" value={draft.clubName ?? "Tanpa klub"} />
                <SideRow label="Liga" value={selectedLeague?.name ?? draft.leagueName ?? "—"} />
                <SideRow label="Musim" value="2026/27" />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Periksa sekali lagi — begitu karier dimulai, dunia game
                  dibuat dari pilihan di atas. Kamu bisa mengubah gaya dan opsi
                  nanti, tapi klub dan liga sudah terkunci.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 13 — Mulai Karier */}
          {step === 12 && (
            <div className="cl-wizard-step">
              <div>
                <p className="text-sm text-[var(--cl-text-2)]">
                  Pilih slot penyimpanan (5 slot, seperti Phase 1). Karier
                  tersimpan di perangkat ini — karier lama tidak terganggu.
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
              <SidePanel title="Yang Terjadi Berikutnya">
                <p className="text-sm text-[var(--cl-text-2)]">
                  Karier dibuat dengan jadwal musim dari klub-klub liga,
                  anggaran dari reputasi klub, dan inbox awal dari dewan dan
                  staf. Laga pertamamu sudah menunggu di Career Hub.
                </p>
                <div className="mt-3">
                  <SideRow label="Slot" value={`Slot ${slot}${occupiedSlots.includes(slot) ? " (timpa)" : " (kosong)"}`} />
                  <SideRow label="Klub" value={draft.clubName ?? "Tanpa klub"} />
                  <SideRow label="Kesulitan" value={difficultyMeta.label} />
                </div>
              </SidePanel>
            </div>
          )}
        </section>

        {/* Navigasi wizard — tombol Kembali internal langkah (dipertahankan). */}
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
              className="cl-btn-primary disabled:cursor-not-allowed"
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
