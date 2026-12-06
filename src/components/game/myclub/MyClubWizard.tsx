// COACHLINE Phase 3 — My Club wizard (10 langkah, game-first).
// Urutan: 1 Nama → 2 Logo → 3 Kit → 4 Stadion → 5 Keuangan →
// 6 Liga → 7 Skuad → 8 Pelatih → 9 Kesulitan → 10 Ringkasan & Mulai.
// (Liga diletakkan sebelum Skuad supaya skuad bisa diimpor dari klub
// nyata di liga yang dipilih.)
// Logo 100% original dari editor (bentuk/pola/warna/inisial) — bukan
// tiruan crest klub nyata. Pemain "generated" selalu berlabel GENERATED.
"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  getClubs,
  getLeagues,
  getPlayersByClub,
  searchPlayers,
} from "@/lib/data/loader";
import type { Club, League, PlayerSummary } from "@/lib/data/types";
import {
  CLUB_COLORS,
  CREST_PATTERNS,
  CREST_SHAPES,
  DIFFICULTY_META,
  MAX_SQUAD_SIZE,
  MIN_SQUAD_SIZE,
  annualWages,
  canProceed,
  createMyClub,
  defaultCrest,
  defaultDraft,
  defaultKit,
  formatEur,
  generateSquad,
  initialsFromName,
  listMyClubSlots,
  saveMyClub,
  squadPlayerFromReal,
  validateDraft,
  type DifficultyId,
  type MyClubDraft,
  type MyClubSquadPlayer,
} from "@/lib/game/myclub-store";
import { GameSelect, GameStepper } from "@/components/game/ui-kit";
import { ClubCrestSvg, KitPreview } from "./ClubCrest";
import "./myclub.css";

export const MYCLUB_STEPS = [
  "Nama Klub",
  "Logo",
  "Kit",
  "Stadion",
  "Keuangan",
  "Liga",
  "Skuad",
  "Pelatih",
  "Kesulitan",
  "Ringkasan",
] as const;

const COUNTRIES = [
  "Indonesia", "Inggris", "Spanyol", "Jerman", "Italia", "Prancis",
  "Belanda", "Portugal", "Brasil", "Argentina", "Jepang",
  "Korea Selatan", "Arab Saudi", "Amerika Serikat", "Turki", "Kroasia",
];

const LICENSES = [
  "Tanpa Lisensi", "Lisensi C", "Lisensi B", "Lisensi A", "Lisensi Pro",
] as const;

const BALANCE_PRESETS = [5_000_000, 10_000_000, 20_000_000, 40_000_000];

/** M2: nama warna dari palet CLUB_COLORS (hex mentah → label, mis. "#b91c1c" → "Merah"). */
function kitColorName(hex?: string): string {
  if (!hex) return "—";
  return (
    CLUB_COLORS.find((c) => c.value.toLowerCase() === hex.toLowerCase())
      ?.label ?? hex
  );
}

/** M2: ringkasan kit sebagai swatch warna + nama warna (bukan string hex mentah). */
function kitSummary(primary?: string, secondary?: string): ReactNode {
  const swatch = (hex?: string) =>
    hex ? (
      <span
        aria-hidden="true"
        className="inline-block h-4 w-4 shrink-0 rounded-full border border-[var(--cl-line)] align-middle"
        style={{ backgroundColor: hex }}
      />
    ) : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {swatch(primary)}
      <span>{kitColorName(primary)}</span>
      <span aria-hidden="true">/</span>
      {swatch(secondary)}
      <span>{kitColorName(secondary)}</span>
    </span>
  );
}

export default function MyClubWizard() {
  const router = useRouter();
  const [draft, setDraft] = useState<MyClubDraft>(() => defaultDraft());
  const [step, setStep] = useState(0);
  const [visited, setVisited] = useState<number[]>([0]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [slot, setSlot] = useState(1);
  const [occupiedSlots, setOccupiedSlots] = useState<number[]>([]);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // Skuad step
  const [sourceClubId, setSourceClubId] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const [squadError, setSquadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlayerSummary[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setOccupiedSlots(listMyClubSlots().map((s) => s.slot));
    const taken = listMyClubSlots().map((s) => s.slot);
    setSlot([1, 2, 3, 4, 5].find((n) => !taken.includes(n)) ?? 1);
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
  const fullCrest = { ...defaultCrest(), ...(draft.crest ?? {}) };
  const fullKit = { ...defaultKit(), ...(draft.kit ?? {}) };

  const leagueClubs = useMemo(
    () =>
      draft.leagueId
        ? clubs.filter((c) => c.leagueId === draft.leagueId)
        : clubs,
    [clubs, draft.leagueId],
  );
  const sourceClub = useMemo(
    () => clubs.find((c) => c.id === sourceClubId) ?? null,
    [clubs, sourceClubId],
  );
  const squad = draft.squad ?? [];
  const squadByPos = useMemo(() => {
    const counts = { GK: 0, DF: 0, MF: 0, FW: 0 };
    squad.forEach((p) => {
      counts[p.position] += 1;
    });
    return counts;
  }, [squad]);
  const squadAvgOvr = useMemo(
    () =>
      squad.length
        ? Math.round((squad.reduce((s, p) => s + p.overall, 0) / squad.length) * 10) / 10
        : 0,
    [squad],
  );

  function patch(p: Partial<MyClubDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }
  function patchCrest(p: Partial<NonNullable<MyClubDraft["crest"]>>) {
    setDraft((d) => ({ ...d, crest: { ...d.crest, ...p } }));
  }
  function patchKit(p: Partial<NonNullable<MyClubDraft["kit"]>>) {
    setDraft((d) => ({ ...d, kit: { ...d.kit, ...p } }));
  }
  function patchManager(p: Partial<NonNullable<MyClubDraft["manager"]>>) {
    setDraft((d) => ({ ...d, manager: { ...d.manager, ...p } }));
  }
  function setSquad(next: MyClubSquadPlayer[]) {
    patch({ squad: next });
  }

  function goTo(s: number) {
    if (s < 0 || s >= MYCLUB_STEPS.length) return;
    if (s > step && !canProceed(draft, step)) return;
    setStep(s);
    setVisited((v) => (v.includes(s) ? v : [...v, s]));
  }

  async function importSourceSquad() {
    if (!sourceClubId) return;
    setImporting(true);
    setSquadError(null);
    try {
      const players = await getPlayersByClub(sourceClubId);
      const top = [...players]
        .sort((a, b) => b.overall - a.overall)
        .slice(0, MAX_SQUAD_SIZE)
        .map(squadPlayerFromReal);
      setSquad(top);
    } catch (err) {
      setSquadError(err instanceof Error ? err.message : "Gagal mengimpor skuad.");
    } finally {
      setImporting(false);
    }
  }

  function fillWithGenerated() {
    const youthLevel = draft.facilities?.youth ?? 1;
    const base = draft.name?.trim() || "myclub";
    const needed = MAX_SQUAD_SIZE - squad.length;
    if (needed <= 0) return;
    const gkCount = squad.filter((p) => p.position === "GK").length;
    const generated = generateSquad(`${base}|fill|${Date.now() % 100000}`, needed, youthLevel);
    // Pastikan minimal 2 GK bila skuad kekurangan kiper.
    if (gkCount < 2) {
      const missing = 2 - gkCount;
      for (let i = 0; i < Math.min(missing, generated.length); i++) {
        generated[i] = {
          ...generated[i],
          position: "GK",
          detail: "GK",
          id: `${generated[i].id}-gk${i}`,
        };
      }
    }
    setSquad([...squad, ...generated]);
  }

  function makeFullGeneratedSquad() {
    const youthLevel = draft.facilities?.youth ?? 1;
    const base = draft.name?.trim() || "myclub";
    setSquad(generateSquad(`${base}|full|${Date.now() % 100000}`, 22, youthLevel));
  }

  async function runSearch() {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const results = await searchPlayers(q, { leagueId: draft.leagueId });
      setSearchResults(results.slice(0, 8));
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  function addRealPlayer(p: PlayerSummary) {
    if (squad.length >= MAX_SQUAD_SIZE) return;
    if (squad.some((s) => s.realPlayerId === p.id)) return;
    setSquad([...squad, squadPlayerFromReal(p)]);
  }

  async function startClub() {
    setStartError(null);
    setStarting(true);
    try {
      const club = createMyClub(draft, { slot });
      saveMyClub(club);
      router.push("/game/myclub/hub");
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "Gagal memulai klub.");
    } finally {
      setStarting(false);
    }
  }

  const labelCls =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--cl-text-2)]";

  return (
    <main className="cl-myclub cl-anim-enter">
      <div className="cl-myclub-shell">
        <p className="cl-eyebrow">My Club · Musim 2026/27</p>
        <h1 className="cl-display mt-2 text-4xl">Buat Klubmu Sendiri</h1>
        <p className="mt-1 text-sm text-[var(--cl-text-2)]">
          Langkah {step + 1} dari {MYCLUB_STEPS.length}: {MYCLUB_STEPS[step]}
        </p>

        <div className="mt-5">
          <GameStepper
            steps={MYCLUB_STEPS}
            current={step}
            visited={visited}
            onJump={goTo}
            testId="myclub-stepper"
          />
        </div>

        {loadError && (
          <div className="cl-myclub-notice mt-4" role="alert">
            Data liga gagal dimuat: {loadError} Coba muat ulang halaman.
          </div>
        )}
        {stepError && (
          <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            {stepError}
          </p>
        )}

        <section className="cl-myclub-panel cl-glass mt-4" aria-label={`Langkah ${step + 1}: ${MYCLUB_STEPS[step]}`}>
          {/* 1 — Nama Klub */}
          {step === 0 && (
            <div className="grid gap-4">
              <div>
                <label className={labelCls} htmlFor="myclub-name">Nama klub *</label>
                <input
                  id="myclub-name"
                  className="cl-input w-full"
                  value={draft.name ?? ""}
                  onChange={(e) => patch({ name: e.target.value })}
                  placeholder="cth. FC Nusantara United"
                  data-testid="myclub-name"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="myclub-shortname">Nama singkat (2–4 huruf) *</label>
                <input
                  id="myclub-shortname"
                  className="cl-input w-full"
                  maxLength={4}
                  value={draft.shortName ?? ""}
                  onChange={(e) => patch({ shortName: e.target.value.toUpperCase() })}
                  placeholder="cth. NSU"
                  data-testid="myclub-shortname"
                />
              </div>
              <p className="text-sm text-[var(--cl-text-2)]">
                Klub barumu akan bermain di salah satu dari 13 liga database
                2026/27. Nama dan identitas klub sepenuhnya milikmu — logo
                dibuat sendiri di langkah berikutnya, bukan meniru crest klub
                nyata mana pun.
              </p>
            </div>
          )}

          {/* 2 — Logo */}
          {step === 1 && (
            <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
              <div className="flex flex-col items-center gap-2">
                <ClubCrestSvg crest={fullCrest} size={180} testId="myclub-crest-preview" />
                <p className="text-center text-xs text-[var(--cl-text-2)]">
                  Logo original — dibuat dari editor, bukan tiruan crest klub nyata.
                </p>
              </div>
              <div className="grid gap-5">
                <div>
                  <span className={labelCls}>Bentuk dasar</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {CREST_SHAPES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="cl-myclub-opt"
                        style={{ width: "auto", padding: "10px 16px" }}
                        data-selected={draft.crest?.shape === s.id}
                        aria-pressed={draft.crest?.shape === s.id}
                        data-testid={`crest-shape-${s.id}`}
                        onClick={() => patchCrest({ shape: s.id })}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Pola</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {CREST_PATTERNS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="cl-myclub-opt"
                        style={{ width: "auto", padding: "10px 16px" }}
                        data-selected={draft.crest?.pattern === s.id}
                        aria-pressed={draft.crest?.pattern === s.id}
                        data-testid={`crest-pattern-${s.id}`}
                        onClick={() => patchCrest({ pattern: s.id })}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                {(
                  [
                    ["primary", "Warna utama"],
                    ["secondary", "Warna sekunder"],
                    ["accent", "Warna aksen / garis"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <span className={labelCls}>{label}</span>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {CLUB_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => patchCrest({ [key]: c.value } as Partial<NonNullable<MyClubDraft["crest"]>>)}
                          aria-pressed={draft.crest?.[key] === c.value}
                          aria-label={`${label}: ${c.label}`}
                          title={c.label}
                          className="h-9 w-9 rounded-full border-2"
                          style={{
                            backgroundColor: c.value,
                            borderColor:
                              draft.crest?.[key] === c.value
                                ? "var(--cl-pitch-bright)"
                                : "var(--cl-line)",
                          }}
                          data-testid={`crest-${key}-${c.value.replace("#", "")}`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                <div>
                  <label className={labelCls} htmlFor="crest-initials">Inisial di logo (1–3 huruf) *</label>
                  <div className="flex gap-2">
                    <input
                      id="crest-initials"
                      className="cl-input w-32"
                      maxLength={3}
                      value={draft.crest?.initials ?? ""}
                      onChange={(e) => patchCrest({ initials: e.target.value.toUpperCase() })}
                      data-testid="crest-initials"
                    />
                    <button
                      type="button"
                      className="cl-btn-ghost"
                      onClick={() => patchCrest({ initials: initialsFromName(draft.name ?? "FC") })}
                    >
                      Isi dari nama klub
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3 — Kit */}
          {step === 2 && (
            <div className="grid gap-6 sm:grid-cols-2">
              {(
                [
                  ["home", "Kit Kandang (Home)"],
                  ["away", "Kit Tandang (Away)"],
                ] as const
              ).map(([which, title]) => (
                <div key={which} className="rounded-xl border border-[var(--cl-line)] p-4">
                  <p className="mb-3 font-bold">{title}</p>
                  <div className="flex justify-center">
                    <KitPreview
                      kit={fullKit}
                      which={which}
                      testId={`kit-preview-${which}`}
                    />
                  </div>
                  {(
                    [
                      [which === "home" ? "homePrimary" : "awayPrimary", "Warna utama"],
                      [which === "home" ? "homeSecondary" : "awaySecondary", "Warna sekunder"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="mt-3">
                      <span className={labelCls}>{label}</span>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {CLUB_COLORS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => patchKit({ [key]: c.value } as Partial<NonNullable<MyClubDraft["kit"]>>)}
                            aria-pressed={draft.kit?.[key] === c.value}
                            aria-label={`${title} ${label}: ${c.label}`}
                            title={c.label}
                            className="h-8 w-8 rounded-full border-2"
                            style={{
                              backgroundColor: c.value,
                              borderColor:
                                draft.kit?.[key] === c.value
                                  ? "var(--cl-pitch-bright)"
                                  : "var(--cl-line)",
                            }}
                            data-testid={`kit-${key}-${c.value.replace("#", "")}`}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* 4 — Stadion */}
          {step === 3 && (
            <div className="grid gap-4">
              <div>
                <label className={labelCls} htmlFor="stadium-name">Nama stadion *</label>
                <input
                  id="stadium-name"
                  className="cl-input w-full"
                  value={draft.stadiumName ?? ""}
                  onChange={(e) => patch({ stadiumName: e.target.value })}
                  placeholder="cth. Stadion Nusantara"
                  data-testid="stadium-name"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="stadium-capacity">
                  Kapasitas: {(draft.capacity ?? 20000).toLocaleString("id-ID")} kursi
                </label>
                <input
                  id="stadium-capacity"
                  type="range"
                  min={5000}
                  max={80000}
                  step={1000}
                  className="w-full"
                  value={draft.capacity ?? 20000}
                  onChange={(e) => patch({ capacity: Number(e.target.value) })}
                  data-testid="stadium-capacity"
                />
                <p className="text-xs text-[var(--cl-text-2)]">
                  Kapasitas memengaruhi pendapatan tiket tiap laga kandang
                  (harga tiket €22, estimasi game). Kapasitas bisa ditambah
                  lewat upgrade fasilitas Stadion di Club Hub.
                </p>
              </div>
              <div className="cl-myclub-notice">
                Fasilitas awal semuanya level 1: Lapangan Latihan, Akademi
                Muda, Pusat Medis, Jaringan Scouting, dan Stadion. Tingkatkan
                di Club Hub — biayanya nyata dan mengurangi kas klub.
              </div>
            </div>
          )}

          {/* 5 — Keuangan */}
          {step === 4 && (
            <div className="grid gap-4">
              <p className="text-sm text-[var(--cl-text-2)]">
                Kas awal klub (EUR, estimasi game). Bila tidak memilih, kas
                awal mengikuti tingkat kesulitan yang kamu pilih di langkah 9
                (Mudah €40 jt · Normal €20 jt · Sulit €10 jt · Legendaris €5 jt).
                Setengah kas awal dialokasikan sebagai anggaran transfer.
              </p>
              <div className="flex flex-wrap gap-2">
                {BALANCE_PRESETS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    className="cl-myclub-opt"
                    style={{ width: "auto", padding: "12px 18px" }}
                    data-selected={draft.startingBalance === amount}
                    aria-pressed={draft.startingBalance === amount}
                    data-testid={`balance-${amount}`}
                    onClick={() => patch({ startingBalance: amount })}
                  >
                    {formatEur(amount)}
                  </button>
                ))}
                <button
                  type="button"
                  className="cl-myclub-opt"
                  style={{ width: "auto", padding: "12px 18px" }}
                  data-selected={draft.startingBalance === undefined}
                  aria-pressed={draft.startingBalance === undefined}
                  data-testid="balance-auto"
                  onClick={() => patch({ startingBalance: undefined })}
                >
                  Ikuti kesulitan
                </button>
              </div>
              <div>
                <label className={labelCls} htmlFor="balance-custom">Atau kas awal custom (EUR)</label>
                <input
                  id="balance-custom"
                  type="number"
                  min={0}
                  step={500000}
                  className="cl-input w-full"
                  value={draft.startingBalance ?? ""}
                  onChange={(e) =>
                    patch({
                      startingBalance: e.target.value === "" ? undefined : Number(e.target.value),
                    })
                  }
                  placeholder="cth. 25000000"
                  data-testid="balance-custom"
                />
              </div>
            </div>
          )}

          {/* 6 — Liga */}
          {step === 5 && (
            <div>
              <p className="text-sm text-[var(--cl-text-2)]">
                Pilih liga tempat klubmu bermain musim 2026/27 (13 liga di database).
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {leagues.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="cl-myclub-opt"
                    data-selected={draft.leagueId === l.id}
                    aria-pressed={draft.leagueId === l.id}
                    data-testid={`myclub-league-${l.id}`}
                    onClick={() => {
                      patch({ leagueId: l.id, leagueName: l.name });
                      setSourceClubId("");
                    }}
                  >
                    <span className="block font-bold">{l.name}</span>
                    <span className="opt-desc block">{l.country} · {l.season}</span>
                  </button>
                ))}
              </div>
              {leagues.length === 0 && !loadError && (
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">Memuat database liga…</p>
              )}
            </div>
          )}

          {/* 7 — Skuad */}
          {step === 6 && (
            <div className="grid gap-4">
              <div className="cl-myclub-panel cl-glass">
                <p className="font-bold">
                  Skuad: {squad.length} / {MAX_SQUAD_SIZE} pemain
                  {squad.length > 0 && (
                    <> · GK {squadByPos.GK} · DF {squadByPos.DF} · MF {squadByPos.MF} · FW {squadByPos.FW} · OVR rata-rata {squadAvgOvr} · gaji/tahun {formatEur(annualWages(squad))}</>
                  )}
                </p>
                <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                  Minimal {MIN_SQUAD_SIZE} pemain dengan minimal 2 kiper. Pemain
                  dari database nyata berlabel DATA NYATA; pemain generated
                  berlabel GENERATED.
                </p>
              </div>

              <div>
                <span className={labelCls}>Impor skuad klub nyata dari {draft.leagueName ?? "liga terpilih"}</span>
                <div className="mt-2 grid max-h-[220px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {leagueClubs.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="cl-myclub-opt"
                      data-selected={sourceClubId === c.id}
                      aria-pressed={sourceClubId === c.id}
                      data-testid={`squad-source-${c.id}`}
                      onClick={() => setSourceClubId(c.id)}
                    >
                      <span className="block font-bold">{c.name}</span>
                      <span className="opt-desc block">{c.stadium} · Rep. {c.reputation}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="cl-btn-primary"
                    disabled={!sourceClubId || importing}
                    title={!sourceClubId ? "Pilih klub sumber dulu untuk mengimpor skuadnya." : undefined}
                    onClick={importSourceSquad}
                    data-testid="squad-import"
                  >
                    {importing ? "Mengimpor…" : `Impor skuad ${sourceClub ? sourceClub.name : ""} (${MAX_SQUAD_SIZE} pemain terbaik)`}
                  </button>
                  <button
                    type="button"
                    className="cl-btn-ghost"
                    onClick={makeFullGeneratedSquad}
                    data-testid="squad-generated-full"
                  >
                    Buat skuad generated penuh (22)
                  </button>
                  <button
                    type="button"
                    className="cl-btn-ghost"
                    disabled={squad.length >= MAX_SQUAD_SIZE}
                    title={squad.length >= MAX_SQUAD_SIZE ? "Skuad sudah penuh." : undefined}
                    onClick={fillWithGenerated}
                    data-testid="squad-fill-generated"
                  >
                    Isi kekurangan dengan pemain generated
                  </button>
                </div>
                {!sourceClubId && (
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                    Pilih klub sumber dulu untuk mengimpor skuadnya.
                  </p>
                )}
                {squad.length >= MAX_SQUAD_SIZE && (
                  <p className="mt-2 text-sm font-semibold text-amber-300">
                    Skuad sudah penuh ({squad.length}/{MAX_SQUAD_SIZE}) — hapus
                    pemain dulu untuk menambah pemain baru.
                  </p>
                )}
                {squadError && (
                  <p role="alert" className="mt-2 text-sm text-red-300">{squadError}</p>
                )}
              </div>

              <div>
                <span className={labelCls}>Tambah pemain nyata satu per satu (cari di {draft.leagueName ?? "liga"})</span>
                <div className="mt-2 flex gap-2">
                  <input
                    className="cl-input flex-1"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void runSearch();
                    }}
                    placeholder="Ketik nama pemain, min. 2 huruf…"
                    data-testid="squad-search"
                  />
                  <button type="button" className="cl-btn-ghost" onClick={() => void runSearch()} data-testid="squad-search-btn">
                    Cari
                  </button>
                </div>
                {searching && <p className="mt-2 text-sm text-[var(--cl-text-2)]">Mencari…</p>}
                {searchResults.length > 0 && (
                  <ul className="mt-2 grid gap-2">
                    {searchResults.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--cl-line)] px-3 py-2 text-sm">
                        <span>
                          <strong>{p.name}</strong> · {p.detail} · OVR {p.overall} · {p.nationality}
                        </span>
                        <button
                          type="button"
                          className="cl-btn-ghost"
                          disabled={squad.length >= MAX_SQUAD_SIZE || squad.some((s) => s.realPlayerId === p.id)}
                          title={
                            squad.length >= MAX_SQUAD_SIZE
                              ? "Skuad sudah penuh."
                              : squad.some((s) => s.realPlayerId === p.id)
                                ? "Pemain ini sudah ada di skuad."
                                : undefined
                          }
                          onClick={() => addRealPlayer(p)}
                          data-testid={`squad-add-${p.id}`}
                        >
                          Tambah
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {squad.length > 0 && (
                <div>
                  <span className={labelCls}>Daftar skuad</span>
                  <ul className="mt-2 grid max-h-[300px] gap-2 overflow-y-auto pr-1">
                    {squad.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2 text-sm">
                        <span>
                          <strong>{p.number ? `#${p.number} ` : ""}{p.name}</strong> · {p.detail} · OVR {p.overall} · {p.age ? `${p.age} th` : "—"} · {p.nationality}
                          {" "}
                          <span className={`cl-myclub-tag ${p.source === "real" ? "real" : "sim"}`}>
                            {p.source === "real" ? "DATA NYATA" : "GENERATED"}
                          </span>
                        </span>
                        <button
                          type="button"
                          className="cl-btn-ghost"
                          aria-label={`Hapus ${p.name}`}
                          onClick={() => setSquad(squad.filter((s) => s.id !== p.id))}
                          data-testid={`squad-remove-${p.id}`}
                        >
                          Hapus
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* 8 — Pelatih */}
          {step === 7 && (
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
                <GameSelect
                  label="Kewarganegaraan"
                  value={draft.manager?.nationality ?? "Indonesia"}
                  testId="manager-nation"
                  options={COUNTRIES.map((c) => ({ value: c, label: c }))}
                  onChange={(v) => patchManager({ nationality: v })}
                />
              </div>
              <div>
                <GameSelect
                  label="Lisensi kepelatihan"
                  value={draft.manager?.license ?? "Tanpa Lisensi"}
                  testId="manager-license"
                  options={LICENSES.map((l) => ({ value: l, label: l }))}
                  onChange={(v) =>
                    patchManager({ license: v as NonNullable<MyClubDraft["manager"]>["license"] })
                  }
                />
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
                  className="cl-myclub-opt"
                  data-selected={draft.difficulty === d}
                  aria-pressed={draft.difficulty === d}
                  data-testid={`myclub-difficulty-${d}`}
                  onClick={() => patch({ difficulty: d })}
                >
                  <span className="block font-bold">{DIFFICULTY_META[d].label}</span>
                  <span className="opt-desc block">{DIFFICULTY_META[d].desc}</span>
                  <span className="opt-desc block">
                    Kas awal default {formatEur(DIFFICULTY_META[d].startingBalance)} · kepercayaan dewan awal {DIFFICULTY_META[d].boardStart}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* 10 — Ringkasan */}
          {step === 9 && (
            <div>
              <div className="mb-4 flex items-center gap-4">
                <ClubCrestSvg crest={fullCrest} size={96} testId="myclub-summary-crest" />
                <div>
                  <p className="text-2xl font-black">{draft.name}</p>
                  <p className="text-sm text-[var(--cl-text-2)]">
                    {draft.shortName} · {draft.leagueName} · {draft.stadiumName} ({(draft.capacity ?? 0).toLocaleString("id-ID")} kursi)
                  </p>
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Pelatih: {draft.manager?.name} · Skuad {squad.length} pemain (OVR rata-rata {squadAvgOvr})
                  </p>
                </div>
              </div>
              <dl className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["Kit kandang", kitSummary(draft.kit?.homePrimary, draft.kit?.homeSecondary)],
                    ["Kit tandang", kitSummary(draft.kit?.awayPrimary, draft.kit?.awaySecondary)],
                    ["Kas awal", formatEur(draft.startingBalance ?? DIFFICULTY_META[draft.difficulty ?? "normal"].startingBalance)],
                    ["Anggaran transfer", formatEur(Math.round((draft.startingBalance ?? DIFFICULTY_META[draft.difficulty ?? "normal"].startingBalance) * 0.5))],
                    ["Gaji skuad/tahun", formatEur(annualWages(squad))],
                    ["Kesulitan", DIFFICULTY_META[draft.difficulty ?? "normal"].label],
                    ["Pemain nyata", String(squad.filter((p) => p.source === "real").length)],
                    ["Pemain generated", String(squad.filter((p) => p.source === "generated").length)],
                  ] as [string, ReactNode][]
                ).map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">{k}</dt>
                    <dd className="text-sm font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sm text-[var(--cl-text-2)]">
                Pilih slot penyimpanan (5 slot). Klub tersimpan di perangkat
                ini — save lama tidak terganggu.
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Slot penyimpanan">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="cl-myclub-opt"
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
                onClick={startClub}
                disabled={starting || errors.length > 0}
                data-testid="start-myclub"
              >
                {starting ? "Memulai klub…" : "Mulai Klub"}
              </button>
              {errors.length > 0 && (
                <p className="mt-2 text-sm text-red-300">
                  Perbaiki dulu: {errors.map((e) => e.message).join(" ")}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Navigasi wizard — footer mengalir normal (bukan sticky):
            .cl-myclub-nav di myclub.css memakai position: sticky +
            bottom: 0 dengan margin bawah -96px yang membatalkan
            padding bawah shell, sehingga di viewport pendek (mis. HP
            landscape 390px) footer menumpuk konten panel / pesan
            validasi. Inline style di sini mengesampingkan class
            tersebut (file CSS tidak boleh diubah dari sini). */}
        <div
          className="cl-myclub-nav"
          style={{ position: "static", margin: "24px -16px 0" }}
        >
          <button
            type="button"
            onClick={() => goTo(step - 1)}
            disabled={step === 0}
            className="cl-btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="wizard-back"
          >
            ← Kembali
          </button>
          {step < MYCLUB_STEPS.length - 1 && (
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
