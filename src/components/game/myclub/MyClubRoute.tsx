// COACHLINE Phase 3 — My Club wizard route (game shell).
// Bila sudah ada klub aktif (coachline:game:myclub:*), tampilkan
// layar lanjutkan — bukan menimpa klub yang sudah dibuat.
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MyClubWizard from "@/components/game/myclub/MyClubWizard";
import { loadActiveMyClub, type MyClub } from "@/lib/game/myclub-store";
import { ClubCrest } from "@/components/game/identity";
import "@/components/game/myclub/myclub.css";

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Komponen rute yang sama, dipakai juga dari dalam shell game
 *  (GameScreen "myclub", INTEGRATE-A F3) — bukan hanya lewat URL. */
export function GameMyClubRoute() {
  const [active, setActive] = useState<MyClub | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setActive(loadActiveMyClub());
    setChecked(true);
  }, []);

  if (!checked) {
    return (
      <main className="cl-myclub cl-anim-enter">
        <div className="cl-myclub-shell">
          <p className="text-sm text-[var(--cl-text-2)]">Memuat My Club…</p>
        </div>
      </main>
    );
  }

  if (active) {
    const hue = hashString(active.name) % 360;
    return (
      <main className="cl-myclub cl-anim-enter">
        <div className="cl-myclub-shell">
          <p className="cl-eyebrow">My Club · Game</p>
          <h1 className="cl-display mt-2 text-4xl">Klub Aktif</h1>
          <div className="cl-myclub-panel cl-glass mt-6">
            <div className="flex flex-wrap items-center gap-4">
              <ClubCrest
                name={active.name}
                primary={`hsl(${hue} 55% 42%)`}
                secondary="#ffffff"
                size={72}
                testId="active-myclub-crest"
              />
              <div>
                <p className="text-xl font-black">{active.name}</p>
                <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                  {active.leagueName} · {active.stadiumName} · Musim {active.season} ·{" "}
                  {active.points} poin ({active.matchesPlayed} laga)
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/game/myclub/hub" className="cl-btn-primary" data-testid="continue-active-myclub">
                Lanjutkan Klub
              </Link>
              <button
                type="button"
                className="cl-btn-ghost"
                onClick={() => setActive(null)}
              >
                Buat Klub Baru
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return <MyClubWizard />;
}
