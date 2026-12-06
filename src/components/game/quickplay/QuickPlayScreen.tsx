// COACHLINE Phase 3 — Quick Play di shell game (QUICKPLAY-WATCH) —
// Wave B2-F rebuild: kartu mode berilustrasi, pilih klub 250 klub dengan
// crest + warna klub (grid paginasi, tanpa kotak scroll terpotong),
// line-up di lapangan bergaris lengkap + token kit bernomor, line-up
// berbasis kecocokan slot (lihat lib/game/quickplay.ts), layar "Mulai"
// sebagai presentasi pra-laga, dan Arena Adu Penalti mandiri (engine
// live — lihat ShootoutArena.tsx). Satu tombol kembali per layar: tombol
// global shell (tidak ada lagi "← Main Menu" di sini).
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getClubs, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import type { Club, League, Player, PositionCode } from "@/lib/data/types";
import { FORMATIONS } from "@/lib/engine/tactical-engine";
import { POSITION_LABELS } from "@/lib/data/player-query";
import {
  autoPickBench,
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
import type { Difficulty, Weather } from "@/app/play/types";
import {
  QUICKPLAY_MODES,
  applyModeDefaults,
  buildQuickPlayConfig,
  defaultQuickPlayDraft,
  lineupSlotScore,
  pickLineupBySlotFit,
  pickLineupForFormationsBySlotFit,
  quickPlayCanStart,
  type QuickPlayDraft,
  type QuickPlayModeId,
} from "@/lib/game/quickplay";
import { clubColours, clubCrestStyle } from "@/lib/game/club-colours";
import {
  formatDurationMinutes,
  formatFixture,
  formatMatchDuration,
  joinWithSeparator,
  joinWithSpaces,
} from "@/lib/game/format";
import { ClubCrest } from "@/components/game/identity";
import { GameCheckbox, GameSelect } from "@/components/game/ui-kit";
import { PitchLines } from "@/components/game/ui-kit/PitchLines";
import { RCheck } from "../r-icons";
import ShootoutArena from "./ShootoutArena";
import "./quickplay.css";

const STEP_LABELS = [
  "Mode",
  "Tim Kandang",
  "Tim Tandang",
  "Opsi Laga",
  "Line-up",
  "Mulai",
];

/** Gradien ilustrasi per mode (original, bukan aset game lain). */
const MODE_ART: Record<QuickPlayModeId, string> = {
  friendly: "linear-gradient(135deg, #166534, #22c55e 55%, #86efac)",
  "versus-ai": "linear-gradient(135deg, #7c2d12, #ea580c 55%, #fdba74)",
  direct: "linear-gradient(135deg, #1e3a8a, #3b82f6 55%, #93c5fd)",
  coach: "linear-gradient(135deg, #4c1d95, #8b5cf6 55%, #c4b5fd)",
  shootout: "linear-gradient(135deg, #854d0e, #eab308 55%, #fde047)",
  custom: "linear-gradient(135deg, #134e4a, #14b8a6 55%, #5eead4)",
};

const MODE_ICON: Record<QuickPlayModeId, string> = {
  friendly: "Persahabatan",
  "versus-ai": "Lawan AI",
  direct: "Kendalikan",
  coach: "Dari Pinggir",
  shootout: "Titik Putih",
  custom: "Atur Sendiri",
};

function ModeArt({ mode }: { mode: QuickPlayModeId }) {
  return (
    <span
      className="qp-mode-art"
      style={{ background: MODE_ART[mode] }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 48" className="qp-mode-art-svg">
        <circle cx="96" cy="24" r="16" fill="#ffffff" opacity="0.92" />
        <polygon points="96,17 102,21 100,28 92,28 90,21" fill="#111827" />
        <line x1="96" y1="8" x2="96" y2="17" stroke="#111827" strokeWidth="1.5" />
        <line x1="110" y1="18" x2="102" y2="21" stroke="#111827" strokeWidth="1.5" />
        <line x1="82" y1="18" x2="90" y2="21" stroke="#111827" strokeWidth="1.5" />
        <line x1="8" y1="40" x2="60" y2="40" stroke="#ffffff" strokeWidth="2" opacity="0.7" />
        <line x1="8" y1="33" x2="44" y2="33" stroke="#ffffff" strokeWidth="2" opacity="0.45" />
      </svg>
      <span className="qp-mode-art-tag">{MODE_ICON[mode]}</span>
    </span>
  );
}

function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1] ?? name;
}

export default function QuickPlayScreen() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<QuickPlayDraft>(defaultQuickPlayDraft());
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [homeSquad, setHomeSquad] = useState<Player[]>([]);
  const [awaySquad, setAwaySquad] = useState<Player[]>([]);
  const [lineup, setLineup] = useState<Record<number, string | null>>({});
  const [bench, setBench] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  // Umpan balik "Isi Otomatis": XI sudah 11/11 pun pengguna tidak tahu
  // apakah tombol bekerja — tampilkan notice eksplisit sesudah diklik.
  const [autoFillNote, setAutoFillNote] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getLeagues(), getClubs()])
      .then(([l, c]) => {
        setLeagues(l);
        setClubs(c);
      })
      .catch(() =>
        setLoadError("Gagal memuat database klub. Muat ulang halaman."),
      );
  }, []);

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

  useEffect(() => {
    if (!draft.homeId) {
      setHomeSquad([]);
      setLineup({});
      setBench([]);
      return;
    }
    getPlayersByClub(draft.homeId)
      .then((squad) => {
        setHomeSquad(squad);
        const slots =
          FORMATIONS.find((f) => f.id === draft.formationId)?.slots ??
          FORMATIONS[0].slots;
        const auto = pickLineupBySlotFit(squad, slots);
        setLineup(auto);
        setBench(autoPickBench(squad, auto));
      })
      .catch(() => setHomeSquad([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.homeId]);

  useEffect(() => {
    if (!draft.awayId) {
      setAwaySquad([]);
      return;
    }
    getPlayersByClub(draft.awayId)
      .then(setAwaySquad)
      .catch(() => setAwaySquad([]));
  }, [draft.awayId]);

  useEffect(() => {
    if (homeSquad.length === 0) return;
    const auto = pickLineupBySlotFit(homeSquad, formation.slots);
    setLineup(auto);
    setBench(autoPickBench(homeSquad, auto));
    setSelectedSlot(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.formationId]);

  const stadiumOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    if (homeClub?.stadium) {
      opts.push({
        value: homeClub.stadium,
        label: joinWithSpaces(homeClub.stadium, `(kandang ${homeClub.name})`),
      });
    }
    if (awayClub?.stadium && awayClub.stadium !== homeClub?.stadium) {
      opts.push({
        value: awayClub.stadium,
        label: joinWithSpaces(awayClub.stadium, `(kandang ${awayClub.name})`),
      });
    }
    for (const g of GENERIC_STADIUMS) {
      opts.push({ value: g, label: joinWithSpaces(g, "(netral)") });
    }
    return opts;
  }, [homeClub, awayClub]);

  useEffect(() => {
    if (homeClub?.stadium && !draft.stadium) {
      setDraft((d) => ({ ...d, stadium: homeClub.stadium }));
    }
  }, [homeClub, draft.stadium]);

  const lineupDone = isLineupComplete(lineup, formation.slots);
  const awayPick = useMemo(() => {
    if (awaySquad.length === 0) return { formation, lineup: {} };
    const ordered = [
      formation,
      ...FORMATIONS.filter((f) => f.id !== formation.id),
    ];
    const { formationIndex, lineup: picked } =
      pickLineupForFormationsBySlotFit(
        awaySquad,
        ordered.map((f) => f.slots),
      );
    return { formation: ordered[formationIndex], lineup: picked };
  }, [awaySquad, formation]);

  /** XI kandang + tandang sebagai array Player urut slot (untuk arena + ringkasan). */
  const homeXI = useMemo(
    () =>
      formation.slots
        .map((_, i) => homeSquad.find((p) => p.id === lineup[i]))
        .filter((p): p is Player => p !== undefined),
    [formation, homeSquad, lineup],
  );
  const awayXI = useMemo(
    () =>
      awayPick.formation.slots
        .map((_, i) => awaySquad.find((p) => p.id === awayPick.lineup[i]))
        .filter((p): p is Player => p !== undefined),
    [awayPick, awaySquad],
  );

  function pickMode(id: QuickPlayModeId) {
    setDraft((d) => applyModeDefaults(d, id));
  }

  function canContinue(): boolean {
    switch (step) {
      case 0:
        return true;
      case 1:
        return homeClub !== null;
      case 2:
        return awayClub !== null && draft.awayId !== draft.homeId;
      case 3:
        return draft.stadium !== "";
      case 4:
        return lineupDone;
      default:
        return true;
    }
  }

  // Alasan terlihat bila "Lanjut →" nonaktif (D-M2): bukan hanya title.
  function continueHint(): string | null {
    if (canContinue()) return null;
    switch (step) {
      case 1:
        return "Pilih tim kandang dulu untuk lanjut.";
      case 2:
        return draft.awayId === null
          ? "Pilih tim tandang dulu untuk lanjut."
          : "Tim tandang harus berbeda dari tim kandang.";
      case 3:
        return "Pilih stadion dulu untuk lanjut.";
      case 4:
        return "Lengkapi semua slot line-up dulu untuk lanjut.";
      default:
        return null;
    }
  }

  // Alasan terlihat bila "▶ START MATCH" nonaktif (D-M6).
  function startBlockReason(): string | null {
    if (starting) return null;
    if (!homeClub) return "Pilih tim kandang dulu untuk memulai laga.";
    if (!awayClub) return "Pilih tim tandang dulu untuk memulai laga.";
    if (draft.homeId === draft.awayId)
      return "Tim kandang dan tim tandang harus berbeda.";
    if (draft.stadium === "") return "Pilih stadion dulu untuk memulai laga.";
    if (!lineupDone)
      return "Lengkapi line-up dulu (semua slot terisi) untuk memulai laga.";
    return null;
  }

  function startMatch() {
    if (!homeClub || !awayClub || !lineupDone) return;
    setStarting(true);
    const config = buildQuickPlayConfig(
      draft,
      { homeName: homeClub.name, awayName: awayClub.name },
      {
        homeLineup: formation.slots.map((_, i) => lineup[i] ?? ""),
        homeBench: bench,
        homeFormation: formation.id,
        awayLineup: awayPick.formation.slots.map(
          (_, i) => awayPick.lineup[i] ?? "",
        ),
        awayBench: autoPickBench(awaySquad, awayPick.lineup),
        awayFormation: awayPick.formation.id,
      },
    );
    const matchId = newMatchId();
    saveMatchConfig(matchId, config);
    router.push(
      config.mode === "direct"
        ? `/match/direct/${matchId}`
        : `/match/${matchId}`,
    );
  }

  const slotPlayer = (i: number): Player | undefined =>
    homeSquad.find((p) => p.id === lineup[i]);
  const awayBench = useMemo(
    () => autoPickBench(awaySquad, awayPick.lineup),
    [awaySquad, awayPick],
  );

  return (
    <div className="qp-wrap cl-anim-enter" data-testid="quickplay-screen">
      <header className="qp-head">
        <p className="qp-eyebrow">COACHLINE · QUICK PLAY</p>
        <h1>Quick Play</h1>
        <p className="qp-sub">
          Pilih mode, pilih dua klub dari database nyata (250 klub), atur
          line-up, dan mainkan lewat match engine Phase 2.
        </p>
      </header>

      <ol className="qp-steps" aria-label="Kemajuan setup">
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
              className={`qp-step ${i === step ? "qp-step-active" : i < step ? "qp-step-done" : ""}`}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      {step < STEP_LABELS.length - 1 && (
        <p className="qp-muted qp-muted-mt6">
          Langkah ke depan terkunci — selesaikan langkah saat ini dulu untuk
          membukanya.
        </p>
      )}

      {loadError && <p className="qp-error">{loadError}</p>}

      <section className="qp-panel cl-glass">
        {step === 0 && (
          <div>
            <h2>Langkah 1 — Pilih mode</h2>
            <div className="qp-modes">
              {QUICKPLAY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => pickMode(m.id)}
                  data-testid={`qp-mode-${m.id}`}
                  aria-pressed={draft.mode === m.id}
                  data-featured={m.id === "friendly" ? "true" : undefined}
                  className={`qp-mode cl-press ${draft.mode === m.id ? "qp-mode-active" : ""}`}
                >
                  <ModeArt mode={m.id} />
                  <span className="qp-mode-label">{m.label}</span>
                  <span className="qp-mode-desc">{m.description}</span>
                  <span className="qp-mode-meta">
                    {joinWithSeparator(
                      " · ",
                      m.engineMode === "direct" ? "Direct Play" : "Coach Mode",
                      formatMatchDuration(m.defaultDurationMinutes),
                      m.knockout ? "Knockout" : null,
                    )}
                  </span>
                </button>
              ))}
            </div>
            {draft.mode === "shootout" && (
              <p className="qp-note" data-testid="qp-shootout-note">
                Adu penalti dimainkan di akhir laga singkat knockout ini —
                bila seri setelah extra time, pemenang ditentukan lewat adu
                penalti. Di Langkah 6 kamu juga bisa langsung ke Arena Adu
                Penalti: pilih 5 penendang tiap tim dan mainkan adu penaltinya
                saja.
              </p>
            )}
          </div>
        )}

        {step === 1 && (
          <ClubPicker
            title="Langkah 2 — Pilih tim kandang"
            leagues={leagues}
            clubs={clubs}
            excludeId={null}
            selectedId={draft.homeId}
            onSelect={(id) =>
              setDraft((d) => ({ ...d, homeId: id, stadium: "" }))
            }
            testId="home"
          />
        )}
        {step === 2 && (
          <ClubPicker
            title="Langkah 3 — Pilih tim tandang"
            leagues={leagues}
            clubs={clubs}
            excludeId={draft.homeId}
            selectedId={draft.awayId}
            onSelect={(id) => setDraft((d) => ({ ...d, awayId: id }))}
            testId="away"
          />
        )}

        {step === 3 && (
          <div>
            <h2>Langkah 4 — Opsi laga</h2>
            <h3 className="qp-h3">Stadion</h3>
            <div className="qp-grid">
              {stadiumOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, stadium: opt.value }))}
                  className={`qp-opt ${draft.stadium === opt.value ? "qp-opt-active" : ""}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <h3 className="qp-h3">Cuaca</h3>
            <div className="qp-grid qp-grid-4">
              {WEATHERS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({ ...d, weather: w.id as Weather }))
                  }
                  className={`qp-opt ${draft.weather === w.id ? "qp-opt-active" : ""}`}
                >
                  <span className="qp-opt-label">{w.label}</span>
                  <span className="qp-opt-desc">{w.description}</span>
                </button>
              ))}
            </div>
            <h3 className="qp-h3">Durasi</h3>
            <div className="qp-grid qp-grid-4">
              {DURATIONS.map((d) => (
                <button
                  key={d.minutes}
                  type="button"
                  onClick={() =>
                    setDraft((x) => ({ ...x, durationMinutes: d.minutes }))
                  }
                  className={`qp-opt ${draft.durationMinutes === d.minutes ? "qp-opt-active" : ""}`}
                >
                  <span className="qp-opt-label">{d.label}</span>
                  <span className="qp-opt-desc">{d.note}</span>
                </button>
              ))}
            </div>
            <h3 className="qp-h3">Kesulitan</h3>
            <div className="qp-grid qp-grid-3">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() =>
                    setDraft((x) => ({
                      ...x,
                      difficulty: d.id as Difficulty,
                    }))
                  }
                  className={`qp-opt ${draft.difficulty === d.id ? "qp-opt-active" : ""}`}
                >
                  <span className="qp-opt-label">{d.label}</span>
                  <span className="qp-opt-desc">{d.description}</span>
                </button>
              ))}
            </div>
            {draft.mode === "custom" && (
              <div className="qp-check">
                <GameCheckbox
                  checked={draft.knockout}
                  onChange={(v) => setDraft((d) => ({ ...d, knockout: v }))}
                  label="Mode knockout — bila seri setelah extra time, lanjut adu penalti engine."
                />
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div>
            <h2>Langkah 5 — Atur line-up</h2>
            <p className="qp-sub">
              {homeClub ? joinWithSpaces(homeClub.name, "—") + " " : ""}klik
              slot di lapangan untuk mengganti pemain, atau pakai Isi
              Otomatis. Line-up otomatis memilih pemain yang paling cocok
              untuk tiap posisi (atribut + kebugaran), bukan sekadar rating
              tertinggi.
            </p>
            <div className="qp-lineup-tools">
              <GameSelect
                label="Formasi"
                options={FORMATIONS.map((f) => ({
                  value: f.id,
                  label: f.name,
                }))}
                value={draft.formationId}
                onChange={(v) => {
                  setDraft((d) => ({ ...d, formationId: v }));
                  setAutoFillNote(null);
                }}
                testId="qp-formation"
              />
              <button
                type="button"
                onClick={() => {
                  const auto = pickLineupBySlotFit(homeSquad, formation.slots);
                  setLineup(auto);
                  setBench(autoPickBench(homeSquad, auto));
                  const filled = filledSlots(auto, formation.slots);
                  setAutoFillNote(
                    `XI terisi otomatis — ${filled}/11 pemain${filled === 11 ? " (lengkap)" : " — masih ada slot kosong, pilih manual"}.`,
                  );
                }}
                className="qp-btn-small"
              >
                Isi Otomatis
              </button>
            </div>
            {autoFillNote && (
              <p role="status" className="qp-autofill-note" data-testid="qp-autofill-note">
                {autoFillNote}
              </p>
            )}
            <p className="qp-xi">
              Starting XI: {filledSlots(lineup, formation.slots)}/11
              {lineupDone ? (<><RCheck size={13} /> lengkap</>) : " — lengkapi semua slot untuk lanjut"}
            </p>
            <div className="qp-lineup">
              <div
                className="qp-pitch"
                role="group"
                aria-label="Lapangan line-up"
              >
                <PitchLines orientation="vertical" />
                {formation.slots.map((slot, i) => {
                  const p = slotPlayer(i);
                  const colours = homeClub ? clubColours(homeClub.name) : { primary: "#16a34a", secondary: "#ffffff" };
                  // Jepit posisi agar tombol slot (3 baris, ~67px, berpusat di
                  // titik) tidak terpotong tepi lapangan: GK y=5 → top 95%
                  // membuat "Raya" terpotong bawah (V2). Batas 90%/10%.
                  const leftPct = Math.min(Math.max(slot.x, 8), 92);
                  const topPct = Math.min(Math.max(100 - slot.y, 10), 90);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setSelectedSlot(i);
                        setAutoFillNote(null);
                      }}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      aria-label={`Slot ${i + 1} ${slot.detail}${p ? `: ${p.name}` : " (kosong)"}`}
                      className={`qp-slot ${selectedSlot === i ? "qp-slot-active" : p ? "qp-slot-filled" : "qp-slot-empty"}`}
                    >
                      <span
                        className="qp-kit"
                        style={{
                          background: colours.primary,
                          color: colours.secondary,
                        }}
                      >
                        {p?.number ?? slot.detail}
                      </span>
                      <span className="qp-slot-name">
                        {p ? surname(p.name) : "— kosong —"}
                      </span>
                      <span className="qp-slot-pos">{slot.detail}</span>
                    </button>
                  );
                })}
              </div>
              <div className="qp-squad">
                {selectedSlot !== null ? (
                  <div>
                    <h3>
                      {joinWithSpaces(
                        `Slot ${selectedSlot + 1} —`,
                        formation.slots[selectedSlot].detail,
                        `(${
                          POSITION_LABELS[
                            formation.slots[selectedSlot]
                              .position as PositionCode
                          ]
                        })`,
                      )}
                    </h3>
                    <p className="qp-muted">
                      Diurutkan berdasarkan kecocokan untuk posisi ini.
                    </p>
                    <ul className="qp-list">
                      {homeSquad
                        .filter(
                          (p) =>
                            p.position ===
                            formation.slots[selectedSlot].position,
                        )
                        .sort(
                          (a, b) =>
                            lineupSlotScore(b, formation.slots[selectedSlot]) -
                            lineupSlotScore(a, formation.slots[selectedSlot]),
                        )
                        .map((p) => {
                          const inUse = Object.values(lineup).includes(p.id);
                          return (
                            <li key={p.id}>
                              <button
                                type="button"
                                disabled={inUse}
                                title={inUse ? "Pemain ini sudah dipakai di XI." : undefined}
                                onClick={() => {
                                  setLineup((prev) => ({
                                    ...prev,
                                    [selectedSlot]: p.id,
                                  }));
                                  setBench((prev) =>
                                    prev.filter((id) => id !== p.id),
                                  );
                                }}
                                className="qp-player"
                              >
                                <span>
                                  {p.number ? `#${p.number} ` : ""}
                                  {p.name}{" "}
                                  <span className="qp-muted">
                                    ({p.detail})
                                  </span>
                                  {inUse && (
                                    <span className="qp-used-flag">
                                      Sudah dipakai
                                    </span>
                                  )}
                                </span>
                                <span className="qp-ovr">{p.overall}</span>
                              </button>
                            </li>
                          );
                        })}
                    </ul>
                    <button
                      type="button"
                      onClick={() => setSelectedSlot(null)}
                      className="qp-link"
                    >
                      Tutup daftar pemain
                    </button>
                  </div>
                ) : (
                  <p className="qp-muted">
                    Klik slot di lapangan untuk memilih pemain.
                  </p>
                )}
                <h3 className="qp-h3">Cadangan ({bench.length}/7)</h3>
                <ul className="qp-list">
                  {bench.map((id) => {
                    const p = homeSquad.find((x) => x.id === id);
                    if (!p) return null;
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() =>
                            setBench((prev) =>
                              prev.filter((x) => x !== p.id),
                            )
                          }
                          className="qp-player qp-player-bench"
                        >
                          <span>
                            {p.number ? `#${p.number} ` : ""}
                            {p.name}{" "}
                            <span className="qp-muted">({p.detail})</span>
                          </span>
                          <span className="qp-ovr">{p.overall}</span>
                        </button>
                      </li>
                    );
                  })}
                  {bench.length === 0 && (
                    <li className="qp-muted">Belum ada cadangan.</li>
                  )}
                </ul>
                <h3 className="qp-h3">Pemain lain — ketuk untuk jadi cadangan</h3>
                {bench.length >= 7 && (
                  <p className="qp-muted qp-muted-mt4">
                    Cadangan penuh (7/7) — ketuk pemain di daftar cadangan
                    untuk menghapusnya sebelum menambah yang baru.
                  </p>
                )}
                <ul className="qp-list">
                  {homeSquad
                    .filter(
                      (p) =>
                        !Object.values(lineup).includes(p.id) &&
                        !bench.includes(p.id),
                    )
                    .sort((a, b) => b.overall - a.overall)
                    .map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          disabled={bench.length >= 7}
                          title={
                            bench.length >= 7
                              ? "Cadangan penuh (7/7)."
                              : undefined
                          }
                          onClick={() => setBench((prev) => [...prev, p.id])}
                          className="qp-player"
                        >
                          <span>
                            {p.number ? `#${p.number} ` : ""}
                            {p.name}{" "}
                            <span className="qp-muted">({p.detail})</span>
                          </span>
                          <span className="qp-ovr">{p.overall}</span>
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <h2>Langkah 6 — Siap bertanding</h2>
            <div className="qp-prematch">
              <div className="qp-prematch-teams">
                <TeamBadge club={homeClub} formation={formation.name} label="Kandang" />
                <span className="qp-prematch-vs">VS</span>
                <TeamBadge club={awayClub} formation={awayPick.formation.name} label="Tandang" />
              </div>
              <dl className="qp-summary">
                <div>
                  <dt>Mode</dt>
                  <dd>
                    {QUICKPLAY_MODES.find((m) => m.id === draft.mode)?.label}
                  </dd>
                </div>
                <div>
                  <dt>Pertandingan</dt>
                  <dd>{formatFixture(homeClub?.name ?? "—", awayClub?.name ?? "—")}</dd>
                </div>
                <div>
                  <dt>Stadion</dt>
                  <dd>{draft.stadium || "—"}</dd>
                </div>
                <div>
                  <dt>Cuaca · Durasi</dt>
                  <dd>
                    {joinWithSeparator(
                      " · ",
                      WEATHERS.find((w) => w.id === draft.weather)?.label,
                      DURATIONS.find((d) => d.minutes === draft.durationMinutes)?.label ??
                        formatDurationMinutes(draft.durationMinutes),
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Kesulitan · Formasi</dt>
                  <dd>
                    {joinWithSeparator(
                      " · ",
                      DIFFICULTIES.find((d) => d.id === draft.difficulty)?.label,
                      formation.name,
                      draft.knockout ? "Knockout" : null,
                    )}
                  </dd>
                </div>
              </dl>
              <div className="qp-prematch-xis">
                <XiList title={joinWithSpaces("XI", homeClub?.name ?? "")} players={homeXI} benchIds={bench} squad={homeSquad} />
                <XiList title={joinWithSpaces("XI", awayClub?.name ?? "")} players={awayXI} benchIds={awayBench} squad={awaySquad} />
              </div>
            </div>
            {draft.mode === "shootout" && homeClub && awayClub ? (
              <ShootoutArena
                homeName={homeClub.name}
                awayName={awayClub.name}
                homeClubId={homeClub.id}
                awayClubId={awayClub.id}
                homeXI={homeXI}
                awayXI={awayXI}
                homeSquad={homeSquad}
                awaySquad={awaySquad}
                homeBenchIds={bench}
                awayBenchIds={awayBench}
                formation={formation.id}
                stadium={draft.stadium}
                weather={draft.weather}
                difficulty={draft.difficulty}
                onExit={() => setStep(4)}
              />
            ) : (
              <>
                {draft.mode === "shootout" && (
                  <p className="qp-note">
                    Mode Penalty Shootout: laga singkat knockout. Adu penalti
                    engine hanya berjalan bila laga seri setelah extra time.
                  </p>
                )}
                <p className="qp-muted">
                  Line-up lawan ({awayClub?.name}) diisi otomatis dengan XI
                  terbaik berdasarkan kecocokan posisi.
                </p>
                <button
                  type="button"
                  onClick={startMatch}
                  disabled={starting || !quickPlayCanStart(draft)}
                  data-testid="qp-start"
                  className="qp-start"
                >
                  {starting ? "Memulai…" : "▶ START MATCH"}
                </button>
                {!starting && !quickPlayCanStart(draft) && startBlockReason() && (
                  <p className="qp-muted qp-muted-mt8">
                    {startBlockReason()}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <div className="qp-nav">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="qp-btn"
        >
          ← Kembali
        </button>
        {step < 5 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(5, s + 1))}
            disabled={!canContinue()}
            data-testid="qp-next"
            className="qp-btn qp-btn-primary"
          >
            Lanjut →
          </button>
        ) : (
          <span className="qp-muted">
            {draft.mode === "shootout"
              ? "Langkah terakhir — mainkan adu penalti di Arena di atas."
              : "Langkah terakhir — tekan START MATCH di atas."}
          </span>
        )}
      </div>
      {step < 5 && continueHint() && (
        <p className="qp-muted qp-muted-right">
          {continueHint()}
        </p>
      )}
    </div>
  );
}

function TeamBadge({
  club,
  formation,
  label,
}: {
  club: Club | null;
  formation: string;
  label: string;
}) {
  if (!club) return null;
  const colours = clubColours(club.name);
  const style = clubCrestStyle(club.name);
  return (
    <div className="qp-team-badge">
      <ClubCrest
        name={club.name}
        primary={colours.primary}
        secondary={colours.secondary}
        shape={style.shape}
        pattern={style.pattern}
        size={72}
      />
      <span className="qp-team-label">{label}</span>
      <strong>{club.name}</strong>
      <span className="qp-muted">{club.stadium}</span>
      <span className="qp-muted">Formasi {formation}</span>
    </div>
  );
}

function XiList({
  title,
  players,
  benchIds,
  squad,
}: {
  title: string;
  players: Player[];
  benchIds: string[];
  squad: Player[];
}) {
  return (
    <div className="qp-xi-list">
      <h3>{title}</h3>
      <ol>
        {players.map((p) => (
          <li key={p.id}>
            <span className="qp-xi-num">{p.number ?? "–"}</span>
            <span>{p.name}</span>
            <span className="qp-muted">{p.detail}</span>
          </li>
        ))}
      </ol>
      <h4>Cadangan</h4>
      <ol>
        {benchIds.map((id) => {
          const p = squad.find((x) => x.id === id);
          if (!p) return null;
          return (
            <li key={id}>
              <span className="qp-xi-num">{p.number ?? "–"}</span>
              <span>{p.name}</span>
              <span className="qp-muted">{p.detail}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const CLUBS_PER_PAGE = 24;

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
  const [page, setPage] = useState(0);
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
  const pageCount = Math.max(1, Math.ceil(filtered.length / CLUBS_PER_PAGE));
  const safePage = Math.min(page, pageCount - 1);
  const pageClubs = filtered.slice(
    safePage * CLUBS_PER_PAGE,
    (safePage + 1) * CLUBS_PER_PAGE,
  );
  const leagueName = (id: string) =>
    leagues.find((l) => l.id === id)?.name ?? "";

  return (
    <div>
      <h2>{title}</h2>
      <div className="qp-filters">
        <GameSelect
          label="Liga"
          options={[
            { value: "", label: "Semua liga (250 klub)" },
            ...leagues.map((l) => ({
              value: l.id,
              label: joinWithSeparator(" — ", l.name, l.country),
            })),
          ]}
          value={leagueId}
          onChange={(v) => {
            setLeagueId(v);
            setPage(0);
          }}
          testId={`club-league-${testId}`}
        />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          placeholder="Cari klub…"
          aria-label="Cari klub"
          data-testid={`club-search-${testId}`}
          className="qp-input"
        />
      </div>
      {selected && (
        <p className="qp-picked">
          {joinWithSpaces("Terpilih:", selected.name, "—", selected.stadium)}
        </p>
      )}
      <p className="qp-muted">
        {joinWithSeparator(
          " · ",
          `Menampilkan ${pageClubs.length} dari ${filtered.length} klub`,
          `Halaman ${safePage + 1} dari ${pageCount}`,
        )}
      </p>
      <ul className="qp-clubs">
        {pageClubs.map((c) => {
          const colours = clubColours(c.name);
          const style = clubCrestStyle(c.name);
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                data-testid={`club-option-${testId}-${c.id}`}
                className={`qp-club cl-press ${selectedId === c.id ? "qp-club-active" : ""}`}
              >
                <span
                  className="qp-club-strip"
                  style={{ background: colours.primary }}
                  aria-hidden="true"
                />
                <span className="qp-club-crest">
                  <ClubCrest
                    name={c.name}
                    primary={colours.primary}
                    secondary={colours.secondary}
                    shape={style.shape}
                    pattern={style.pattern}
                    size={40}
                  />
                </span>
                <span className="qp-club-text">
                  <span className="qp-club-name">{c.name}</span>
                  <span className="qp-club-meta">
                    {joinWithSeparator(" · ", c.stadium, leagueName(c.leagueId))}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="qp-muted">Tidak ada klub yang cocok.</li>
        )}
      </ul>
      {pageCount > 1 && (
        <div className="qp-pager">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={safePage === 0}
            className="qp-btn-small"
          >
            ← Sebelumnya
          </button>
          <span className="qp-muted">
            Halaman {safePage + 1} dari {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            disabled={safePage >= pageCount - 1}
            className="qp-btn-small"
          >
            Berikutnya →
          </button>
        </div>
      )}
    </div>
  );
}
