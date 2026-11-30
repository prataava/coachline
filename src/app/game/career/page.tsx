// COACHLINE Phase 3 — Manager Career wizard (13 langkah, game-first).
// Alur FM27 Mobile §F spec: 1 Tipe Karier → 2 Gender/Tim → 3 Negara →
// 4 Liga → 5 Klub → 6 Dunia Game → 7 Profil Manajer → 8 Gaya Melatih →
// 9 Kesulitan → 10 Keuangan → 11 Opsi Lain → 12 Ringkasan → 13 Mulai.
// Tipe yang datanya belum ada (Women's, International) ditampilkan JUJUR
// dan memblokir lanjut — tidak ada karier rusak.
"use client";

import { useRouter } from "next/navigation";
import { GameCareerWizard } from "@/components/game/career/CareerWizardRoute";

/** Rute /game/career — wizard dengan navigasi URL biasa. */
export default function GameCareerPage() {
  const router = useRouter();
  return (
    <GameCareerWizard onStarted={() => router.push("/game/career/hub")} />
  );
}
