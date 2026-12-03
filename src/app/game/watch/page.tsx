// COACHLINE Phase 3 — Watch Match (shell game). Route Next.js di bawah
// /game — layar yang sama akan dipasang ke screen state machine oleh
// INTEGRATE-A (GameScreen "watch" saat ini masih placeholder).
// Latar foto (Sisa Visual Ronde 2, 3 Des 2026): sama seperti shell
// GameScreen case "watch" — /modes/stadium-night-crowd.jpg. Tanpa
// pembungkus ini + aturan .wt-wrap transparan di photo-screen.css,
// gradasi opaque .wt-wrap menutupi foto sepenuhnya.
import WatchScreen from "@/components/game/watch/WatchScreen";
import PhotoBackdrop from "@/components/game/PhotoBackdrop";
import "@/components/game/photo-screen.css";

export default function GameWatchPage() {
  return (
    <div className="cl-photo-screen">
      <PhotoBackdrop
        src="/modes/stadium-night-crowd.jpg"
        credit="Foto: Pexels"
      />
      <div className="cl-photo-screen-content">
        <WatchScreen />
      </div>
    </div>
  );
}
