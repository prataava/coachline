// COACHLINE Phase 3 — Quick Play di shell game (QUICKPLAY-WATCH).
// 6 mode spec §E.4 → alur pilih klub → opsi → line-up (12 formasi) →
// START MATCH ke match shell Phase 2 yang sudah live (/match/[id] atau
// /match/direct/[id]). Logika setup memakai ulang helper Quick Match:
// autoPickLineup, FORMATIONS, DIFFICULTIES/DURATIONS/WEATHERS, dan
// buildQuickPlayConfig (src/lib/game/quickplay.ts).
//
// JUJUR — Penalty Shootout: engine TIDAK punya API publik untuk adu
// penalti mandiri (startShootout internal, hanya dipicu laga knockout
// seri setelah extra time). Mode shootout di sini = laga singkat
// knockout; bila seri setelah ET, adu penalti engine berjalan di
// match shell. Catatan ini tampil di kartu mode + ringkasan.
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getClubs, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import type { Club, League, Player, PositionCode } from "@/lib/data/types";
import { FORMATIONS } from "@/lib/engine/tactical-engine";
import { POSITION_LABELS } from "@/lib/data/player-query";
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
import type { Difficulty, Weather } from "@/app/play/types";
import {
  QUICKPLAY_MODES,
  applyModeDefaults,
  buildQuickPlayConfig,
  defaultQuickPlayDraft,
  quickPlayCanStart,
  type QuickPlayDraft,
  type QuickPlayModeId,
} from "@/lib/game/quickplay";
import "./quickplay.css";

const STEP_LABELS = [
  "Mode",
  "Tim Kandang",
  "Tim Tandang",
  "Opsi Laga",
  "Line-up",
  "Mulai",
];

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
        const auto = autoPickLineup(squad, slots);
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
    const auto = autoPickLineup(homeSquad, formation.slots);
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
        label: `${homeClub.stadium} (kandang ${homeClub.name})`,
      });
    }
    if (awayClub?.stadium && awayClub.stadium !== homeClub?.stadium) {
      opts.push({
        value: awayClub.stadium,
        label: `${awayClub.stadium} (kandang ${awayClub.name})`,
      });
    }
    for (const g of GENERIC_STADIUMS) {
      opts.push({ value: g, label: `${g} (netral)` });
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
    const { formationIndex, lineup: picked } = autoPickLineupForFormations(
      awaySquad,
      ordered.map((f) => f.slots),
    );
    return { formation: ordered[formationIndex], lineup: picked };
  }, [awaySquad, formation]);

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

  return (
    <div className="qp-wrap" data-testid="quickplay-screen">
      <header className="qp-head">
        <p className="qp-eyebrow">COACHLINE · QUICK PLAY</p>
        <h1>Quick Play</h1>
        <p className="qp-sub">
          Pilih mode, pilih dua klub dari database nyata (250 klub), atur
          line-up, dan mainkan lewat match engine Phase 2.
        </p>
        <Link href="/" className="qp-back">
          ← Main Menu
        </Link>
      </header>

      <ol className="qp-steps" aria-label="Kemajuan setup">
        {STEP_LABELS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              className={`qp-step ${i === step ? "qp-step-active" : i < step ? "qp-step-done" : ""}`}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>

      {loadError && <p className="qp-error">{loadError}</p>}

      <section className="qp-panel">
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
                  className={`qp-mode ${draft.mode === m.id ? "qp-mode-active" : ""}`}
                >
                  <span className="qp-mode-label">{m.label}</span>
                  <span className="qp-mode-desc">{m.description}</span>
                  <span className="qp-mode-meta">
                    {m.engineMode === "direct" ? "Direct Play" : "Coach Mode"}
                    {" · "}
                    {m.defaultDurationMinutes === 90
                      ? "2 × 45 mnt"
                      : `2 × ${m.defaultDurationMinutes / 2} mnt`}
                    {m.knockout ? " · Knockout" : ""}
                  </span>
                </button>
              ))}
            </div>
            {draft.mode === "shootout" && (
              <p className="qp-note" data-testid="qp-shootout-note">
                Jujur: adu penalti mandiri belum tersedia di engine (tidak ada
                API publik untuk memulainya). Mode ini memainkan laga singkat
                mode knockout — bila seri setelah extra time, adu penalti
                engine berjalan di match shell.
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
              <label className="qp-check">
                <input
                  type="checkbox"
                  checked={draft.knockout}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, knockout: e.target.checked }))
                  }
                />
                <span>
                  Mode knockout — bila seri setelah extra time, lanjut adu
                  penalti engine.
                </span>
              </label>
            )}
          </div>
        )}

        {step === 4 && (
          <div>
            <h2>Langkah 5 — Atur line-up</h2>
            <p className="qp-sub">
              {homeClub ? `${homeClub.name} — ` : ""}klik slot di lapangan
              untuk mengganti pemain, atau pakai Isi Otomatis. Formasi:{" "}
              <select
                value={draft.formationId}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, formationId: e.target.value }))
                }
                className="qp-select"
                aria-label="Formasi"
                data-testid="qp-formation"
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
                }}
                className="qp-btn-small"
              >
                Isi Otomatis
              </button>
            </p>
            <p className="qp-xi">
              Starting XI: {filledSlots(lineup, formation.slots)}/11
              {lineupDone ? " ✓" : " — lengkapi semua slot untuk lanjut"}
            </p>
            <div className="qp-lineup">
              <div
                className="qp-pitch"
                role="group"
                aria-label="Lapangan line-up"
              >
                {formation.slots.map((slot, i) => {
                  const p = slotPlayer(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedSlot(i)}
                      style={{ left: `${slot.x}%`, top: `${100 - slot.y}%` }}
                      aria-label={`Slot ${i + 1} ${slot.detail}${p ? `: ${p.name}` : " (kosong)"}`}
                      className={`qp-slot ${selectedSlot === i ? "qp-slot-active" : p ? "qp-slot-filled" : "qp-slot-empty"}`}
                    >
                      <span>{slot.detail}</span>
                      <span className="qp-slot-name">
                        {p ? p.name : "— kosong —"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="qp-squad">
                {selectedSlot !== null ? (
                  <div>
                    <h3>
                      Slot {selectedSlot + 1} —{" "}
                      {formation.slots[selectedSlot].detail} (
                      {
                        POSITION_LABELS[
                          formation.slots[selectedSlot]
                            .position as PositionCode
                        ]
                      }
                      )
                    </h3>
                    <ul className="qp-list">
                      {homeSquad
                        .filter(
                          (p) =>
                            p.position ===
                            formation.slots[selectedSlot].position,
                        )
                        .sort((a, b) => b.overall - a.overall)
                        .map((p) => {
                          const inUse = Object.values(lineup).includes(p.id);
                          return (
                            <li key={p.id}>
                              <button
                                type="button"
                                disabled={inUse}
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
                <ul className="qp-list qp-list-short">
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
                            onClick={() =>
                              setBench((prev) =>
                                onBench
                                  ? prev.filter((id) => id !== p.id)
                                  : [...prev, p.id],
                              )
                            }
                            className={`qp-player ${onBench ? "qp-player-bench" : ""}`}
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
                </ul>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <h2>Langkah 6 — Siap bertanding</h2>
            <dl className="qp-summary">
              <div>
                <dt>Mode</dt>
                <dd>
                  {QUICKPLAY_MODES.find((m) => m.id === draft.mode)?.label}
                </dd>
              </div>
              <div>
                <dt>Pertandingan</dt>
                <dd>
                  {homeClub?.name} vs {awayClub?.name}
                </dd>
              </div>
              <div>
                <dt>Stadion</dt>
                <dd>{draft.stadium || "—"}</dd>
              </div>
              <div>
                <dt>Cuaca · Durasi</dt>
                <dd>
                  {WEATHERS.find((w) => w.id === draft.weather)?.label} ·{" "}
                  {DURATIONS.find((d) => d.minutes === draft.durationMinutes)
                    ?.label ?? `${draft.durationMinutes} menit`}
                </dd>
              </div>
              <div>
                <dt>Kesulitan · Formasi</dt>
                <dd>
                  {DIFFICULTIES.find((d) => d.id === draft.difficulty)
                    ?.label}{" "}
                  · {formation.name}
                  {draft.knockout ? " · Knockout" : ""}
                </dd>
              </div>
            </dl>
            {draft.mode === "shootout" && (
              <p className="qp-note">
                Mode Penalty Shootout: laga singkat knockout. Adu penalti
                engine hanya berjalan bila laga seri setelah extra time.
              </p>
            )}
            <p className="qp-muted">
              Line-up lawan ({awayClub?.name}) diisi otomatis dengan XI
              terbaik berdasarkan rating.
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
            Langkah terakhir — tekan START MATCH di atas.
          </span>
        )}
      </div>
    </div>
  );
}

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
      <h2>{title}</h2>
      <div className="qp-filters">
        <select
          value={leagueId}
          onChange={(e) => setLeagueId(e.target.value)}
          aria-label="Filter liga"
          className="qp-select"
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
          className="qp-input"
        />
      </div>
      {selected && (
        <p className="qp-picked">
          Terpilih: {selected.name} — {selected.stadium}
        </p>
      )}
      <ul className="qp-clubs">
        {filtered.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onSelect(c.id)}
              data-testid={`club-option-${testId}-${c.id}`}
              className={`qp-club ${selectedId === c.id ? "qp-club-active" : ""}`}
            >
              {c.name}
              <span className="qp-muted">{c.stadium}</span>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="qp-muted">Tidak ada klub yang cocok.</li>
        )}
      </ul>
    </div>
  );
}
