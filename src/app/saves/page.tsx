// COACHLINE — Save Game (game-first).
//
// DULU halaman ini hanya membaca slot save LAMA (coachline:saves), sehingga
// Slot 2 tampak kosong padahal karier game Barcelona ada di Slot 2 Load
// Game — karier game hidup di key lain (coachline:game:career:*).
// Sekarang game-first: bagian atas menampilkan slot karier game
// (baca listGameCareerSlots), bagian bawah TETAP menampilkan 5 slot save
// lama apa adanya (Simpan/Muat/Hapus tidak berubah) + tawaran migrasi
// satu klik per slot lama yang belum dimigrasikan. Save lama tidak
// pernah dihapus/diubah oleh halaman ini.
"use client";

import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  deleteSlot,
  loadCareer,
  loadFromSlot,
  loadSaves,
  saveCareer,
  saveToSlot,
} from "@/lib/store/career-store";
import {
  deleteGameCareer,
  listGameCareerSlots,
  repairGameCareerIndex,
  saveGameCareer,
  setActiveGameCareer,
  type GameCareerSlotSummary,
} from "@/lib/game/career-store";
import {
  findMigratedGame,
  migrateLegacyCareerOnce,
  summarizeLegacyCareer,
} from "@/lib/game/migration";
import type { CareerState, SaveSlotData } from "@/lib/data/types";
import { ConfirmDialog } from "@/components/game/ui-kit";

const SLOT_NUMBERS = [1, 2, 3, 4, 5];

function formatSavedAt(savedAt: string): string {
  const d = new Date(savedAt);
  if (Number.isNaN(d.getTime())) return savedAt;
  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SavesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [career, setCareer] = useState<CareerState | null>(null);
  const [slots, setSlots] = useState<(SaveSlotData | null)[]>([null, null, null, null, null]);
  const [message, setMessage] = useState<string | null>(null);
  const [busySlot, setBusySlot] = useState<number | null>(null);
  // --- Karier game (bagian atas, game-first) ---
  const [gameSlots, setGameSlots] = useState<GameCareerSlotSummary[]>([]);
  const [corruptGameSlots, setCorruptGameSlots] = useState<
    { slot: number; reason: string }[]
  >([]);
  const [overwriteSlot, setOverwriteSlot] = useState<{
    slot: number;
    existing: SaveSlotData;
  } | null>(null);
  const [deleteSlotState, setDeleteSlotState] = useState<{
    slot: number;
    existing: SaveSlotData;
  } | null>(null);
  const [deleteGameSlot, setDeleteGameSlot] = useState<number | null>(null);
  const [migratingSlot, setMigratingSlot] = useState<number | null>(null);

  const refresh = () => {
    const saves = loadSaves();
    const bySlot: (SaveSlotData | null)[] = [null, null, null, null, null];
    for (const s of saves ?? []) {
      if (s.slot >= 1 && s.slot <= 5) bySlot[s.slot - 1] = s;
    }
    setSlots(bySlot);
  };

  const refreshGame = () => {
    try {
      const repair = repairGameCareerIndex();
      setCorruptGameSlots(repair.corrupt);
      setGameSlots(listGameCareerSlots());
    } catch {
      setGameSlots([]);
      setCorruptGameSlots([]);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const c = loadCareer();
        setCareer(c ?? null);
        refresh();
        refreshGame();
      } catch {
        setCareer(null);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const latestSavedAt = slots
    .filter((s): s is SaveSlotData => s !== null)
    .map((s) => s.savedAt)
    .sort()
    .pop();

  const handleSave = async (slot: number, existing: SaveSlotData | null) => {
    if (!career) return;
    if (existing) {
      // Timpa slot terisi — konfirmasi lewat ConfirmDialog terpadu
      // (bukan window.confirm: gagal di iframe tanpa allow-modals).
      setOverwriteSlot({ slot, existing });
      return;
    }
    doSave(slot);
  };

  const doSave = async (slot: number) => {
    if (!career) return;
    setBusySlot(slot);
    try {
      const label = `${career.manager.name} · Minggu ${career.week} · ${career.season}`;
      saveToSlot(slot, label, career);
      refresh();
      setMessage(`Karier tersimpan di slot ${slot}.`);
    } finally {
      setBusySlot(null);
    }
  };

  const handleLoad = async (slot: number) => {
    setBusySlot(slot);
    try {
      const loaded = loadFromSlot(slot);
      if (!loaded) {
        setMessage(`Slot ${slot} kosong — tidak ada karier untuk dimuat.`);
        return;
      }
      // Jadikan karier yang dimuat sebagai karier aktif, lalu buka skuad.
      saveCareer(loaded.career);
      setCareer(loaded.career);
      router.push("/squad");
    } finally {
      setBusySlot(null);
    }
  };

  const handleDelete = async (slot: number, existing: SaveSlotData | null) => {
    if (!existing) return;
    setDeleteSlotState({ slot, existing });
  };

  const doDelete = async (slot: number) => {
    setBusySlot(slot);
    try {
      deleteSlot(slot);
      refresh();
      setMessage(`Save di slot ${slot} sudah dihapus.`);
    } finally {
      setBusySlot(null);
    }
  };

  /** Buka slot karier game: aktifkan dulu, lalu buka hub karier. */
  const handleOpenGameSlot = (slot: number) => {
    setActiveGameCareer(slot);
    router.push("/game/career/hub");
  };

  const handleDeleteGame = (slot: number) => {
    setDeleteGameSlot(slot);
  };

  const doDeleteGame = (slot: number) => {
    deleteGameCareer(slot);
    setMessage(`Karier game slot ${slot} dihapus.`);
    refreshGame();
  };

  /** Migrasikan satu slot save lama ke karier game (dedup: bila sudah
   *  pernah dimigrasikan, buka hasil lama — jangan buat duplikat). */
  const handleMigrateLegacy = async (slotData: SaveSlotData) => {
    const summary = summarizeLegacyCareer(slotData.career);
    setMigratingSlot(slotData.slot);
    setMessage(null);
    try {
      const existing = findMigratedGame(
        summary.managerName,
        summary.clubId,
        summary.season,
      );
      if (existing) {
        setMessage(
          "Karier ini sudah pernah dimigrasikan — dibuka karier hasil migrasi yang sudah ada (tidak dibuat duplikat).",
        );
        setActiveGameCareer(existing.slot);
        router.push("/game/career/hub");
        return;
      }
      const occupied = listGameCareerSlots().map((s) => s.slot);
      const target = [1, 2, 3, 4, 5].find((n) => !occupied.includes(n));
      if (!target) {
        setMessage(
          "Semua 5 slot karier game sudah terisi — hapus salah satu dulu.",
        );
        return;
      }
      const res = migrateLegacyCareerOnce(slotData.career, {
        slot: target,
      });
      if (!res.ok) {
        setMessage(`Migrasi gagal: ${res.error}`);
        return;
      }
      saveGameCareer(res.game);
      setMessage(
        `Karier lama dimigrasikan ke slot game ${res.game.slot}. Save lama tetap tersimpan.`,
      );
      refreshGame();
      setActiveGameCareer(res.game.slot);
      router.push("/game/career/hub");
    } catch (err) {
      setMessage(
        `Migrasi gagal: ${err instanceof Error ? err.message : "kesalahan tidak dikenal"}`,
      );
    } finally {
      setMigratingSlot(null);
    }
  };

  if (loading) {
    return (
      <GameLegacyWrapper title="Save Game">
        <main className="cl-legacy-page cl-fade-up mx-auto max-w-4xl px-4 py-10">
          <div className="cl-glass-card p-8 text-center">
            <p className="text-lg font-bold">Memuat slot save…</p>
            <p className="mt-1 text-sm text-[var(--cl-text-2)]">Daftar save kariermu sedang dimuat.</p>
          </div>
        </main>
      </GameLegacyWrapper>
    );
  }

  return (
    <GameLegacyWrapper title="Save Game">
      <main className="cl-legacy-page cl-fade-up mx-auto max-w-4xl px-4 py-8">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-eyebrow">Save Game · 5 Slot</p>
          <h1 className="cl-display mt-2 text-4xl sm:text-[2.75rem]">Save Game</h1>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            Karier game (wizard) dan save lama ditampilkan terpisah — keduanya
            tersimpan di perangkat ini. Autosave terakhir (save lama):{" "}
            <strong className="text-white">
              {latestSavedAt ? formatSavedAt(latestSavedAt) : "belum ada save"}
            </strong>
            .
          </p>
        </div>
      </header>

      {corruptGameSlots.length > 0 && (
        <p className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {corruptGameSlots.map((c) => `Slot game ${c.slot}: ${c.reason} `).join("")}
          Data slot tidak dihapus.
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-xl border border-pitch-500/40 bg-pitch-500/10 px-4 py-3 text-sm text-[var(--cl-pitch-bright)]">
          {message}
        </p>
      )}

      {/* ---- Karier game (utama) ---- */}
      <section className="mt-6" aria-label="Karier game">
        <h2 className="text-xl font-bold">Karier Game</h2>
        <p className="mt-1 text-sm text-[var(--cl-text-2)]">
          Karier dari mode game (wizard 13 langkah) — ini yang dibuka Load
          Game di menu utama. Klik Buka untuk melanjutkan kariernya.
        </p>
        {gameSlots.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-[var(--cl-line)] px-4 py-6 text-center text-sm text-[var(--cl-text-3)]">
            Belum ada karier game. Mulai New Game dulu — karier akan muncul
            di sini.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {gameSlots.map((s) => (
              <article key={s.slot} className="cl-glass-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">Slot {s.slot} — {s.label}</h3>
                    <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                      {s.managerName} · {s.clubName ?? "Tanpa Klub"} ·{" "}
                      {s.careerType}
                    </p>
                    <p className="text-xs text-[var(--cl-text-2)]">
                      Terakhir dimainkan {formatSavedAt(s.updatedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleOpenGameSlot(s.slot)}
                      className="cl-btn-primary"
                    >
                      Buka
                    </button>
                    <button
                      onClick={() => handleDeleteGame(s.slot)}
                      className="rounded-xl border border-red-500/40 px-4 py-2 text-sm font-bold text-red-300 hover:bg-red-500/10"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ---- Save lama (fallback, fungsi lama utuh) ---- */}
      <section className="mt-10" aria-label="Save lama">
        <h2 className="text-xl font-bold">Save Lama</h2>
        <p className="mt-1 text-sm text-[var(--cl-text-2)]">
          Lima slot save dari versi klasik. Tetap berfungsi apa adanya — dan
          tiap slot bisa dimigrasikan satu klik ke karier game bila hanya
          save lama yang ada.
        </p>

        {!career && (
          <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            Belum ada karier aktif — tombol Simpan di bawah nonaktif. Buat pelatih
            dan pilih klub dulu untuk menyimpan karier.
          </p>
        )}
        {career && (
          <p className="cl-glass-card mt-4 px-4 py-3 text-sm text-[var(--cl-text-2)]">
            Karier aktif: <strong className="text-white">{career.manager.name}</strong>{" "}
            · Minggu {career.week} · Musim {career.season}
          </p>
        )}

        <div className="mt-6 space-y-4">
          {SLOT_NUMBERS.map((slot) => {
            const data = slots[slot - 1];
            const busy = busySlot === slot;
            const summary = data ? summarizeLegacyCareer(data.career) : null;
            const migrated = summary
              ? findMigratedGame(
                  summary.managerName,
                  summary.clubId,
                  summary.season,
                ) !== null
              : false;
            return (
              <article key={slot} className="cl-glass-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">Slot {slot}</h3>
                    {data ? (
                      <div className="mt-1 text-sm text-[var(--cl-text-2)]">
                        <p className="font-semibold text-white">{data.label}</p>
                        <p className="text-xs text-[var(--cl-text-2)]">
                          Disimpan {formatSavedAt(data.savedAt)}
                        </p>
                        <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                          Pelatih {data.career.manager.name} · Klub{" "}
                          {data.career.contract.clubId} · Minggu {data.career.week} ·
                          Musim {data.career.season}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-[var(--cl-text-3)]">Slot kosong.</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleSave(slot, data)}
                      disabled={!career || busy}
                      title={
                        !career
                          ? "Belum ada karier aktif untuk disimpan — buat pelatih dulu"
                          : undefined
                      }
                      className="cl-btn-primary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {busy ? "Memproses…" : "Simpan"}
                    </button>
                    <button
                      onClick={() => handleLoad(slot)}
                      disabled={!data || busy}
                      title={!data ? "Slot kosong — tidak ada karier untuk dimuat" : undefined}
                      className="cl-btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Muat
                    </button>
                    <button
                      onClick={() => handleDelete(slot, data)}
                      disabled={!data || busy}
                      title={!data ? "Slot kosong — tidak ada yang dihapus" : undefined}
                      className="rounded-xl border border-red-500/40 px-4 py-2 text-sm font-bold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Hapus
                    </button>
                    {data &&
                      (migrated ? (
                        <span className="self-center text-xs font-semibold text-[var(--cl-pitch-bright)]">
                          Sudah dimigrasikan ke karier game.
                        </span>
                      ) : (
                        <button
                          onClick={() => void handleMigrateLegacy(data)}
                          disabled={migratingSlot === slot}
                          className="rounded-xl border border-pitch-500/50 px-4 py-2 text-sm font-bold text-[var(--cl-pitch-bright)] hover:bg-pitch-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {migratingSlot === slot
                            ? "Memigrasikan…"
                            : "Migrasikan ke karier game"}
                        </button>
                      ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <p className="mt-6 text-xs text-[var(--cl-text-3)]">
        Data karier dan database pemain disimpan terpisah — sinkronisasi database
        pemain tidak menghapus save kariermu.
      </p>
      {!career && gameSlots.length === 0 && (
        <Link
          href="/creator"
          className="cl-btn-primary mt-4"
        >
          Buat Pelatih
        </Link>
      )}

      {/* Konfirmasi terpadu (pengganti window.confirm + klik-dua-kali) */}
      <ConfirmDialog
        open={overwriteSlot !== null}
        onConfirm={() => {
          const target = overwriteSlot;
          setOverwriteSlot(null);
          if (target) void doSave(target.slot);
        }}
        onCancel={() => setOverwriteSlot(null)}
        title={overwriteSlot ? `Timpa Slot ${overwriteSlot.slot}?` : "Timpa Slot?"}
        message={
          overwriteSlot
            ? `Slot ${overwriteSlot.slot} sudah berisi "${overwriteSlot.existing.label}" (${formatSavedAt(overwriteSlot.existing.savedAt)}). Timpa dengan karier aktif saat ini?`
            : ""
        }
        confirmLabel="Ya, timpa"
        tone="default"
        testId="overwrite-confirm"
      />
      <ConfirmDialog
        open={deleteSlotState !== null}
        onConfirm={() => {
          const target = deleteSlotState;
          setDeleteSlotState(null);
          if (target) void doDelete(target.slot);
        }}
        onCancel={() => setDeleteSlotState(null)}
        title={deleteSlotState ? `Hapus Save Slot ${deleteSlotState.slot}?` : "Hapus Save?"}
        message={
          deleteSlotState
            ? `Hapus save di slot ${deleteSlotState.slot} ("${deleteSlotState.existing.label}")? Tindakan ini tidak bisa dibatalkan.`
            : ""
        }
        testId="delete-slot-confirm"
      />
      <ConfirmDialog
        open={deleteGameSlot !== null}
        onConfirm={() => {
          const target = deleteGameSlot;
          setDeleteGameSlot(null);
          if (target !== null) doDeleteGame(target);
        }}
        onCancel={() => setDeleteGameSlot(null)}
        title="Hapus Karier Game?"
        message={
          deleteGameSlot !== null
            ? `Hapus karier game slot ${deleteGameSlot}? Tindakan ini tidak bisa dibatalkan.`
            : ""
        }
        testId="delete-game-confirm"
      />
      </main>
    </GameLegacyWrapper>
  );
}
