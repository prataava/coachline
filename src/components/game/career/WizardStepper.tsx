// COACHLINE Phase 3 — Wizard stepper (Wave B2-B: adapter ke kit GameStepper).
// ROMBAK TOTAL (Agen C): pita 3 seksi kaca mengikuti konsep career-glass —
// Kreator Manajer / Pilih Klub / Mulai Karir — di atas stepper 13 langkah.
// Semua 13 langkah dirender sebagai chip bernomor yang membungkus (wrap) —
// perbaikan cacat audit: stepper lama terpotong, langkah 9–13 keluar layar.
// Props lama (step/onJump/visited) dipertahankan agar CareerWizardRoute
// tidak berubah; di dalam memakai GameStepper dari shared UI kit.
"use client";

import React from "react";
import { GameStepper } from "@/components/game/ui-kit";

export const WIZARD_STEPS = [
  "Tipe Karier",
  "Gender / Tim",
  "Negara",
  "Liga",
  "Klub",
  "Dunia Game",
  "Profil Manajer",
  "Gaya Melatih",
  "Kesulitan",
  "Keuangan",
  "Opsi Lain",
  "Ringkasan",
  "Mulai Karier",
] as const;

/**
 * Pemetaan langkah → 3 panel konsep career-glass.
 * Kreator Manajer: gender/tim, profil, gaya. Pilih Klub: negara, liga, klub.
 * Mulai Karir: pilihan mode (Mulai Cepat vs Pengaturan Lanjutan) + dunia
 * game + kesulitan + keuangan + opsi + ringkasan + mulai. UI saja — tidak
 * mengubah urutan atau logika langkah.
 */
export const WIZARD_SECTIONS = [
  { id: "creator", label: "Kreator Manajer", steps: [1, 6, 7] },
  { id: "club", label: "Pilih Klub", steps: [2, 3, 4] },
  { id: "start", label: "Mulai Karir", steps: [0, 5, 8, 9, 10, 11, 12] },
] as const;

export function sectionForStep(
  step: number,
): (typeof WIZARD_SECTIONS)[number] {
  return (
    WIZARD_SECTIONS.find((s) =>
      (s.steps as readonly number[]).includes(step),
    ) ?? WIZARD_SECTIONS[2]
  );
}

export default function WizardStepper({
  step,
  onJump,
  visited,
}: {
  step: number;
  onJump: (s: number) => void;
  visited: number[];
}) {
  const activeSection = sectionForStep(step);
  return (
    <div className="cl-glass cl-wizard-stepper-wrap">
      <div className="cl-wizard-sections" role="group" aria-label="Bagian wizard">
        {WIZARD_SECTIONS.map((s) => {
          const active = s.id === activeSection.id;
          // Lompat hanya ke langkah seksi yang sudah dikunjungi / sudah lewat
          // (aturan yang sama dengan GameStepper — langkah terkunci tidak bisa
          // dilompati).
          const jumpable = (s.steps as readonly number[]).filter(
            (i) => visited.includes(i) || i < step,
          );
          const target = jumpable[0];
          return (
            <button
              key={s.id}
              type="button"
              className="cl-wizard-section-chip cl-press"
              data-active={active}
              disabled={target === undefined}
              data-testid={`wizard-section-${s.id}`}
              onClick={() => {
                if (target !== undefined) onJump(target);
              }}
              aria-current={active ? "true" : undefined}
              aria-label={`Bagian ${s.label}: langkah ${(s.steps as readonly number[]).map((i) => i + 1).join(", ")}`}
            >
              <span className="cl-wizard-section-label">{s.label}</span>
              <span className="cl-wizard-section-steps">
                Langkah{" "}
                {(s.steps as readonly number[]).map((i) => i + 1).join(", ")}
              </span>
            </button>
          );
        })}
      </div>
      <GameStepper
        steps={WIZARD_STEPS}
        current={step}
        onJump={onJump}
        visited={visited}
        testId="wizard-stepper"
      />
    </div>
  );
}
