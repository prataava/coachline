// COACHLINE Phase 3 — Career Hub route (game shell).
// Membaca career aktif dari coachline:game:career:* (key BARU).
// Tanpa career aktif tapi ada karier legacy (coachline:career) → tawarkan
// migrasi satu klik (F1) — key lama TIDAK dihapus. Tanpa keduanya →
// arahkan ke wizard.
"use client";

import { GameCareerHubRoute } from "@/components/game/career/CareerHubRoute";

export default function GameCareerHubPage() {
  return <GameCareerHubRoute />;
}
