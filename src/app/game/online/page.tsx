// COACHLINE Phase 3 — Layar Online di dalam shell game (ONLINE-HONEST).
// Rute /game/online. Wiring ke state machine GameScreen ("online" masih
// placeholder milik INTRO-MENU) menunggu INTEGRATE-A.
import type { Metadata } from "next";
import OnlineScreen from "@/components/game/online/OnlineScreen";
import "@/components/game/online/online.css";

export const metadata: Metadata = {
  title: "Online — COACHLINE",
  description:
    "Mode online COACHLINE: jujur soal server. Draft Arena lokal bisa dimainkan; pertandingan vs pemain nyata Segera Hadir — Butuh Server.",
};

export default function GameOnlinePage() {
  return <OnlineScreen />;
}
