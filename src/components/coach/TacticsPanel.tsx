// COACHLINE — Coach Mode: panel taktik.
//
// Setiap kontrol mengirim CoachCommand NYATA ke engine live (bukan label):
// mentality / tempo / pressing / formation = perintah langsung; width /
// passing directness / defensive line = tweak. Nilai yang ditampilkan
// adalah cermin lokal (MatchState tidak mengekspos taktik), diinisialisasi
// dari config.tactics dan diperbarui tiap perintah terkirim.
"use client";

import { FORMATIONS } from "@/lib/engine/tactical-engine";
import type { Tactics } from "@/lib/engine/live/types";
import { MENTALITIES } from "@/lib/coach/tweaks";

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
}

function SliderRow({
  label,
  value,
  disabled,
  onChange,
  testId,
  hint,
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (v: number) => void;
  testId: string;
  hint: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={testId} className="text-sm font-semibold">
          {label}
        </label>
        <span className="text-sm font-bold tabular-nums">
          {Math.round(value * 100)}%
        </span>
      </div>
      <input
        id={testId}
        data-testid={testId}
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-emerald-500"
      />
      <p className="text-xs text-zinc-500">{hint}</p>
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
}: TacticsPanelProps) {
  return (
    <div className="space-y-4" data-testid="tactics-panel">
      <div>
        <p className="text-sm font-semibold">Mentalitas</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {MENTALITIES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => onMentality(m.value)}
              disabled={disabled}
              aria-pressed={tactics.mentality === m.value}
              data-testid={`mentality-${m.value}`}
              className={`rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-40 ${
                tactics.mentality === m.value
                  ? "bg-pitch-600 text-white"
                  : "bg-night-700"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold">Formasi</p>
        <select
          value={tactics.formation}
          disabled={disabled}
          onChange={(e) => onFormation(e.target.value)}
          data-testid="formation-select"
          className="mt-1 w-full rounded-xl border border-night-600 bg-night-700 px-3 py-2 text-sm font-semibold"
        >
          {FORMATIONS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id} — {f.name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-zinc-500">
          Mengubah formasi menghitung ulang posisi dasar pemain di lapangan.
        </p>
      </div>

      <SliderRow
        label="Tempo"
        value={tactics.tempo}
        disabled={disabled}
        onChange={onTempo}
        testId="tempo-slider"
        hint="Tempo tinggi = sirkulasi bola lebih cepat."
      />
      <SliderRow
        label="Pressing"
        value={tactics.pressing}
        disabled={disabled}
        onChange={onPressing}
        testId="pressing-slider"
        hint="Pressing tinggi = lebih banyak tekel & intersepsi, stamina lebih boros."
      />
      <SliderRow
        label="Lebar permainan"
        value={tactics.width}
        disabled={disabled}
        onChange={onWidth}
        testId="width-slider"
        hint="Lebar = tim memanfaatkan sisi lapangan."
      />
      <SliderRow
        label="Kelangsungan umpan"
        value={tactics.passingDirectness}
        disabled={disabled}
        onChange={onDirectness}
        testId="directness-slider"
        hint="0 = umpan pendek, 1 = umpan langsung/panjang."
      />
      <SliderRow
        label="Garis bertahan"
        value={tactics.defensiveLine}
        disabled={disabled}
        onChange={onDefensiveLine}
        testId="defensive-line-slider"
        hint="Garis tinggi = jebakan offside, risiko ruang di belakang."
      />
    </div>
  );
}
