// COACHLINE Phase 3 — Club Hub route (My Club, game shell).
// Membaca klub aktif dari coachline:game:myclub:* (key BARU).
// Tanpa klub aktif → arahkan ke wizard.
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getClubs } from "@/lib/data/loader";
import type { Club } from "@/lib/data/types";
import { loadActiveMyClub, type MyClub } from "@/lib/game/myclub-store";
import ClubHub from "@/components/game/myclub/ClubHub";
import "@/components/game/myclub/myclub.css";

export default function GameMyClubHubPage() {
  const router = useRouter();
  const [club, setClub] = useState<MyClub | null>(null);
  const [checked, setChecked] = useState(false);
  const [leagueClubs, setLeagueClubs] = useState<Club[]>([]);

  useEffect(() => {
    const active = loadActiveMyClub();
    setClub(active);
    setChecked(true);
    if (!active) return;
    let cancelled = false;
    getClubs(active.leagueId)
      .then((list) => {
        if (!cancelled) setLeagueClubs(list);
      })
      .catch(() => {
        if (!cancelled) setLeagueClubs([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChange = useCallback((next: MyClub) => {
    setClub(next);
  }, []);

  const handleDeleted = useCallback(() => {
    setClub(null);
    router.push("/game/myclub");
  }, [router]);

  if (!checked) {
    return (
      <main className="cl-myclub">
        <div className="cl-myclub-shell">
          <p className="text-sm text-[var(--cl-text-2)]">Memuat Club Hub…</p>
        </div>
      </main>
    );
  }

  if (!club) {
    return (
      <main className="cl-myclub">
        <div className="cl-myclub-shell">
          <p className="cl-eyebrow">My Club · Game</p>
          <h1 className="cl-display mt-2 text-4xl">Belum Ada Klub</h1>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Kamu belum membuat klub. Buat klubmu sendiri dulu — nama,
            logo original, kit, stadion, skuad, dan liga.
          </p>
          <Link href="/game/myclub" className="cl-btn-primary mt-5 inline-flex" data-testid="go-create-myclub">
            Buat Klub →
          </Link>
        </div>
      </main>
    );
  }

  return (
    <ClubHub
      club={club}
      leagueClubs={leagueClubs}
      onClubChange={handleChange}
      onDeleted={handleDeleted}
    />
  );
}
