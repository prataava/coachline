// COACHLINE Phase 3 — Wizard stepper game-style (Manager Career).
"use client";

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
    <div>
      <div
        className="cl-career-bar"
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={WIZARD_STEPS.length}
        aria-label={`Langkah ${step + 1} dari ${WIZARD_STEPS.length}`}
      >
        <span style={{ width: `${((step + 1) / WIZARD_STEPS.length) * 100}%` }} />
      </div>
      <ol className="cl-career-stepper" aria-label="Langkah wizard karier">
        {WIZARD_STEPS.map((label, i) => {
          const done = i < step;
          const active = i === step;
          const canJump = visited.includes(i) || done;
          return (
            <li key={label}>
              <button
                type="button"
                className="cl-career-step"
                data-active={active}
                data-done={done}
                disabled={!canJump}
                onClick={() => onJump(i)}
                aria-current={active ? "step" : undefined}
              >
                <span className="num">{done ? "✓" : i + 1}</span>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
