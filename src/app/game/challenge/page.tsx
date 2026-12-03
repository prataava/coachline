// COACHLINE Phase 3 — Layar Challenge di dalam shell game
// (CHALLENGE-TRAINING). Wiring ke state machine GameScreen ("challenge")
// dilakukan di src/components/game/GameScreen.tsx.
import type { Metadata } from "next";
import ChallengeScreen from "@/components/game/challenge/ChallengeScreen";
import PhotoBackdrop from "@/components/game/PhotoBackdrop";
import "@/components/game/challenge/challenge.css";
import "@/components/game/photo-screen.css";

export const metadata: Metadata = {
  title: "Challenge — COACHLINE",
  description:
    "Mode Challenge COACHLINE: 8 skenario bisa dimainkan (Avoid Relegation, Injury Crisis, Win the League, Underdog Champion, Financial Crisis, Clean Sheet Streak, Top Scorer Race, Comeback) dengan kondisi awal nyata dari database 2026/27 — tiap pekan disimulasikan match engine.",
};

export default function GameChallengePage() {
  return (
    <div className="cl-photo-screen">
      <PhotoBackdrop
        src="/modes/trophy-team.jpg"
        credit="Foto: Anastasia Shuraeva / Pexels"
      />
      <div className="cl-photo-screen-content">
        <ChallengeScreen />
      </div>
    </div>
  );
}
