// COACHLINE Phase 3 — Panel migrasi karier legacy (F1).
// Satu klik: baca coachline:career → salin + validasi ke format game baru
// (coachline:game:career:*) di slot kosong pertama. Key lama TIDAK
// dihapus — pengguna tetap bisa kembali ke karier lamanya lewat /career.
"use client";

import { useState } from "react";
import Link from "next/link";
import { getClub, getLeagues } from "@/lib/data/loader";
import type { CareerState } from "@/lib/data/types";
import {
  listGameCareerSlots,
  saveGameCareer,
  type CareerGame,
} from "@/lib/game/career-store";
import {
  migrateLegacyCareerOnce,
  summarizeLegacyCareer,
} from "@/lib/game/migration";

export default function LegacyMigrationPanel({
  legacy,
  onMigrated,
}: {
  legacy: CareerState;
  onMigrated: (game: CareerGame) => void;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const summary = summarizeLegacyCareer(legacy);

  async function migrate() {
    setWorking(true);
    setError(null);
    try {
      const occupied = listGameCareerSlots().map((s) => s.slot);
      const slot = [1, 2, 3, 4, 5].find((n) => !occupied.includes(n));
      if (!slot) {
        setError(
          "Semua 5 slot karier game sudah terisi. Hapus salah satu karier game dulu, atau lanjutkan karier lamamu lewat /career.",
        );
        return;
      }
      const club = await getClub(legacy.contract.clubId).catch(() => undefined);
      let leagueName: string | undefined;
      if (club) {
        const leagues = await getLeagues().catch(() => []);
        leagueName =
          leagues.find((l) => l.id === club.leagueId)?.name ?? club.leagueId;
      }
      // Dedup (Batch 1): bila karier legacy ini SUDAH pernah
      // dimigrasikan, kembalikan game yang sudah ada — JANGAN buat slot
      // baru dan JANGAN simpan ulang (migrasi ulang aman diulang).
      const res = migrateLegacyCareerOnce(legacy, {
        slot,
        clubName: club?.name,
        leagueId: club?.leagueId,
        leagueName,
        clubReputation: club?.reputation,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (!res.alreadyMigrated) {
        saveGameCareer(res.game);
      }
      onMigrated(res.game);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Migrasi gagal.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="cl-career-panel" data-testid="legacy-migration-panel">
      <p className="cl-eyebrow">Manager Career · Game</p>
      <h1 className="cl-display mt-2 text-3xl">Karier Lama Ditemukan</h1>
      <p className="mt-2 text-sm text-[var(--cl-text-2)]">
        Kamu punya karier dari Phase 1–2 yang belum ada di shell game baru.
        Migrasikan satu klik ke format game baru — manajer, klub, minggu
        berjalan, dan klasemen parsial ikut disalin.
      </p>
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex justify-between">
          <dt className="text-[var(--cl-text-2)]">Manajer</dt>
          <dd className="font-bold" data-testid="migration-manager-name">
            {summary.managerName}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--cl-text-2)]">Klub (ID)</dt>
          <dd className="font-bold" data-testid="migration-club-id">
            {summary.clubId}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--cl-text-2)]">Musim</dt>
          <dd className="font-bold">{summary.season}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--cl-text-2)]">Minggu berjalan</dt>
          <dd className="font-bold">{summary.week}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--cl-text-2)]">Laga sudah settlement</dt>
          <dd className="font-bold">{summary.settledMatches}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--cl-text-2)]">Kepercayaan dewan</dt>
          <dd className="font-bold">
            {summary.boardConfidence ?? "—"}/100
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-[var(--cl-text-3)]">
        Key lama <code>coachline:career</code> TIDAK dihapus — migrasi hanya
        menyalin. Karier lamamu tetap bisa dibuka lewat rute Phase 1–2.
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-sm font-bold text-red-300" data-testid="migration-error">
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          className="cl-btn-primary"
          onClick={() => void migrate()}
          disabled={working}
          data-testid="migrate-legacy-career"
        >
          {working ? "Memigrasikan…" : "Migrasikan ke Format Baru (1 klik)"}
        </button>
        <Link href="/career" className="cl-btn-ghost">
          Buka Karier Lama (/career)
        </Link>
      </div>
    </div>
  );
}
