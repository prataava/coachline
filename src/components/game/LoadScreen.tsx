// COACHLINE — LoadScreen (FM VIDEO REBUILD, Wave B2-G, layar 17).
// Daftar slot karier game + slot save lama sebagai KARTU SLOT (crest klub
// + tanggal save), dua kolom landscape. Save lama dibaca apa adanya —
// tidak dihapus/diubah. Perilaku TIDAK berubah, hanya layout.
//
// Batch 1 ROOT: klik slot karier game MEMANGGIL setActiveGameCareer
// (dulu hanya membuka hub — hub bisa membuka karier yang salah);
// tiap slot game bisa dihapus (konfirmasi dua langkah); slot legacy
// menampilkan NAMA klub (bukan raw ID) dan bisa dimigrasikan satu klik
// dengan dedup (migrasi ulang tidak membuat duplikat); slot rusak
// dilaporkan, bukan disembunyikan sebagai "no save".
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { loadSaves } from "@/lib/store/career-store";
import {
  deleteGameCareer,
  listGameCareerSlots,
  repairGameCareerIndex,
  setActiveGameCareer,
  saveGameCareer,
} from "@/lib/game/career-store";
import {
  findMigratedGame,
  migrateLegacyCareerOnce,
  summarizeLegacyCareer,
} from "@/lib/game/migration";
import { getClub } from "@/lib/data/loader";
import type { CareerState } from "@/lib/data/types";
import { ClubCrest } from "@/components/game/identity";
import { ConfirmDialog } from "@/components/game/ui-kit";
import "./settings.css";

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function crestColors(name: string): { primary: string; secondary: string } {
  const hue = hashString(name) % 360;
  return { primary: `hsl(${hue} 55% 42%)`, secondary: "#ffffff" };
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

interface SlotCard {
  slot: number;
  title: string;
  sub: string;
  date: string;
  clubName: string;
}

interface LegacyCard extends SlotCard {
  career: CareerState;
  alreadyMigrated: boolean;
}

export default function LoadScreen({
  onOpenCareerHub,
}: {
  onOpenCareerHub?: () => void;
}) {
  const [slots, setSlots] = useState<LegacyCard[]>([]);
  const [gameSlots, setGameSlots] = useState<SlotCard[]>([]);
  const [corrupt, setCorrupt] = useState<{ slot: number; reason: string }[]>([]);
  const [deleteSlot, setDeleteSlot] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [migrating, setMigrating] = useState<number | null>(null);

  const refresh = useCallback(() => {
    try {
      // Perbaiki index dulu (buang orphan, laporkan slot rusak).
      const repair = repairGameCareerIndex();
      setCorrupt(repair.corrupt);
      setGameSlots(
        listGameCareerSlots().map((s) => ({
          slot: s.slot,
          title: s.label,
          sub: `${s.managerName} · ${s.clubName ?? "Tanpa Klub"} · ${s.careerType}`,
          date: s.updatedAt,
          clubName: s.clubName ?? "COACHLINE",
        })),
      );
      const legacy = loadSaves().map((s) => {
        const summary = summarizeLegacyCareer(s.career);
        return {
          slot: s.slot,
          title: s.label || `Slot ${s.slot} — ${s.career.manager.name}`,
          sub: `${s.career.manager.name} · ${s.career.contract.clubId} (save lama)`,
          date: s.savedAt,
          clubName: s.career.contract.clubId,
          career: s.career,
          alreadyMigrated:
            findMigratedGame(
              summary.managerName,
              summary.clubId,
              summary.season,
            ) !== null,
        };
      });
      setSlots(legacy);
      // Resolve nama klub legacy async (best-effort) — tampilkan nama,
      // bukan raw ID.
      for (const card of legacy) {
        void getClub(card.career.contract.clubId)
          .then((club) => {
            if (!club) return;
            setSlots((prev) =>
              prev.map((p) =>
                p.slot === card.slot
                  ? {
                      ...p,
                      clubName: club.name,
                      sub: `${p.career.manager.name} · ${club.name} (save lama)`,
                    }
                  : p,
              ),
            );
          })
          .catch(() => undefined);
      }
    } catch {
      setSlots([]);
      setGameSlots([]);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function openGameSlot(slot: number) {
    // Batch 1 ROOT: klik slot HARUS mengaktifkan slot itu dulu.
    setActiveGameCareer(slot);
    onOpenCareerHub?.();
  }

  function handleDelete(slot: number) {
    setDeleteSlot(slot);
  }

  function doDelete(slot: number) {
    deleteGameCareer(slot);
    setDeleteSlot(null);
    setNotice(`Karier game slot ${slot} dihapus.`);
    refresh();
  }

  async function migrateLegacy(card: LegacyCard) {
    setMigrating(card.slot);
    setNotice(null);
    try {
      const summary = summarizeLegacyCareer(card.career);
      // Dedup dulu: bila sudah pernah dimigrasikan, buka hasil lama —
      // jangan buat slot baru (dan jangan pernah menimpa slot yang ada).
      const existing = findMigratedGame(
        summary.managerName,
        summary.clubId,
        summary.season,
      );
      if (existing) {
        setNotice("Karier ini sudah pernah dimigrasikan — dibuka karier hasil migrasi yang sudah ada (tidak dibuat duplikat).");
        setActiveGameCareer(existing.slot);
        onOpenCareerHub?.();
        return;
      }
      const occupied = listGameCareerSlots().map((s) => s.slot);
      const slot = [1, 2, 3, 4, 5].find((n) => !occupied.includes(n));
      if (!slot) {
        setNotice("Semua 5 slot karier game sudah terisi — hapus salah satu dulu.");
        return;
      }
      const res = migrateLegacyCareerOnce(card.career, {
        slot,
        clubName: card.clubName !== card.career.contract.clubId ? card.clubName : undefined,
      });
      if (!res.ok) {
        setNotice(`Migrasi gagal: ${res.error}`);
        return;
      }
      saveGameCareer(res.game);
      setNotice(`Karier lama dimigrasikan ke slot game ${res.game.slot}. Save lama tetap tersimpan.`);
      setActiveGameCareer(res.game.slot);
      onOpenCareerHub?.();
    } catch (err) {
      setNotice(
        `Migrasi gagal: ${err instanceof Error ? err.message : "kesalahan tidak dikenal"}`,
      );
    } finally {
      setMigrating(null);
    }
  }

  return (
    <div className="cl-settings-root cl-anim-enter" data-testid="load-screen">
      <div className="cl-settings-shell">
        <p className="cl-settings-eyebrow">COACHLINE</p>
        <h1 className="cl-settings-title">Load Game</h1>
        <p className="cl-settings-sub">
          Lanjutkan karier yang tersimpan di perangkat ini. Pilih kartu slot
          untuk membuka kariernya.
        </p>

        {corrupt.length > 0 && (
          <div role="alert" className="cl-load-empty" data-testid="load-corrupt-warning">
            {corrupt.map((c) => (
              <p key={c.slot}>Slot {c.slot}: {c.reason} Data slot tidak dihapus — hubungi dukungan bila karier ini penting.</p>
            ))}
          </div>
        )}
        {notice && (
          <p role="status" className="cl-settings-note" data-testid="load-notice">
            {notice}
          </p>
        )}

        {gameSlots.length === 0 && slots.length === 0 ? (
          <div className="cl-load-empty cl-glass" style={{ marginTop: 18 }}>
            Belum ada save game. Mulai New Game dulu — save akan muncul di
            sini.
          </div>
        ) : (
          <div className="cl-load-grid">
            <section className="cl-load-col" aria-label="Karier game">
              <h2>Karier Game</h2>
              <p>Karier dari mode game (wizard 13 langkah).</p>
              {gameSlots.length === 0 ? (
                <div className="cl-load-empty cl-glass">Belum ada karier game.</div>
              ) : (
                <ul className="cl-load-cards">
                  {gameSlots.map((s) => {
                    const colors = crestColors(s.clubName);
                    return (
                      <li key={s.slot}>
                        <div className="cl-load-card-wrap">
                          <button
                            type="button"
                            className="cl-load-card cl-press"
                            data-testid={`load-game-slot-${s.slot}`}
                            onClick={() => openGameSlot(s.slot)}
                          >
                            <ClubCrest
                              name={s.clubName}
                              primary={colors.primary}
                              secondary={colors.secondary}
                              size={44}
                            />
                            <span className="cl-load-card-text">
                              <b>
                                Slot {s.slot} — {s.title}
                              </b>
                              <span>
                                {s.sub} · Terakhir dimainkan {formatDate(s.date)}
                              </span>
                            </span>
                            <span className="cl-load-card-arrow" aria-hidden>
                              →
                            </span>
                          </button>
                          <button
                            type="button"
                            className="cl-btn-ghost"
                            data-testid={`delete-game-slot-${s.slot}`}
                            onClick={() => handleDelete(s.slot)}
                          >
                            Hapus karier
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="cl-load-col" aria-label="Save lama">
              <h2>Save Lama</h2>
              <p>Save dari versi klasik — tetap tersimpan, tidak dihapus.</p>
              {slots.length === 0 ? (
                <div className="cl-load-empty cl-glass">Belum ada save lama.</div>
              ) : (
                <ul className="cl-load-cards">
                  {slots.map((s) => {
                    const colors = crestColors(s.clubName);
                    return (
                      <li key={s.slot}>
                        <div className="cl-load-card-wrap">
                          <Link href="/saves" className="cl-load-card cl-press">
                            <ClubCrest
                              name={s.clubName}
                              primary={colors.primary}
                              secondary={colors.secondary}
                              size={44}
                            />
                            <span className="cl-load-card-text">
                              <b>
                                Slot {s.slot} — {s.title}
                              </b>
                              <span>
                                {s.sub} · Disimpan {formatDate(s.date)}
                              </span>
                            </span>
                            <span className="cl-load-card-arrow" aria-hidden>
                              →
                            </span>
                          </Link>
                          {s.alreadyMigrated ? (
                            <span className="cl-settings-note">Sudah dimigrasikan ke karier game.</span>
                          ) : (
                            <button
                              type="button"
                              className="cl-btn-ghost"
                              data-testid={`migrate-legacy-slot-${s.slot}`}
                              disabled={migrating === s.slot}
                              onClick={() => void migrateLegacy(s)}
                            >
                              {migrating === s.slot ? "Memigrasikan…" : "Migrasikan ke karier game"}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
        <p className="cl-settings-note">
          Save lama tetap tersimpan dan tidak dihapus.
        </p>
      </div>

      {/* Konfirmasi hapus karier game */}
      <ConfirmDialog
        open={deleteSlot !== null}
        onConfirm={() => {
          const target = deleteSlot;
          if (target !== null) doDelete(target);
        }}
        onCancel={() => setDeleteSlot(null)}
        title="Hapus Karier Game?"
        message={
          deleteSlot !== null
            ? `Hapus karier game slot ${deleteSlot}? Tindakan ini tidak bisa dibatalkan.`
            : ""
        }
        testId="delete-game-confirm-dialog"
        confirmTestId="delete-game-confirm"
      />
    </div>
  );
}
