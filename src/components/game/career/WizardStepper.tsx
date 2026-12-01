// COACHLINE Phase 3 — Wizard stepper (Wave B2-B: adapter ke kit GameStepper).
// Semua 13 langkah dirender sebagai chip bernomor yang membungkus (wrap) —
// perbaikan cacat audit: stepper lama terpotong, langkah 9–13 keluar layar.
// Props lama (step/onJump/visited) dipertahankan agar CareerWizardRoute
// tidak berubah; di dalam memakai GameStepper dari shared UI kit.
"use client";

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

export default function WizardStepper({
  step,
  onJump,
  visited,
}: {
  step: number;
  onJump: (s: number) => void;
  visited: number[];
}) {
  return (
    <GameStepper
      steps={WIZARD_STEPS}
      current={step}
      onJump={onJump}
      visited={visited}
      testId="wizard-stepper"
    />
  );
}
