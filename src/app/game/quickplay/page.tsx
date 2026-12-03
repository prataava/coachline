// COACHLINE Phase 3 — Quick Play (shell game). Route Next.js di bawah
// /game — layar yang sama akan dipasang ke screen state machine oleh
// INTEGRATE-A (GameScreen "quickplay" saat ini masih placeholder).
import QuickPlayScreen from "@/components/game/quickplay/QuickPlayScreen";
import PhotoBackdrop from "@/components/game/PhotoBackdrop";
import "@/components/game/photo-screen.css";

export default function GameQuickPlayPage() {
  return (
    <div className="cl-photo-screen">
      <PhotoBackdrop
        src="/modes/free-kick.jpg"
        credit="Foto: Franco Monsalvo / Pexels"
      />
      <div className="cl-photo-screen-content">
        <QuickPlayScreen />
      </div>
    </div>
  );
}
