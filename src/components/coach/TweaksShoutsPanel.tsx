// COACHLINE — Coach Mode: Tactical Tweaks + Team Shouts.
//
// Tweaks: tetap aktif sampai dimatikan, tanpa batas jumlah (aturan FM27).
// Setiap toggle mengirim CoachCommand ke engine; tombol "Tukar winger"
// dinonaktifkan karena engine v1 tidak mendukungnya (lihat tweaks.ts).
// Shouts: efek 5 menit sim; feedback dihitung dari delta statistik nyata
// 5 menit setelah shout (lihat shout-feedback.ts).
"use client";

import { SHOUTS, TACTICAL_TWEAKS } from "@/lib/coach/tweaks";
import "@/components/coach/legacy-glass.css";
import type { ShoutKind, TweakId } from "@/lib/coach/tweaks";
import type { ShoutFeedback } from "@/lib/coach/shout-feedback";
import { formatClock } from "@/app/play/types";

export interface ShoutRecord {
  kind: ShoutKind;
  atClock: number;
  /** Detik sim saat efek berakhir. */
  untilClock: number;
  feedback?: ShoutFeedback;
}

interface TweaksShoutsPanelProps {
  activeTweaks: Record<TweakId, boolean>;
  onToggleTweak: (id: TweakId) => void;
  shouts: ShoutRecord[];
  clockSeconds: number;
  disabled?: boolean;
  onShout: (kind: ShoutKind) => void;
}

export default function TweaksShoutsPanel({
  activeTweaks,
  onToggleTweak,
  shouts,
  clockSeconds,
  disabled,
  onShout,
}: TweaksShoutsPanelProps) {
  const activeShout = [...shouts]
    .reverse()
    .find((s) => clockSeconds < s.untilClock && !s.feedback);
  return (
    <div className="cl-glass-scope space-y-5" data-testid="tweaks-shouts-panel">
      <section>
        <h3 className="font-bold">Tactical Tweaks</h3>
        <p className="text-xs text-zinc-500">
          Tetap aktif sampai dimatikan — tanpa batas jumlah. Mengubah simulasi
          secara langsung.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {TACTICAL_TWEAKS.map((t) => {
            const active = !!activeTweaks[t.id];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onToggleTweak(t.id)}
                disabled={disabled || !t.supported}
                aria-pressed={active}
                data-testid={`tweak-${t.id}`}
                title={t.supported ? t.description : t.unsupportedReason}
                className={`rounded-xl border px-3 py-2.5 text-left disabled:opacity-50 ${
                  active
                    ? "border-pitch-500 bg-pitch-600/20"
                    : "border-night-600 bg-night-700"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{t.label}</span>
                  <span
                    className={`text-xs font-bold ${active ? "text-emerald-300" : "text-zinc-500"}`}
                  >
                    {t.supported ? (active ? "AKTIF" : "Mati") : "Belum didukung"}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs text-zinc-400">
                  {t.supported ? t.description : t.unsupportedReason}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="font-bold">Team Shouts</h3>
        <p className="text-xs text-zinc-500">
          Arahan emosional ke tim — memengaruhi mental state, bukan formasi.
          Efek 5 menit pertandingan.
        </p>
        {activeShout && (
          <p className="mt-2 rounded-xl bg-pitch-600/20 px-3 py-2 text-sm" data-testid="active-shout">
            Shout aktif:{" "}
            <strong>
              {SHOUTS.find((s) => s.kind === activeShout.kind)?.label}
            </strong>{" "}
            · tersisa {formatClock(Math.max(0, activeShout.untilClock - clockSeconds))}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {SHOUTS.map((s) => (
            <button
              key={s.kind}
              type="button"
              onClick={() => onShout(s.kind)}
              disabled={disabled}
              data-testid={`shout-${s.kind}`}
              title={`${s.description} ${s.effect}`}
              className="rounded-xl bg-night-700 px-4 py-2.5 text-sm font-semibold hover:bg-night-600 disabled:opacity-40"
            >
              {s.label}
            </button>
          ))}
        </div>
        <ul className="mt-2 space-y-1 text-xs text-zinc-400">
          {SHOUTS.map((s) => (
            <li key={s.kind}>
              <strong className="text-zinc-300">{s.label}:</strong> {s.description} {s.effect}
            </li>
          ))}
        </ul>

        {shouts.some((s) => s.feedback) && (
          <div className="mt-3 space-y-2">
            <h4 className="text-sm font-bold">Respons tim</h4>
            {[...shouts]
              .filter((s) => s.feedback)
              .reverse()
              .map((s, i) => (
                <div
                  key={`${s.kind}-${s.atClock}-${i}`}
                  className="rounded-xl border border-night-600 bg-night-700 px-3 py-2 text-sm"
                  data-testid="shout-feedback"
                >
                  <p>
                    <strong>
                      {SHOUTS.find((x) => x.kind === s.kind)?.label}
                    </strong>{" "}
                    ({formatClock(s.atClock)}):{" "}
                    <span
                      className={
                        s.feedback!.verdict === "positif"
                          ? "text-emerald-300"
                          : s.feedback!.verdict === "negatif"
                            ? "text-red-300"
                            : "text-zinc-300"
                      }
                    >
                      {s.feedback!.text}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {s.feedback!.details.join(" · ")}
                  </p>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
