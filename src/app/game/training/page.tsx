// COACHLINE Phase 3 — Layar Training & Practice di dalam shell game
// (CHALLENGE-TRAINING). Wiring ke state machine GameScreen ("training")
// dilakukan di src/components/game/GameScreen.tsx.
import type { Metadata } from "next";
import TrainingScreen from "@/components/game/training/TrainingScreen";
import "@/components/game/training/training.css";

export const metadata: Metadata = {
  title: "Training & Practice — COACHLINE",
  description:
    "Training & Practice COACHLINE: latihan individu/tim/taktik, shooting, free kick, penalti, kiper, dan laga latihan — tiap latihan mengubah atribut pemain lewat training engine.",
};

export default function GameTrainingPage() {
  return <TrainingScreen />;
}
