// COACHLINE — Football Legends Collection (route /legends).
// Alias URL langsung dari /game/legends: komponen yang sama, supaya
// halaman Legends bisa dibuka lewat URL langsung (bukan hanya lewat
// navigasi dalam aplikasi PLAY → Legends). Layar game (fullscreen,
// landscape) — bukan halaman website.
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
