// COACHLINE — Coach Mode: panel pelatih (tab Taktik / Tweak & Shout /
// Susunan). Komposisi tipis — logika perintah tinggal di halaman match
// (pemilik applyCoachCommand), komponen ini hanya merender kontrol.
"use client";

import { useState } from "react";
import "@/components/coach/legacy-glass.css";
import type { Player } from "@/lib/data/types";
import type { PlayerState, Tactics } from "@/lib/engine/live/types";
import TacticsPanel from "./TacticsPanel";
import TweaksShoutsPanel, { type ShoutRecord } from "./TweaksShoutsPanel";
import LineupPanel from "./LineupPanel";
import type { ShoutKind, TweakId } from "@/lib/coach/tweaks";

export interface CoachPanelProps {
  tactics: Tactics;
  formation: string;
  homeName: string;
  /** XI saat ini dalam urutan slot formasi. */
  players: Player[];
  bench: Player[];
  livePlayers: PlayerState[];
  subsUsed: number;
  maxSubs: number;
  activeTweaks: Record<TweakId, boolean>;
  shouts: ShoutRecord[];
  clockSeconds: number;
  disabled?: boolean;
  onMentality: (v: Tactics["mentality"]) => void;
  onTempo: (v: number) => void;
  onPressing: (v: number) => void;
  onWidth: (v: number) => void;
  onDirectness: (v: number) => void;
  onDefensiveLine: (v: number) => void;
  onFormation: (f: string) => void;
  onToggleTweak: (id: TweakId) => void;
  onShout: (kind: ShoutKind) => void;
  onSubstitute: (outId: string, inId: string) => void;
  onInstruction: (tweakId: TweakId, playerName: string) => void;
}

const TABS = [
  { id: "tactics", label: "Taktik" },
  { id: "tweaks", label: "Tweak & Shout" },
  { id: "lineup", label: "Susunan" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function CoachPanel(props: CoachPanelProps) {
  const [tab, setTab] = useState<TabId>("tactics");
  return (
    <div
      className="cl-glass-card cl-glass-scope"
      data-testid="coach-panel"
    >
      <div className="flex gap-2" role="tablist" aria-label="Panel pelatih">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            data-testid={`coach-tab-${t.id}`}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === t.id ? "bg-pitch-600 text-white" : "bg-night-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === "tactics" && (
          <TacticsPanel
            tactics={props.tactics}
            disabled={props.disabled}
            onMentality={props.onMentality}
            onTempo={props.onTempo}
            onPressing={props.onPressing}
            onWidth={props.onWidth}
            onDirectness={props.onDirectness}
            onDefensiveLine={props.onDefensiveLine}
            onFormation={props.onFormation}
          />
        )}
        {tab === "tweaks" && (
          <TweaksShoutsPanel
            activeTweaks={props.activeTweaks}
            onToggleTweak={props.onToggleTweak}
            shouts={props.shouts}
            clockSeconds={props.clockSeconds}
            disabled={props.disabled}
            onShout={props.onShout}
          />
        )}
        {tab === "lineup" && (
          <LineupPanel
            formation={props.formation}
            homeName={props.homeName}
            players={props.players}
            bench={props.bench}
            livePlayers={props.livePlayers}
            subsUsed={props.subsUsed}
            maxSubs={props.maxSubs}
            disabled={props.disabled}
            onSubstitute={props.onSubstitute}
            onInstruction={props.onInstruction}
          />
        )}
      </div>
    </div>
  );
}
