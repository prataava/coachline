// COACHLINE — Coach Mode: panel taktik (matchday).
//
// Setiap kontrol mengirim CoachCommand NYATA ke engine live (bukan label):
// mentality / tempo / pressing / formation = perintah langsung; width /
// passing directness / defensive line = tweak. Nilai yang ditampilkan
// adalah cermin lokal (MatchState tidak mengekspos taktik), diinisialisasi
// dari config.tactics dan diperbarui tiap perintah terkirim.
//
// Bahasa visual FM26/27 (Wave B2-C): TIDAK ADA <select> bawaan browser
// (dulu "4-4-2 — 4-4-2" ganda) dan TIDAK ADA slider datar — formasi lewat
// GameSelect, mentalitas lewat GameTabs, nilai 0–1 lewat kontrol tersegmen
// 5 langkah + StatBar. Instruksi ditampilkan sebagai daftar berlabel
// bernilai (satu text node per baris via formatLabelValue).
"use client";

import { FORMATIONS } from "@/lib/engine/tactical-engine";
import type { Tactics } from "@/lib/engine/live/types";
import { MENTALITIES } from "@/lib/coach/tweaks";
import { GameSelect, GameTabs, StatBar } from "@/components/game/ui-kit";
import { formatLabelValue, joinWithSeparator } from "@/lib/game/format";
import {
  CL_GLASS,
  CL_SECTION_LABEL,
} from "@/components/matchday/glass";

interface TacticsPanelProps {
  tactics: Tactics;
  disabled?: boolean;
  onMentality: (value: Tactics["mentality"]) => void;
  onTempo: (value: number) => void;
  onPressing: (value: number) => void;
  onWidth: (value: number) => void;
  onDirectness: (value: number) => void;
  onDefensiveLine: (value: number) => void;
  onFormation: (formation: string) => void;
  /** Kelas tambahan dari induk (mis. saat dipasang di layar kaca). */
  className?: string;
}

/** 5 langkah tersegmen untuk nilai 0–1 (pengganti slider datar). */
const STEPS = [0, 0.25, 0.5, 0.75, 1];

function nearestStepIndex(value: number): number {
  let best = 0;
  for (let i = 1; i < STEPS.length; i++) {
    if (Math.abs(STEPS[i] - value) < Math.abs(STEPS[best] - value)) best = i;
  }
  return best;
}

function SegmentedRow({
  label,
  value,
  stepLabels,
  disabled,
  onChange,
  testId,
  hint,
}: {
  label: string;
  value: number;
  stepLabels: [string, string, string, string, string];
  disabled?: boolean;
  onChange: (v: number) => void;
  testId: string;
  hint: string;
}) {
  const active = nearestStepIndex(value);
  return (
    <div data-testid={testId}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-sm font-bold text-white">
          {stepLabels[active]}
        </span>
      </div>
      <div className="mt-1.5 flex gap-1.5" role="group" aria-label={label}>
        {STEPS.map((step, i) => (
          <button
            key={step}
            type="button"
            onClick={() => onChange(step)}
            disabled={disabled}
            aria-pressed={i === active}
            data-testid={`${testId}-step-${i}`}
            className={`cl-press min-h-8 flex-1 rounded-lg border px-1 py-1.5 text-[11px] font-bold leading-tight transition disabled:opacity-40 ${
              i === active
                ? "border-transparent text-[#052e16]"
                : "border-[var(--cl-border)] bg-[var(--cl-panel-2,#16233d)] text-[var(--cl-text-2)] hover:border-[var(--cl-accent)]"
            }`}
            style={
              i === active
                ? { background: "var(--cl-accent, #22c55e)" }
                : undefined
            }
          >
            {stepLabels[i]}
          </button>
        ))}
      </div>
      <div className="mt-2">
        <StatBar
          label={label}
          value={Math.round(value * 100)}
          display={joinWithSeparator(" · ", stepLabels[active], `${Math.round(value * 100)}%`)}
        />
      </div>
      <p className="mt-1 text-xs text-[var(--cl-text-2)]">{hint}</p>
    </div>
  );
}

export default function TacticsPanel({
  tactics,
  disabled,
  onMentality,
  onTempo,
  onPressing,
  onWidth,
  onDirectness,
  onDefensiveLine,
  onFormation,
  className,
}: TacticsPanelProps) {
  const mentalityLabel =
    MENTALITIES.find((m) => m.value === tactics.mentality)?.label ?? tactics.mentality;
  const formationName =
    FORMATIONS.find((f) => f.id === tactics.formation)?.name ?? tactics.formation;
  const levelLabel = (value: number, labels: [string, string, string, string, string]) =>
    labels[nearestStepIndex(value)];

  // Fit wrapper: panel mengisi 100% lebar induknya, tidak pernah
  // memaksa lebar sendiri (kontrak Rombak Total dengan agen layar).
  // Kaca + motion dari kontrak brief (.cl-glass, .cl-anim-enter);
  // gaya inline lama dihapus — definisi kaca milik Agen G.
  return (
    <div className={`cl-anim-enter min-w-0 w-full space-y-4 ${className ?? ""}`} data-testid="tactics-panel">
      {/* Ringkasan instruksi aktif — daftar berlabel bernilai ala FM */}
      <div className={`${CL_GLASS} p-3`}>
        <p className={CL_SECTION_LABEL}>
          Instruksi Aktif
        </p>
        <ul className="mt-2 space-y-1 text-sm">
          <li>{formatLabelValue("Mentalitas", mentalityLabel)}</li>
          <li>{formatLabelValue("Formasi", formationName)}</li>
          <li>
            {formatLabelValue(
              "Tempo",
              levelLabel(tactics.tempo, ["Sangat Lambat", "Lambat", "Sedang", "Cepat", "Sangat Cepat"]),
            )}
          </li>
          <li>
            {formatLabelValue(
              "Pressing",
              levelLabel(tactics.pressing, ["Tanpa Pressing", "Rendah", "Sedang", "Tinggi", "Ekstrem"]),
            )}
          </li>
          <li>
            {formatLabelValue(
              "Lebar",
              levelLabel(tactics.width, ["Sangat Sempit", "Sempit", "Sedang", "Lebar", "Sangat Lebar"]),
            )}
          </li>
          <li>
            {formatLabelValue(
              "Umpan",
              levelLabel(tactics.passingDirectness, ["Sangat Pendek", "Pendek", "Campuran", "Langsung", "Sangat Langsung"]),
            )}
          </li>
          <li>
            {formatLabelValue(
              "Garis Bertahan",
              levelLabel(tactics.defensiveLine, ["Sangat Rendah", "Rendah", "Sedang", "Tinggi", "Sangat Tinggi"]),
            )}
          </li>
        </ul>
      </div>

      <div>
        <p className="text-sm font-semibold">Mentalitas</p>
        <div className={`mt-1.5 ${disabled ? "pointer-events-none opacity-40" : ""}`}>
          <GameTabs
            tabs={MENTALITIES.map((m) => ({ id: m.value, label: m.label }))}
            active={tactics.mentality}
            onChange={(id) => onMentality(id as Tactics["mentality"])}
            testId="mentality-tabs"
          />
        </div>
      </div>

      <div>
        <GameSelect
          label="Formasi"
          value={tactics.formation}
          disabled={disabled}
          onChange={onFormation}
          testId="formation-select"
          options={FORMATIONS.map((f) => ({ value: f.id, label: f.name }))}
        />
        <p className="mt-1 text-xs text-[var(--cl-text-2)]">
          Mengubah formasi menghitung ulang posisi dasar pemain di lapangan.
        </p>
      </div>

      <SegmentedRow
        label="Tempo"
        value={tactics.tempo}
        stepLabels={["Sangat Lambat", "Lambat", "Sedang", "Cepat", "Sangat Cepat"]}
        disabled={disabled}
        onChange={onTempo}
        testId="tempo-control"
        hint="Tempo tinggi = sirkulasi bola lebih cepat."
      />
      <SegmentedRow
        label="Pressing"
        value={tactics.pressing}
        stepLabels={["Tanpa Pressing", "Rendah", "Sedang", "Tinggi", "Ekstrem"]}
        disabled={disabled}
        onChange={onPressing}
        testId="pressing-control"
        hint="Pressing tinggi = lebih banyak tekel & intersepsi, stamina lebih boros."
      />
      <SegmentedRow
        label="Lebar permainan"
        value={tactics.width}
        stepLabels={["Sangat Sempit", "Sempit", "Sedang", "Lebar", "Sangat Lebar"]}
        disabled={disabled}
        onChange={onWidth}
        testId="width-control"
        hint="Lebar = tim memanfaatkan sisi lapangan."
      />
      <SegmentedRow
        label="Kelangsungan umpan"
        value={tactics.passingDirectness}
        stepLabels={["Sangat Pendek", "Pendek", "Campuran", "Langsung", "Sangat Langsung"]}
        disabled={disabled}
        onChange={onDirectness}
        testId="directness-control"
        hint="0 = umpan pendek, 1 = umpan langsung/panjang."
      />
      <SegmentedRow
        label="Garis bertahan"
        value={tactics.defensiveLine}
        stepLabels={["Sangat Rendah", "Rendah", "Sedang", "Tinggi", "Sangat Tinggi"]}
        disabled={disabled}
        onChange={onDefensiveLine}
        testId="defensive-line-control"
        hint="Garis tinggi = jebakan offside, risiko ruang di belakang."
      />
    </div>
  );
}
