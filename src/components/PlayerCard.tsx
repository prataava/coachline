// COACHLINE — PlayerCard (Impl-3).
// Kartu pemain untuk Database Pemain & Skuad. Klik kartu → profil detail.
// Semua rating/nilai adalah estimasi game dan dilabeli demikian.

"use client";

import Link from "next/link";
import type { Club, PlayerSummary } from "@/lib/data/types";
import PlayerAvatar from "./PlayerAvatar";
import {
  POSITION_LABELS,
  formatAge,
  formatDateId,
  formatEuro,
} from "@/lib/data/player-query";

function overallColor(overall: number): string {
  if (overall >= 75) return "bg-pitch-500 text-night-900";
  if (overall >= 65) return "bg-pitch-700 text-white";
  return "bg-night-600 text-zinc-200";
}

interface PlayerCardProps {
  /** Player lengkap maupun ringkasan (PlayerSummary) — kartu hanya memakai field ringkasan. */
  player: PlayerSummary;
  club?: Club;
  /** Tampilkan kondisi (fitness/moral/sharpness) bila ada. */
  condition?: { fitness: number; morale: number; sharpness: number };
  /** Aksi tambahan di bawah kartu (mis. tombol pasang ke lineup). */
  actions?: React.ReactNode;
}

export default function PlayerCard({ player, club, condition, actions }: PlayerCardProps) {
  const simulated = player.provenance.isSimulated;
  return (
    <article className="rounded-xl border border-night-600 bg-night-800 p-4 transition hover:-translate-y-0.5 hover:border-pitch-500">
      <Link href={`/players/${encodeURIComponent(player.id)}`} className="block">
        <div className="flex items-start gap-3">
          <PlayerAvatar name={player.name} position={player.position} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate text-base font-bold text-white">
                {player.name}
              </h3>
              <span
                className={`shrink-0 rounded-lg px-2 py-1 text-sm font-black tabular-nums ${overallColor(player.overall)}`}
                title="Overall — estimasi game, bukan data resmi"
              >
                {player.overall}
              </span>
            </div>
            <p className="mt-0.5 truncate text-sm text-zinc-300">
              {player.detail} · {POSITION_LABELS[player.position]}
              {player.number !== null ? ` · #${player.number}` : ""}
            </p>
            <p className="truncate text-sm text-zinc-400">
              {club?.name ?? "Tanpa klub"} · {player.nationality || "Kewarganegaraan tidak tersedia"}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {formatAge(player.age)} · Potensi {player.potential} · Nilai{" "}
              {formatEuro(player.marketValue)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Rating, potensi, dan nilai pasar adalah estimasi game.
            </p>
          </div>
        </div>
      </Link>

      {condition && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Kebugaran", condition.fitness],
              ["Moral", condition.morale],
              ["Ketajaman", condition.sharpness],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-lg bg-night-700 px-2 py-1.5">
              <p className="text-[11px] text-zinc-400">{label}</p>
              <p className="text-sm font-bold tabular-nums text-white">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-night-600 pt-2">
        {simulated && (
          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-400">
            SIMULASI — data belum terverifikasi
          </span>
        )}
        <span className="text-[11px] leading-snug text-zinc-500" title={player.provenance.source}>
          Sumber: {player.provenance.source.length > 60
            ? `${player.provenance.source.slice(0, 60)}…`
            : player.provenance.source}{" "}
          · diverifikasi {formatDateId(player.provenance.asOf)}
        </span>
      </div>

      {actions && <div className="mt-3">{actions}</div>}
    </article>
  );
}
