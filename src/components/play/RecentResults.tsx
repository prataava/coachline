// COACHLINE — Play Center: daftar hasil pertandingan terakhir yang
// tersimpan (satu matchId = satu hasil). Dibaca dari localStorage.
"use client";

import { useEffect, useState } from "react";
import { loadMatchResults } from "@/lib/play/match-store";
import type { StoredMatchResult } from "@/app/play/types";

export default function RecentResults() {
  const [results, setResults] = useState<StoredMatchResult[]>([]);

  useEffect(() => {
    setResults(loadMatchResults().slice(0, 5));
  }, []);

  if (results.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold">Hasil Terakhir</h2>
      <ul className="mt-3 space-y-2">
        {results.map((r) => (
          <li
            key={r.matchId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-night-700 bg-night-800 px-4 py-3 text-sm"
          >
            <span>
              <span className="font-bold">{r.homeName}</span> {r.score[0]} –{" "}
              {r.score[1]} <span className="font-bold">{r.awayName}</span>
              <span className="ml-2 text-xs text-zinc-400">
                {r.stadium} · {r.engine === "live" ? "Live" : "Simulasi"} ·{" "}
                {new Date(r.playedAt).toLocaleDateString("id-ID")}
              </span>
            </span>
            <span className="text-xs text-zinc-400">
              {r.source === "career" ? "Career Match" : "Quick Match"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
