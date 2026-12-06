// COACHLINE — Play Center: daftar hasil pertandingan terakhir yang
// tersimpan (satu matchId = satu hasil). Dibaca dari localStorage.
//
// SCOPE: arsip GLOBAL yang diniatkan — 5 hasil terbaru dari semua
// asal (Career / Quick / Classic / Draft) tetap tampil di sini.
// Yang diperbaiki (R3-mixing): tiap hasil DILABELI asalnya, termasuk
// nama klub karier pemiliknya (dari r.careerId), supaya dua karier
// berbeda bisa dibedakan — sebelumnya semua non-career dilabeli
// "Quick Match" (Classic salah label) dan hasil career tanpa nama klub.
"use client";

import { useEffect, useState } from "react";
import "@/components/coach/legacy-glass.css";
import { loadMatchResults } from "@/lib/play/match-store";
import {
  GAME_CAREER_PREFIX,
  loadGameCareer,
} from "@/lib/game/career-store";
import { CAREER_KEY, loadCareer } from "@/lib/store/career-store";
import { getClubs } from "@/lib/data/loader";
import type { StoredMatchResult } from "@/app/play/types";

/** Label asal laga — jangan samakan Classic/Draft dengan Quick. */
function sourceLabel(source: StoredMatchResult["source"]): string {
  switch (source) {
    case "career":
      return "Career Match";
    case "classic":
      return "Classic Match";
    case "draft":
      return "Draft Match";
    default:
      return "Quick Match";
  }
}

export default function RecentResults() {
  const [results, setResults] = useState<StoredMatchResult[]>([]);
  /** careerId → nama klub pemilik karier (untuk label tiap hasil). */
  const [careerNames, setCareerNames] = useState<Map<string, string>>(
    new Map(),
  );

  useEffect(() => {
    const all = loadMatchResults().slice(0, 5);
    setResults(all);
    const ids = [...new Set(all.map((r) => r.careerId).filter(Boolean))] as string[];
    if (ids.length === 0) return;
    // Nama klub karier game dibaca sinkron dari slot-nya.
    const map = new Map<string, string>();
    let needsLegacy = false;
    for (const id of ids) {
      if (id.startsWith(GAME_CAREER_PREFIX)) {
        const slot = Number(id.slice(GAME_CAREER_PREFIX.length));
        const game = Number.isInteger(slot) ? loadGameCareer(slot) : null;
        if (game?.clubName) map.set(id, game.clubName);
      } else if (id === CAREER_KEY) {
        needsLegacy = true;
      }
    }
    if (map.size > 0) setCareerNames(new Map(map));
    // Karier legacy hanya menyimpan clubId — nama klub dicari async.
    if (!needsLegacy) return;
    let cancelled = false;
    (async () => {
      try {
        const legacy = loadCareer();
        if (!legacy) return;
        const clubs = await getClubs();
        const club = clubs.find((c) => c.id === legacy.contract.clubId);
        if (!cancelled && club) {
          setCareerNames((prev) => new Map(prev).set(CAREER_KEY, club.name));
        }
      } catch {
        // Label jatuh ke "Career" tanpa nama klub — bukan data karangan.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (results.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="cl-section-label">Hasil Terakhir</h2>
      <ul className="mt-3 space-y-2">
        {results.map((r) => (
          <li
            key={r.matchId}
            className="cl-glass-card flex flex-wrap items-center justify-between gap-2 text-sm"
          >
            <span>
              <span className="font-bold">{r.homeName}</span> {r.score[0]} –{" "}
              {r.score[1]} <span className="font-bold">{r.awayName}</span>
              <span className="ml-2 text-xs text-zinc-400">
                {r.stadium} · {r.engine === "live" ? "Live" : "Simulasi"} ·{" "}
                {new Date(r.playedAt).toLocaleDateString("id-ID")}
                {r.careerId
                  ? careerNames.get(r.careerId)
                    ? ` · Karier: ${careerNames.get(r.careerId)}`
                    : " · Career"
                  : ""}
              </span>
            </span>
            <span className="text-xs text-zinc-400">
              {sourceLabel(r.source)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
