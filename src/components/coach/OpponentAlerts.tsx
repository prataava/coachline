// COACHLINE — Coach Mode: alert perubahan lawan.
//
// Alert berasal dari Opponent Watch (statistik live, bukan laporan
// engine). Tiap alert membawa saran respons satu klik yang menerapkan
// tweak nyata.
"use client";

import type { OpponentAlert } from "@/lib/coach/opponent-watch";
import "@/components/coach/legacy-glass.css";
import { formatClock } from "@/app/play/types";

interface OpponentAlertsProps {
  alerts: OpponentAlert[];
  onApplySuggestion: (alert: OpponentAlert) => void;
  onDismiss: (kind: OpponentAlert["kind"]) => void;
}

export default function OpponentAlerts({
  alerts,
  onApplySuggestion,
  onDismiss,
}: OpponentAlertsProps) {
  if (alerts.length === 0) return null;
  return (
    <div className="cl-glass-scope space-y-2" data-testid="opponent-alerts">
      {alerts.map((a) => (
        <div
          key={a.kind}
          className="rounded-2xl border border-amber-500/50 bg-amber-900/20 p-3"
          data-testid={`opponent-alert-${a.kind}`}
        >
          <p className="text-sm font-bold text-amber-200">
            {a.title}{" "}
            <span className="font-normal text-amber-100/70">
              ({formatClock(a.clock)})
            </span>
          </p>
          <p className="mt-1 text-sm text-amber-100/80">{a.detail}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onApplySuggestion(a)}
              data-testid={`opponent-suggest-${a.kind}`}
              className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white"
            >
              {a.suggestionLabel} →
            </button>
            <button
              type="button"
              onClick={() => onDismiss(a.kind)}
              className="rounded-xl bg-night-700 px-3 py-1.5 text-xs font-semibold"
            >
              Abaikan
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
