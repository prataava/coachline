// COACHLINE Phase 3 — Player Career route (game shell).
// Tanpa karier aktif → Player Creator; ada karier aktif → Player Hub.
// State di localStorage key BARU coachline:game:player-career:*.
"use client";

import { useCallback, useEffect, useState } from "react";
import { getClub, getClubs, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import type { Player, PlayerSummary } from "@/lib/data/types";
import {
  createPlayerCareer,
  deletePlayerCareer,
  hashString,
  listPlayerCareerSlots,
  loadActivePlayerCareer,
  loadPlayerCareer,
  savePlayerCareer,
  seededRandom,
  type ClubOption,
  type PlayerCareer,
  type PlayerCareerDraft,
} from "@/lib/game/player-career-store";
import PlayerCreator from "@/components/game/player-career/PlayerCreator";
import PlayerHub from "@/components/game/player-career/PlayerHub";
import "@/components/game/player-career/player-career.css";

/** Komponen rute yang sama, dipakai juga dari dalam shell game
 *  (GameScreen "player-career", INTEGRATE-A F3) — bukan hanya lewat URL. */
export function GamePlayerCareerRoute() {
  const [career, setCareer] = useState<PlayerCareer | null>(null);
  const [checked, setChecked] = useState(false);
  const [slots, setSlots] = useState<{ slot: number; label: string }[]>([]);
  const [rivals, setRivals] = useState<PlayerSummary[]>([]);
  const [clubs, setClubs] = useState<ClubOption[]>([]);
  const [opponentName, setOpponentName] = useState("lawan berikutnya");
  const [opponentStrength, setOpponentStrength] = useState(60);
  const [opponentClubId, setOpponentClubId] = useState<string | null>(null);
  const [homeSquad, setHomeSquad] = useState<Player[]>([]);
  const [awaySquad, setAwaySquad] = useState<Player[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refreshSlots = useCallback(() => {
    setSlots(
      listPlayerCareerSlots().map((s) => ({ slot: s.slot, label: s.label })),
    );
  }, []);

  useEffect(() => {
    setCareer(loadActivePlayerCareer());
    refreshSlots();
    setChecked(true);
  }, [refreshSlots]);

  // Data pendukung hub: skuad (persaingan posisi), klub liga (lawan +
  // tawaran transfer) — dimuat ulang saat karier berubah klub/minggu.
  useEffect(() => {
    if (!career || !career.clubId) return;
    let cancelled = false;
    (async () => {
      try {
        const [allClubs, leagues, squad] = await Promise.all([
          getClubs(),
          getLeagues(),
          getPlayersByClub(career.clubId as string),
        ]);
        if (cancelled) return;
        const leagueNameById = new Map(leagues.map((l) => [l.id, l.name]));
        const options: ClubOption[] = allClubs.map((c) => ({
          id: c.id,
          name: c.name,
          leagueName: leagueNameById.get(c.leagueId) ?? c.leagueId,
          reputation: c.reputation,
        }));
        setClubs(options);
        setHomeSquad(squad);
        setRivals(
          squad.filter(
            (p) => p.detail === career.detail && p.id !== career.id,
          ),
        );
        // Lawan berikutnya (SIMULASI, deterministik dari klub + minggu).
        const leagueClubs = allClubs.filter(
          (c) => c.leagueId === career.leagueId && c.id !== career.clubId,
        );
        if (leagueClubs.length > 0) {
          const rnd = seededRandom(
            hashString(`${career.clubId}|fixture|${career.season}|${career.week}`),
          );
          const opp = leagueClubs[Math.floor(rnd() * leagueClubs.length)];
          setOpponentName(opp.name);
          setOpponentStrength(Math.round(opp.reputation * 0.9));
          setOpponentClubId(opp.id);
          try {
            const oppSquad = await getPlayersByClub(opp.id);
            if (!cancelled) setAwaySquad(oppSquad);
          } catch {
            if (!cancelled) setAwaySquad([]);
          }
        } else {
          setOpponentClubId(null);
          setAwaySquad([]);
        }
      } catch {
        if (!cancelled) {
          setRivals([]);
          setClubs([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [career?.clubId, career?.leagueId, career?.season, career?.week, career?.detail, career?.id]);

  const persist = useCallback((next: PlayerCareer) => {
    setCareer(next);
    savePlayerCareer(next);
    refreshSlots();
  }, [refreshSlots]);

  const handleStart = useCallback(
    async (draft: PlayerCareerDraft, slot: number) => {
      try {
        const club = draft.clubId ? await getClub(draft.clubId) : undefined;
        if (!club) {
          setError("Klub tidak ditemukan di database. Pilih klub lain.");
          return;
        }
        const created = createPlayerCareer(draft, {
          slot,
          clubReputation: club.reputation,
          clubFacilities: club.facilities,
        });
        setError(null);
        persist(created);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal membuat karier.");
      }
    },
    [persist],
  );

  const handleLoadSlot = useCallback(
    (slot: number) => {
      const loaded = loadPlayerCareer(slot);
      if (loaded) {
        setCareer(loaded);
        savePlayerCareer(loaded);
        setError(null);
      }
    },
    [],
  );

  const handleDelete = useCallback(() => {
    if (!career) return;
    deletePlayerCareer(career.slot);
    setCareer(null);
    refreshSlots();
  }, [career, refreshSlots]);

  if (!checked) {
    return (
      <main className="cl-pc cl-anim-enter">
        <div className="cl-pc-shell">
          <p className="cl-pc-muted">Memuat Player Career…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="cl-pc cl-anim-enter">
      {error && (
        <div className="cl-pc-shell">
          <div className="cl-pc-error" role="alert">{error}</div>
        </div>
      )}
      {career ? (
        <PlayerHub
          career={career}
          rivals={rivals}
          opponentName={opponentName}
          opponentStrength={opponentStrength}
          opponentClubId={opponentClubId}
          homeSquad={homeSquad}
          awaySquad={awaySquad}
          clubs={clubs}
          onUpdate={persist}
          onDelete={handleDelete}
        />
      ) : (
        <PlayerCreator
          onStart={handleStart}
          existingSlots={slots}
          onLoadSlot={handleLoadSlot}
        />
      )}
    </main>
  );
}
