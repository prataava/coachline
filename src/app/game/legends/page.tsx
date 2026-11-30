// COACHLINE — Football Legends Collection (route /game/legends).
// Layar game (fullscreen, landscape) — bukan halaman website.
import { HISTORICAL_SQUADS, LEGENDS } from "@/lib/data/legends";
import LegendsCollection from "@/components/game/legends/LegendsCollection";

export default function LegendsPage() {
  return <LegendsCollection legends={LEGENDS} squads={HISTORICAL_SQUADS} />;
}
