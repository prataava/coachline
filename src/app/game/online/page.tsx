// COACHLINE Phase 3 — Layar Online di dalam shell game (ONLINE-HONEST).
// Rute /game/online. Wiring ke state machine GameScreen ("online" masih
// placeholder milik INTRO-MENU) menunggu INTEGRATE-A.
import type { Metadata } from "next";
import OnlineScreen from "@/components/game/online/OnlineScreen";
import PhotoBackdrop from "@/components/game/PhotoBackdrop";
import "@/components/game/online/online.css";
import "@/components/game/photo-screen.css";

export const metadata: Metadata = {
  title: "Online — COACHLINE",
  description:
    "Mode online COACHLINE: jujur soal server. Draft Arena lokal bisa dimainkan; pertandingan vs pemain nyata Segera Hadir — Butuh Server.",
};

export default function GameOnlinePage() {
  return (
    <div className="cl-photo-screen">
      <PhotoBackdrop
        src="/modes/fans-stadium.jpg"
        credit="Foto: Sami TÜRK / Pexels"
      />
      <div className="cl-photo-screen-content">
        <OnlineScreen />
      </div>
    </div>
  );
}
