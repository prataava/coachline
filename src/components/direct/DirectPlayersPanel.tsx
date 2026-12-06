// COACHLINE — Direct Play: tab Pemain (Rombak Total, Agen M).
//
// Daftar pemain kedua tim dari skuad nyata + stamina live dari
// MatchState engine. Pemain yang tidak ditemukan di state (belum
// masuk / sudah keluar) menampilkan stamina "—" — bukan angka karangan.
"use client";

import type { MatchState } from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";
import {
  CL_GLASS_CARD,
  CL_SECTION_LABEL,
  glassCardStyle,
  sectionLabelStyle,
} from "@/components/matchday/glass";

function TeamList({
  name,
  xi,
  bench,
  state,
  testId,
}: {
  name: string;
  xi: Player[];
  bench: Player[];
  state: MatchState | null;
  testId: string;
}) {
  const staminaOf = (id: string) =>
    state?.players.find((p) => p.id === id)?.stamina;
  return (
    <div
      className={`${CL_GLASS_CARD} p-4`}
      style={glassCardStyle}
      data-testid={testId}
    >
      <p className={CL_SECTION_LABEL} style={sectionLabelStyle}>
        {name}
      </p>
      <ul className="mt-2 space-y-1">
        {xi.map((p) => {
          const stamina = staminaOf(p.id);
          const onField = state?.players.some((q) => q.id === p.id) ?? false;
          return (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className="min-w-0 truncate">
                <span className="font-semibold text-white">{p.name}</span>{" "}
                <span className="text-zinc-500">({p.detail})</span>
              </span>
              <span className="shrink-0 tabular-nums text-zinc-400">
                {!state
                  ? "—"
                  : onField
                    ? typeof stamina === "number"
                      ? `Stamina ${Math.round(stamina)}`
                      : "—"
                    : "Keluar"}
              </span>
            </li>
          );
        })}
      </ul>
      {bench.length > 0 && (
        <p className="mt-2 text-xs text-zinc-500">
          Cadangan: {bench.map((p) => p.name).join(", ")}
        </p>
      )}
    </div>
  );
}

export default function DirectPlayersPanel({
  state,
  homeName,
  awayName,
  homeXi,
  homeBench,
  awayXi,
  awayBench,
}: {
  state: MatchState | null;
  homeName: string;
  awayName: string;
  homeXi: Player[];
  homeBench: Player[];
  awayXi: Player[];
  awayBench: Player[];
}) {
  return (
    <div className="space-y-3" data-testid="direct-players-panel">
      <TeamList
        name={homeName}
        xi={homeXi}
        bench={homeBench}
        state={state}
        testId="direct-players-home"
      />
      <TeamList
        name={awayName}
        xi={awayXi}
        bench={awayBench}
        state={state}
        testId="direct-players-away"
      />
      {!state && (
        <p className="text-sm text-zinc-400">
          Menunggu match engine — stamina tampil begitu laga dimulai.
        </p>
      )}
    </div>
  );
}
