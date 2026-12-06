// COACHLINE — Quick Match (spec §10): 9 langkah, selesai < 2 menit.
// 1 tim kandang, 2 tim tandang, 3 stadion, 4 cuaca, 5 durasi,
// 6 kesulitan, 7 Coach Mode / Direct Play, 8 line-up, 9 START MATCH.
// Draf setup tersimpan di localStorage agar refresh tidak menghilangkan
// progres. Direct Play TERSEDIA (Gelombang 3): START MATCH dengan mode
// Direct mengarah ke /match/direct/[id]; Coach tetap ke /match/[id].
"use client";

import { useEffect, useMemo, useState } from "react";
import "@/components/coach/legacy-glass.css";
import { useRouter } from "next/navigation";
import { getClubs, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import { FORMATIONS } from "@/lib/engine/tactical-engine";
import { defaultTactics } from "@/lib/engine/live/types";
import { POSITION_LABELS } from "@/lib/data/player-query";
import type { Club, League, Player, PositionCode } from "@/lib/data/types";
import {
  autoPickBench,
  autoPickLineup,
  autoPickLineupForFormations,
  filledSlots,
  isLineupComplete,
} from "@/lib/play/lineup";
import { newMatchId, saveMatchConfig } from "@/lib/play/match-store";
import {
  DIFFICULTIES,
  DURATIONS,
  GENERIC_STADIUMS,
  WEATHERS,
} from "@/app/play/types";
import type {
  Difficulty,
  MatchConfig,
  MatchMode,
  Weather,
} from "@/app/play/types";

const DRAFT_KEY = "coachline:quick-draft";

const STEP_LABELS = [
  "Tim Kandang",
  "Tim Tandang",
  "Stadion",
  "Cuaca",
  "Durasi",
  "Kesulitan",
  "Mode",
  "Line-up",
  "Mulai",
];

interface Draft {
  homeId: string | null;
  awayId: string | null;
  stadium: string;
  weather: Weather;
  durationMinutes: number;
  difficulty: Difficulty;
  mode: MatchMode;
  formationId: string;
}

const DEFAULT_DRAFT: Draft = {
  homeId: null,
  awayId: null,
  stadium: "",
  weather: "clear",
  durationMinutes: 20,
  difficulty: "semipro",
  mode: "coach",
  formationId: "4-4-2",
};

function loadDraft(): Draft {
  if (typeof window === "undefined") return DEFAULT_DRAFT;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return DEFAULT_DRAFT;
    return { ...DEFAULT_DRAFT, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    return DEFAULT_DRAFT;
  }
}

export default function QuickMatchPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(DEFAULT_DRAFT);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [homeSquad, setHomeSquad] = useState<Player[]>([]);
  const [awaySquad, setAwaySquad] = useState<Player[]>([]);
  const [lineup, setLineup] = useState<Record<number, string | null>>({});
  const [bench, setBench] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  // Umpan balik "Isi Otomatis" (lihat QuickPlayScreen): tanpa notice,
  // pengguna tidak tahu apakah tombol bekerja saat XI sudah 11/11.
  const [autoFillNote, setAutoFillNote] = useState<string | null>(null);

  useEffect(() => {
    setDraft(loadDraft());
    Promise.all([getLeagues(), getClubs()])
      .then(([l, c]) => {
        setLeagues(l);
        setClubs(c);
      })
      .catch(() => setLoadError("Gagal memuat database klub. Muat ulang halaman."));
  }, []);

  // Simpan draf setiap kali berubah (refresh tidak menghilangkan setup).
  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // abaikan
    }
  }, [draft]);

  const homeClub = useMemo(
    () => clubs.find((c) => c.id === draft.homeId) ?? null,
    [clubs, draft.homeId],
  );
  const awayClub = useMemo(
    () => clubs.find((c) => c.id === draft.awayId) ?? null,
    [clubs, draft.awayId],
  );

  const formation = useMemo(
    () => FORMATIONS.find((f) => f.id === draft.formationId) ?? FORMATIONS[0],
    [draft.formationId],
  );

  // Muat skuad kandang saat klub dipilih; reset line-up bila klub berubah.
  useEffect(() => {
    if (!draft.homeId) {
      setHomeSquad([]);
      setLineup({});
      setBench([]);
      setAutoFillNote(null);
      return;
    }
    getPlayersByClub(draft.homeId)
      .then((squad) => {
        setHomeSquad(squad);
        const slots = FORMATIONS.find((f) => f.id === draft.formationId)?.slots ?? FORMATIONS[0].slots;
        const auto = autoPickLineup(squad, slots);
        setLineup(auto);
        setBench(autoPickBench(squad, auto));
      })
      .catch(() => setHomeSquad([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.homeId]);

  // Muat skuad tandang (line-up lawan diisi otomatis).
  useEffect(() => {
    if (!draft.awayId) {
      setAwaySquad([]);
      return;
    }
    getPlayersByClub(draft.awayId)
      .then(setAwaySquad)
      .catch(() => setAwaySquad([]));
  }, [draft.awayId]);

  // Bila formasi berubah, susun ulang XI otomatis dari skuad yang sama.
  useEffect(() => {
    if (homeSquad.length === 0) return;
    const auto = autoPickLineup(homeSquad, formation.slots);
    setLineup(auto);
    setBench(autoPickBench(homeSquad, auto));
    setSelectedSlot(null);
    // Formasi berubah → XI disusun ulang otomatis: catatan "XI terisi
    // otomatis — N/11" dari susunan lama sudah basi.
    setAutoFillNote(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.formationId]);

  const stadiumOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    if (homeClub?.stadium) {
      opts.push({ value: homeClub.stadium, label: `${homeClub.stadium} (kandang ${homeClub.name})` });
    }
    if (awayClub?.stadium && awayClub.stadium !== homeClub?.stadium) {
      opts.push({ value: awayClub.stadium, label: `${awayClub.stadium} (kandang ${awayClub.name})` });
    }
    for (const g of GENERIC_STADIUMS) {
      opts.push({ value: g, label: `${g} (netral)` });
    }
    return opts;
  }, [homeClub, awayClub]);

  // Stadion default = stadion kandang begitu tim kandang dipilih.
  useEffect(() => {
    if (homeClub?.stadium && !draft.stadium) {
      setDraft((d) => ({ ...d, stadium: homeClub.stadium }));
    }
  }, [homeClub, draft.stadium]);

  const lineupDone = isLineupComplete(lineup, formation.slots);
  // Line-up lawan diisi otomatis. Lawan tidak bisa memilih formasi
  // manual: bila formasi pilihan tidak bisa lengkap dari skuad lawan
  // (satu lini kehabisan pemain), coba formasi lain — JANGAN isi slot
  // dengan pemain salah posisi atau ID kosong ke engine.
  const awayPick = useMemo(() => {
    if (awaySquad.length === 0) return { formation, lineup: {} };
    const ordered = [
      formation,
      ...FORMATIONS.filter((f) => f.id !== formation.id),
    ];
    const { formationIndex, lineup: picked } = autoPickLineupForFormations(
      awaySquad,
      ordered.map((f) => f.slots),
    );
    return { formation: ordered[formationIndex], lineup: picked };
  }, [awaySquad, formation]);
  const awayLineup = awayPick.lineup;
  const awayFormation = awayPick.formation;

  function canContinue(): boolean {
    switch (step) {
      case 0:
        return homeClub !== null;
      case 1:
        return awayClub !== null && draft.awayId !== draft.homeId;
      case 2:
        return draft.stadium !== "";
      case 3:
      case 4:
      case 5:
      case 6:
        return true;
      case 7:
        return lineupDone;
      default:
        return true;
    }
  }

  // Alasan terlihat bila "Lanjut →" nonaktif (D-M2): bukan hanya title.
  function continueHint(): string | null {
    if (canContinue()) return null;
    switch (step) {
      case 0:
        return "Pilih tim kandang dulu untuk lanjut.";
      case 1:
        return draft.awayId === null
          ? "Pilih tim tandang dulu untuk lanjut."
          : "Tim tandang harus berbeda dari tim kandang.";
      case 2:
        return "Pilih stadion dulu untuk lanjut.";
      case 7:
        return "Lengkapi semua slot line-up dulu untuk lanjut.";
      default:
        return null;
    }
  }

  function startMatch() {
    if (!homeClub || !awayClub || !lineupDone) return;
    setStarting(true);
    const awayBench = autoPickBench(awaySquad, awayLineup);
    const config: MatchConfig = {
      home: {
        clubId: homeClub.id,
        name: homeClub.name,
        lineup: formation.slots.map((_, i) => lineup[i] ?? ""),
        bench,
        formation: formation.id,
      },
      away: {
        clubId: awayClub.id,
        name: awayClub.name,
        lineup: awayFormation.slots.map((_, i) => awayLineup[i] ?? ""),
        bench: awayBench,
        formation: awayFormation.id,
      },
      tactics: defaultTactics(formation.id),
      awayTactics: defaultTactics(awayFormation.id),
      difficulty: draft.difficulty,
      durationMinutes: draft.durationMinutes,
      stadium: draft.stadium,
      weather: draft.weather,
      seed: Math.floor(Math.random() * 1_000_000_000),
      mode: draft.mode,
      source: "quick",
    };
    const matchId = newMatchId();
    saveMatchConfig(matchId, config);
    // Direct Play punya rute sendiri (/match/direct/[id], mode "direct"
    // dipaksa di sana); Coach Mode tetap ke /match/[id].
    router.push(
      draft.mode === "direct" ? `/match/direct/${matchId}` : `/match/${matchId}`,
    );
  }

  const slotPlayer = (i: number): Player | undefined =>
    homeSquad.find((p) => p.id === lineup[i]);

  return (
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-section-label">Play Center / Quick Match</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Quick Match</h1>
          <p className="mt-1 text-sm text-zinc-400">
            9 langkah cepat — pilih tim, atur line-up, dan mulai. Draf tersimpan
            otomatis bila halaman di-refresh.
          </p>
        </div>
      </header>

      {/* Progress */}
      <ol className="mt-6 flex flex-wrap gap-1.5" aria-label="Kemajuan setup">
        {STEP_LABELS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              title={
                i > step
                  ? "Langkah ini terkunci — selesaikan langkah saat ini dulu."
                  : undefined
              }
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                i === step
                  ? "bg-pitch-600 text-white"
                  : i < step
                    ? "bg-night-700 text-pitch-400"
                    : "bg-night-800 text-zinc-500"
              }`}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      {step < STEP_LABELS.length - 1 && (
        <p className="mt-2 text-xs text-zinc-500">
          Langkah ke depan terkunci — selesaikan langkah saat ini dulu untuk
          membukanya.
        </p>
      )}

      {loadError && (
        <p className="mt-4 rounded-lg bg-red-900/40 px-4 py-3 text-sm text-red-200">
          {loadError}
        </p>
      )}

      <section className="mt-6 cl-glass-card">
        {step === 0 && (
          <ClubPicker
            title="Langkah 1 — Pilih tim kandang"
            leagues={leagues}
            clubs={clubs}
            excludeId={null}
            selectedId={draft.homeId}
            onSelect={(id) => setDraft((d) => ({ ...d, homeId: id, stadium: "" }))}
            testId="home"
          />
        )}
        {step === 1 && (
          <ClubPicker
            title="Langkah 2 — Pilih tim tandang"
            leagues={leagues}
            clubs={clubs}
            excludeId={draft.homeId}
            selectedId={draft.awayId}
            onSelect={(id) => setDraft((d) => ({ ...d, awayId: id }))}
            testId="away"
          />
        )}
        {step === 2 && (
          <div>
            <h2 className="text-lg font-bold">Langkah 3 — Pilih stadion</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {stadiumOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, stadium: opt.value }))}
                  className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold ${
                    draft.stadium === opt.value
                      ? "border-pitch-500 bg-pitch-600/20 text-white"
                      : "border-night-600 bg-night-900 text-zinc-300 hover:border-night-500"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {step === 3 && (
          <div>
            <h2 className="text-lg font-bold">Langkah 4 — Pilih cuaca</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {WEATHERS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, weather: w.id }))}
                  className={`rounded-xl border px-4 py-3 text-left ${
                    draft.weather === w.id
                      ? "border-pitch-500 bg-pitch-600/20"
                      : "border-night-600 bg-night-900 hover:border-night-500"
                  }`}
                >
                  <span className="block text-sm font-bold">{w.label}</span>
                  <span className="mt-1 block text-xs text-zinc-400">{w.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {step === 4 && (
          <div>
            <h2 className="text-lg font-bold">Langkah 5 — Atur durasi</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {DURATIONS.map((d) => (
                <button
                  key={d.minutes}
                  type="button"
                  onClick={() => setDraft((x) => ({ ...x, durationMinutes: d.minutes }))}
                  className={`rounded-xl border px-4 py-3 text-left ${
                    draft.durationMinutes === d.minutes
                      ? "border-pitch-500 bg-pitch-600/20"
                      : "border-night-600 bg-night-900 hover:border-night-500"
                  }`}
                >
                  <span className="block text-sm font-bold">{d.label}</span>
                  <span className="mt-1 block text-xs text-zinc-400">{d.note}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {step === 5 && (
          <div>
            <h2 className="text-lg font-bold">Langkah 6 — Tingkat kesulitan</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Kesulitan memengaruhi kemampuan membaca permainan, kecepatan
              reaksi, posisi, dan pengambilan keputusan AI lawan — bukan
              sekadar menaikkan statistik lawan.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDraft((x) => ({ ...x, difficulty: d.id }))}
                  className={`rounded-xl border px-4 py-3 text-left ${
                    draft.difficulty === d.id
                      ? "border-pitch-500 bg-pitch-600/20"
                      : "border-night-600 bg-night-900 hover:border-night-500"
                  }`}
                >
                  <span className="block text-sm font-bold">{d.label}</span>
                  <span className="mt-1 block text-xs text-zinc-400">{d.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {step === 6 && (
          <div>
            <h2 className="text-lg font-bold">Langkah 7 — Pilih mode bermain</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, mode: "coach" }))}
                className={`rounded-xl border p-4 text-left ${
                  draft.mode === "coach"
                    ? "border-pitch-500 bg-pitch-600/20"
                    : "border-night-600 bg-night-900 hover:border-night-500"
                }`}
              >
                <span className="block text-base font-bold">Coach Mode</span>
                <span className="mt-1 block text-sm text-zinc-400">
                  Pimpin dari pinggir lapangan: taktik, instruksi, dan
                  pergantian. Pertandingan berjalan lewat match engine.
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, mode: "direct" }))}
                className={`rounded-xl border p-4 text-left ${
                  draft.mode === "direct"
                    ? "border-pitch-500 bg-pitch-600/20"
                    : "border-night-600 bg-night-900 hover:border-night-500"
                }`}
              >
                <span className="block text-base font-bold">Direct Play</span>
                <span className="mt-1 block text-sm text-zinc-400">
                  Kendalikan langsung pemain yang membawa bola: oper, tembak,
                  dribel, tekel. Keyboard, gamepad, atau joystick virtual.
                </span>
              </button>
            </div>
          </div>
        )}
        {step === 7 && (
          <div>
            <h2 className="text-lg font-bold">Langkah 8 — Atur line-up</h2>
            <p className="mt-1 text-sm text-zinc-400">
              {homeClub ? `${homeClub.name} — ` : ""}klik slot di lapangan
              untuk mengganti pemain, atau pakai Isi Otomatis. Formasi:{" "}
              <select
                value={draft.formationId}
                onChange={(e) => setDraft((d) => ({ ...d, formationId: e.target.value }))}
                className="rounded-lg border border-night-600 bg-night-900 px-2 py-1 text-sm font-semibold text-white"
                aria-label="Formasi"
              >
                {FORMATIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>{" "}
              <button
                type="button"
                onClick={() => {
                  const auto = autoPickLineup(homeSquad, formation.slots);
                  setLineup(auto);
                  setBench(autoPickBench(homeSquad, auto));
                  const filled = filledSlots(auto, formation.slots);
                  setAutoFillNote(
                    `XI terisi otomatis — ${filled}/11 pemain${filled === 11 ? " (lengkap)" : " — masih ada slot kosong, pilih manual"}.`,
                  );
                }}
                className="ml-2 rounded-lg bg-night-700 px-3 py-1 text-sm font-semibold hover:bg-night-600"
              >
                Isi Otomatis
              </button>
            </p>
            {autoFillNote && (
              <p role="status" className="mt-2 rounded-lg border border-pitch-500/50 bg-pitch-600/10 px-3 py-2 text-sm font-semibold text-emerald-200" data-testid="qp-autofill-note">
                {autoFillNote}
              </p>
            )}
            <p className="mt-2 text-sm font-semibold">
              Starting XI: {filledSlots(lineup, formation.slots)}/11
              {lineupDone ? " — lengkap" : " — lengkapi semua slot untuk lanjut"}
            </p>
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
              {/* Lapangan (konvensi skuad Phase 1: x% kiri, top 100-y%) */}
              <div
                className="relative h-[420px] rounded-xl border border-night-600"
                style={{
                  background:
                    "repeating-linear-gradient(0deg, #14532d 0 42px, #166534 42px 84px)",
                }}
                role="group"
                aria-label="Lapangan line-up"
              >
                {formation.slots.map((slot, i) => {
                  const p = slotPlayer(i);
                  // Jepit posisi agar tombol (2 baris, ~44px, berpusat di titik)
                  // tidak terpotong tepi lapangan: GK y=5 → top 95% terpotong
                  // bawah; ST y=88 → top 12% aman. Batas 90%/10% beri ruang.
                  const leftPct = Math.min(Math.max(slot.x, 8), 92);
                  const topPct = Math.min(Math.max(100 - slot.y, 10), 90);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedSlot(i)}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      aria-label={`Slot ${i + 1} ${slot.detail}${p ? `: ${p.name}` : " (kosong)"}`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-center text-xs font-semibold shadow ${
                        selectedSlot === i
                          ? "bg-amber-400 text-black ring-2 ring-white"
                          : p
                            ? "bg-night-900/90 text-white ring-1 ring-pitch-500"
                            : "bg-red-900/90 text-red-100 ring-1 ring-red-500"
                      }`}
                    >
                      <span className="block">{slot.detail}</span>
                      <span className="block max-w-[110px] truncate">
                        {p ? p.name : "— kosong —"}
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Daftar pemain untuk slot terpilih / cadangan */}
              <div>
                {selectedSlot !== null ? (
                  <div>
                    <h3 className="font-bold">
                      Slot {selectedSlot + 1} — {formation.slots[selectedSlot].detail} (
                      {POSITION_LABELS[formation.slots[selectedSlot].position]})
                    </h3>
                    <p className="text-xs text-zinc-400">
                      {slotPlayer(selectedSlot)
                        ? `Terisi: ${slotPlayer(selectedSlot)?.name}. Pilih pemain lain untuk mengganti.`
                        : "Slot kosong — pilih pemain."}
                    </p>
                    <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
                      {homeSquad
                        .filter(
                          (p) =>
                            p.position === formation.slots[selectedSlot].position,
                        )
                        .sort((a, b) => b.overall - a.overall)
                        .map((p) => {
                          const inUse = Object.values(lineup).includes(p.id);
                          return (
                            <li key={p.id}>
                              <button
                                type="button"
                                disabled={inUse}
                                title={inUse ? "Pemain ini sudah dipakai di XI." : undefined}
                                onClick={() => {
                                  setLineup((prev) => ({ ...prev, [selectedSlot]: p.id }));
                                  setBench((prev) => prev.filter((id) => id !== p.id));
                                  // Pilih manual setelah isi otomatis: catatan
                                  // "XI terisi otomatis" tidak lagi berlaku.
                                  setAutoFillNote(null);
                                }}
                                className="flex w-full items-center justify-between rounded-lg bg-night-900 px-3 py-2 text-left text-sm hover:bg-night-700 disabled:opacity-40"
                              >
                                <span>
                                  {p.number ? `#${p.number} ` : ""}
                                  {p.name} <span className="text-zinc-400">({p.detail})</span>
                                  {inUse && (
                                    <span className="ml-2 text-xs font-semibold text-amber-300">
                                      Sudah dipakai
                                    </span>
                                  )}
                                </span>
                                <span className="font-bold text-pitch-400">
                                  {p.overall}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                    </ul>
                    <button
                      type="button"
                      onClick={() => setSelectedSlot(null)}
                      className="mt-2 text-sm text-zinc-400 underline"
                    >
                      Tutup daftar pemain
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-zinc-400">
                    Klik slot di lapangan untuk memilih pemain.
                  </p>
                )}
                <h3 className="mt-4 font-bold">Cadangan ({bench.length}/7)</h3>
                <p className="text-xs text-zinc-400">
                  Klik pemain untuk menambah/menghapus dari cadangan.
                </p>
                {bench.length >= 7 && (
                  <p className="mt-1 text-xs font-semibold text-amber-300">
                    Cadangan penuh (7/7) — hapus satu cadangan dulu untuk
                    menambah pemain baru.
                  </p>
                )}
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1">
                  {homeSquad
                    .filter((p) => !Object.values(lineup).includes(p.id))
                    .sort((a, b) => b.overall - a.overall)
                    .map((p) => {
                      const onBench = bench.includes(p.id);
                      return (
                        <li key={p.id}>
                          <button
                            type="button"
                            disabled={!onBench && bench.length >= 7}
                            title={
                              !onBench && bench.length >= 7
                                ? "Cadangan penuh (7/7)."
                                : undefined
                            }
                            onClick={() => {
                              setBench((prev) =>
                                onBench
                                  ? prev.filter((id) => id !== p.id)
                                  : [...prev, p.id],
                              );
                              // Ubah cadangan manual setelah isi otomatis:
                              // catatan "XI terisi otomatis" tidak lagi berlaku.
                              setAutoFillNote(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                              onBench
                                ? "bg-pitch-600/30 ring-1 ring-pitch-500"
                                : "bg-night-900 hover:bg-night-700"
                            } disabled:opacity-40`}
                          >
                            <span>
                              {p.number ? `#${p.number} ` : ""}
                              {p.name} <span className="text-zinc-400">({p.detail})</span>
                            </span>
                            <span className="font-bold text-pitch-400">{p.overall}</span>
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </div>
            </div>
          </div>
        )}
        {step === 8 && (
          <div>
            <h2 className="text-lg font-bold">Langkah 9 — Siap bertanding</h2>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-night-900 p-3">
                <dt className="text-zinc-400">Pertandingan</dt>
                <dd className="mt-1 font-bold">
                  {homeClub?.name} vs {awayClub?.name}
                </dd>
              </div>
              <div className="rounded-xl bg-night-900 p-3">
                <dt className="text-zinc-400">Stadion</dt>
                <dd className="mt-1 font-bold">{draft.stadium || "—"}</dd>
              </div>
              <div className="rounded-xl bg-night-900 p-3">
                <dt className="text-zinc-400">Cuaca · Durasi</dt>
                <dd className="mt-1 font-bold">
                  {WEATHERS.find((w) => w.id === draft.weather)?.label} ·{" "}
                  {DURATIONS.find((d) => d.minutes === draft.durationMinutes)?.label}
                </dd>
              </div>
              <div className="rounded-xl bg-night-900 p-3">
                <dt className="text-zinc-400">Kesulitan · Mode · Formasi</dt>
                <dd className="mt-1 font-bold">
                  {DIFFICULTIES.find((d) => d.id === draft.difficulty)?.label} ·{" "}
                  {draft.mode === "direct" ? "Direct Play" : "Coach Mode"} ·{" "}
                  {formation.name}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-zinc-400">
              Line-up lawan ({awayClub?.name}) diisi otomatis dengan XI terbaik
              berdasarkan rating — susunan lawan bisa diatur agen Coach Mode di
              Gelombang 2.
            </p>
            <button
              type="button"
              onClick={startMatch}
              disabled={starting}
              data-testid="start-match"
              className="mt-5 w-full rounded-xl bg-pitch-600 px-6 py-4 text-lg font-black text-white hover:bg-pitch-500 disabled:opacity-50"
            >
              {starting ? "Memulai…" : "▶ START MATCH"}
            </button>
          </div>
        )}
      </section>

      {/* Navigasi langkah */}
      <div className="mt-4 flex justify-between">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="rounded-xl bg-night-700 px-5 py-2.5 text-sm font-semibold disabled:opacity-40"
        >
          ← Kembali
        </button>
        {step < 8 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(8, s + 1))}
            disabled={!canContinue()}
            data-testid="next-step"
            className="rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            Lanjut →
          </button>
        ) : (
          <span className="text-sm text-zinc-500">
            Langkah terakhir — tekan START MATCH di atas.
          </span>
        )}
      </div>
      {step < 8 && continueHint() && (
        <p className="mt-2 text-right text-xs font-semibold text-amber-300">
          {continueHint()}
        </p>
      )}
    </main>
  );
}

// --- Pemilih klub (dipakai langkah 1 & 2) ---

function ClubPicker({
  title,
  leagues,
  clubs,
  excludeId,
  selectedId,
  onSelect,
  testId,
}: {
  title: string;
  leagues: League[];
  clubs: Club[];
  excludeId: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  testId: string;
}) {
  const [leagueId, setLeagueId] = useState("");
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clubs.filter((c) => {
      if (excludeId && c.id === excludeId) return false;
      if (leagueId && c.leagueId !== leagueId) return false;
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [clubs, excludeId, leagueId, query]);
  const selected = clubs.find((c) => c.id === selectedId) ?? null;

  return (
    <div>
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <select
          value={leagueId}
          onChange={(e) => setLeagueId(e.target.value)}
          aria-label="Filter liga"
          className="rounded-lg border border-night-600 bg-night-900 px-3 py-2 text-sm"
        >
          <option value="">Semua liga (250 klub)</option>
          {leagues.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} — {l.country}
            </option>
          ))}
        </select>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari klub…"
          aria-label="Cari klub"
          data-testid={`club-search-${testId}`}
          className="flex-1 rounded-lg border border-night-600 bg-night-900 px-3 py-2 text-sm"
        />
      </div>
      {selected && (
        <p className="mt-3 rounded-lg bg-pitch-600/20 px-3 py-2 text-sm font-semibold">
          Terpilih: {selected.name} — {selected.stadium}
        </p>
      )}
      <ul className="mt-3 grid max-h-80 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {filtered.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onSelect(c.id)}
              data-testid={`club-option-${testId}-${c.id}`}
              className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                selectedId === c.id
                  ? "border-pitch-500 bg-pitch-600/20 font-bold"
                  : "border-night-700 bg-night-900 hover:border-night-500"
              }`}
            >
              {c.name}
              <span className="block text-xs text-zinc-400">{c.stadium}</span>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="text-sm text-zinc-400">Tidak ada klub yang cocok.</li>
        )}
      </ul>
    </div>
  );
}
