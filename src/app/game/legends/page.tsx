// COACHLINE — Football Legends Collection (route /game/legends).
// Layar game (fullscreen, landscape) — bukan halaman website.
import "@/components/coach/legacy-glass.css";
import { HISTORICAL_SQUADS, LEGENDS } from "@/lib/data/legends";
import LegendsCollection from "@/components/game/legends/LegendsCollection";

export default function LegendsPage() {
  return (
    <div className="cl-legacy-page">
      <LegendsCollection legends={LEGENDS} squads={HISTORICAL_SQUADS} />
    </div>
  );
}
