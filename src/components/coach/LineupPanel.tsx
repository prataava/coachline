// COACHLINE — Coach Mode: Starting XI, cadangan, pergantian, instruksi
// individu.
//
// - Pergantian: maks 5, pilih pemain keluar (starter) + masuk (bench),
//   dikirim sebagai CoachCommand substitution — engine langsung menukar
//   pemain di lapangan (stamina dari fitness pemain masuk).
// - Instruksi individu: engine v1 tidak punya perintah per pemain, jadi
//   tiap opsi memetakan ke perintah terdekat yang NYATA dan UI memberi
//   label cakupannya: "Kiper" (gkJoinAttack — hanya memengaruhi kiper)
//   atau "Tim" (tweak tim yang dipicu dari kartu pemain ini).
// - Role per slot dari tactical-engine (defaultRoleForSlot) + stamina
//   live dari MatchState.
"use client";

import { useState } from "react";
import "@/components/coach/legacy-glass.css";
import type { Player } from "@/lib/data/types";
import type { PlayerState } from "@/lib/engine/live/types";
import { defaultRoleForSlot, getFormation, getRole } from "@/lib/engine/tactical-engine";
import type { TweakId } from "@/lib/coach/tweaks";

export interface IndividualInstruction {
  label: string;
  scope: "Kiper" | "Tim";
  tweakId: TweakId;
  /** Detail posisi yang boleh memakai instruksi ini (kosong = semua). */
  details?: string[];
}

export const INDIVIDUAL_INSTRUCTIONS: IndividualInstruction[] = [
  {
    label: "Kiper ikut menyerang",
    scope: "Kiper",
    tweakId: "gk-join-attack",
    details: ["GK"],
  },
  {
    label: "Bermain lebih lebar",
    scope: "Tim",
    tweakId: "wider",
    details: ["LB", "RB", "LWB", "RWB", "LM", "RM", "LW", "RW"],
  },
  {
    label: "Umpan lebih langsung ke depan",
    scope: "Tim",
    tweakId: "direct",
    details: ["ST", "CF", "LW", "RW", "CAM", "LAM", "RAM"],
  },
  {
    label: "Naikkan garis bertahan",
    scope: "Tim",
    tweakId: "line-push",
    details: ["CB", "LCB", "RCB", "LB", "RB", "CDM", "CM", "LCM", "RCM"],
  },
];

interface LineupPanelProps {
  formation: string;
  homeName: string;
  /** XI saat ini dalam urutan slot formasi (berubah setelah pergantian). */
  players: Player[];
  bench: Player[];
  livePlayers: PlayerState[];
  subsUsed: number;
  maxSubs: number;
  disabled?: boolean;
  onSubstitute: (outId: string, inId: string) => void;
  onInstruction: (tweakId: TweakId, playerName: string) => void;
}

export default function LineupPanel({
  formation,
  homeName,
  players,
  bench,
  livePlayers,
  subsUsed,
  maxSubs,
  disabled,
  onSubstitute,
  onInstruction,
}: LineupPanelProps) {
  const [subOutId, setSubOutId] = useState<string | null>(null);
  const [instructionFor, setInstructionFor] = useState<string | null>(null);

  const formationDef = getFormation(formation);
  const slots = formationDef?.slots ?? [];
  const staminaOf = (id: string) =>
    livePlayers.find((p) => p.id === id && p.team === 0)?.stamina;
  const subsLeft = maxSubs - subsUsed;

  return (
    <div className="cl-glass-scope space-y-4" data-testid="lineup-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">
          Starting XI — {homeName} · {formation}
        </h3>
        <span className="rounded-full bg-night-700 px-3 py-1 text-xs font-bold" data-testid="subs-counter">
          Pergantian: {subsUsed}/{maxSubs}
        </span>
      </div>

      <ol className="space-y-1.5">
        {players.map((p) => {
          const idx = players.findIndex((s) => s.id === p.id);
          const slot = slots[idx];
          const role = slot ? getRole(defaultRoleForSlot(slot)) : undefined;
          const stamina = staminaOf(p.id);
          const instructions = INDIVIDUAL_INSTRUCTIONS.filter(
            (ins) => !ins.details || (slot && ins.details.includes(slot.detail)),
          );
          return (
            <li
              key={p.id}
              className="rounded-xl border border-night-600 bg-night-700 px-3 py-2"
              data-testid={`lineup-player-${p.id}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-10 shrink-0 font-mono text-xs text-zinc-400">
                  {slot?.detail ?? p.detail}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{p.name}</span>
                  <span className="block text-xs text-zinc-400">
                    {role ? role.name : p.position}
                    {typeof stamina === "number" ? ` · Stamina ${Math.round(stamina)}` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInstructionFor(instructionFor === p.id ? null : p.id)
                  }
                  disabled={disabled}
                  data-testid={`instruction-toggle-${p.id}`}
                  className="rounded-lg bg-night-600 px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  Instruksi
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSubOutId(subOutId === p.id ? null : p.id)
                  }
                  disabled={disabled || subsLeft <= 0}
                  data-testid={`sub-out-${p.id}`}
                  className="rounded-lg bg-pitch-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Ganti
                </button>
              </div>

              {instructionFor === p.id && (
                <div className="mt-2 space-y-1 border-t border-night-600 pt-2">
                  <p className="text-xs text-zinc-500">
                    Instruksi individu — efek berlaku sesuai label cakupan.
                  </p>
                  {instructions.length === 0 && (
                    <p className="text-xs text-zinc-500">
                      Tidak ada instruksi khusus untuk posisi ini.
                    </p>
                  )}
                  {instructions.map((ins) => (
                    <button
                      key={ins.tweakId}
                      type="button"
                      onClick={() => {
                        onInstruction(ins.tweakId, p.name);
                        setInstructionFor(null);
                      }}
                      data-testid={`instruction-${ins.tweakId}-${p.id}`}
                      className="mr-2 rounded-lg bg-night-600 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {ins.label}{" "}
                      <span className="text-zinc-400">({ins.scope})</span>
                    </button>
                  ))}
                </div>
              )}

              {subOutId === p.id && (
                <div className="mt-2 border-t border-night-600 pt-2">
                  <p className="text-xs text-zinc-400">
                    Ganti {p.name} dengan:
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {bench.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          onSubstitute(p.id, b.id);
                          setSubOutId(null);
                        }}
                        data-testid={`sub-in-${b.id}`}
                        className="rounded-lg bg-pitch-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                      >
                        {b.name} ({b.detail})
                      </button>
                    ))}
                    {bench.length === 0 && (
                      <span className="text-xs text-zinc-500">
                        Tidak ada cadangan tersisa.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div>
        <h4 className="text-sm font-bold">Cadangan</h4>
        {bench.length === 0 ? (
          <p className="mt-1 text-sm text-zinc-500">Semua cadangan sudah masuk.</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {bench.map((b) => (
              <li key={b.id} className="text-sm text-zinc-300">
                {b.name} <span className="text-zinc-500">({b.detail})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
