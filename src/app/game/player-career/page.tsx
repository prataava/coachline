// COACHLINE Phase 3 — Player Career route (game shell).
// Tanpa karier aktif → Player Creator; ada karier aktif → Player Hub.
// State di localStorage key BARU coachline:game:player-career:*.
"use client";

import { GamePlayerCareerRoute } from "@/components/game/player-career/PlayerCareerRoute";

export default function GamePlayerCareerPage() {
  return <GamePlayerCareerRoute />;
}
