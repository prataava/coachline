// COACHLINE — PlayerCard (Wave B2-E, FM VIDEO REBUILD).
// Kartu pemain ala FM: avatar + nomor, badge posisi berwarna, pil OVR
// hijau, bar kondisi, nilai + potensi. Klik kartu → profil detail.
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
import { POSITION_BADGE_COLORS } from "@/lib/game/squad-pick";
import { FlagChip } from "@/components/game/identity";
import { nationalityCode } from "@/components/game/identity/nationality";

interface PlayerCardProps {
  player: PlayerSummary;
  club?: Club;
  condition?: { fitness: number; morale: number; sharpness: number };
  actions?: React.ReactNode;
}

export default function PlayerCard({ player, club, condition, actions }: PlayerCardProps) {
  const simulated = player.provenance.isSimulated;
  const badge = POSITION_BADGE_COLORS[player.position];
  const flag = nationalityCode(player.nationality);
  return (
    <article className="rounded-xl border border-night-600 bg-night-800 p-4 transition hover:-translate-y-0.5 hover:border-pitch-500">
      {/* SATU klik di mana pun pada kartu langsung membuka profil:
          dulu hanya blok atas (avatar + nama) yang berupa Link, jadi klik
          pada bar kondisi / footer sumber tidak menavigasi apa-apa dan
          hanya menampilkan bingkai hijau hover — terasa seperti kartu
          "terseleksi". Tidak ada mode pilih/banding di halaman ini, jadi
          seluruh isi kartu kini menjadi Link. `actions` (bila ada)
          sengaja tetap DI LUAR Link supaya tidak ada elemen interaktif
          bersarang di dalam <a>. */}
      <Link
        href={`/players/${encodeURIComponent(player.id)}`}
        className="block"
        aria-label={`Buka profil ${player.name}`}
      >
        <div className="flex items-start gap-3">
          <PlayerAvatar name={player.name} position={player.position} size={56} playerId={player.id} number={player.number ?? undefined} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-2 text-base font-bold leading-snug text-white">
                {player.number !== null ? `#${player.number} ` : ""}{player.name}
              </h3>
              <span
                className="b2-ovr shrink-0"
                data-tier={player.overall >= 75 ? "top" : player.overall >= 65 ? "mid" : "low"}
                title="Overall — estimasi game, bukan data resmi"
              >
                {player.overall}
              </span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="b2-pos" style={{ background: badge.bg, color: badge.fg }}>
                {player.detail}
              </span>
              <span className="text-zinc-300">{POSITION_LABELS[player.position]}</span>
              <span className="text-zinc-500">·</span>
              <span className="inline-flex items-center gap-1 text-zinc-300">
                {flag && <FlagChip code={flag} name={player.nationality} size={16} />}
                {player.nationality || "Kewarganegaraan tidak tersedia"}
              </span>
            </p>
            <p className="truncate text-sm text-zinc-400">
              {club?.name ?? "Tanpa klub"}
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
                <div className="b2-minibar mt-1" style={{ width: "100%" }} data-tone={value >= 70 ? "good" : value >= 45 ? "warn" : "bad"}>
                  <span style={{ width: `${value}%` }} />
                </div>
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
          <span className="min-w-0 text-[11px] leading-snug text-zinc-500" style={{ overflowWrap: "anywhere" }} title={player.provenance.source}>
            Sumber: {player.provenance.source.length > 60
              ? `${player.provenance.source.slice(0, 60)}…`
              : player.provenance.source}{" "}
            · diverifikasi {formatDateId(player.provenance.asOf)}
          </span>
        </div>
      </Link>

      {actions && <div className="mt-3">{actions}</div>}
    </article>
  );
}
