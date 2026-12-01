// COACHLINE — LoadScreen (FM VIDEO REBUILD, Wave B2-G, layar 17).
// Daftar slot karier game + slot save lama sebagai KARTU SLOT (crest klub
// + tanggal save), dua kolom landscape. Save lama dibaca apa adanya —
// tidak dihapus/diubah. Perilaku TIDAK berubah, hanya layout.
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadSaves } from "@/lib/store/career-store";
import { listGameCareerSlots } from "@/lib/game/career-store";
import { ClubCrest } from "@/components/game/identity";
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

export default function LoadScreen({
  onOpenCareerHub,
}: {
  onOpenCareerHub?: () => void;
}) {
  const [slots, setSlots] = useState<SlotCard[]>([]);
  const [gameSlots, setGameSlots] = useState<SlotCard[]>([]);
  useEffect(() => {
    try {
      setSlots(
        loadSaves().map((s) => ({
          slot: s.slot,
          title: s.label || `Slot ${s.slot} — ${s.career.manager.name}`,
          sub: `${s.career.manager.name} · ${s.career.contract.clubId} (save lama)`,
          date: s.savedAt,
          clubName: s.career.contract.clubId,
        })),
      );
      setGameSlots(
        listGameCareerSlots().map((s) => ({
          slot: s.slot,
          title: s.label,
          sub: `${s.managerName} · ${s.clubName ?? "Tanpa Klub"} · ${s.careerType}`,
          date: s.updatedAt,
          clubName: s.clubName ?? "COACHLINE",
        })),
      );
    } catch {
      setSlots([]);
      setGameSlots([]);
    }
  }, []);
  return (
    <div className="cl-settings-root" data-testid="load-screen">
      <div className="cl-settings-shell">
        <p className="cl-settings-eyebrow">COACHLINE</p>
        <h1 className="cl-settings-title">Load Game</h1>
        <p className="cl-settings-sub">
          Lanjutkan karier yang tersimpan di perangkat ini. Pilih kartu slot
          untuk membuka kariernya.
        </p>

        {gameSlots.length === 0 && slots.length === 0 ? (
          <div className="cl-load-empty" style={{ marginTop: 18 }}>
            Belum ada save game. Mulai New Game dulu — save akan muncul di
            sini.
          </div>
        ) : (
          <div className="cl-load-grid">
            <section className="cl-load-col" aria-label="Karier game">
              <h2>Karier Game</h2>
              <p>Karier dari mode game (wizard 13 langkah).</p>
              {gameSlots.length === 0 ? (
                <div className="cl-load-empty">Belum ada karier game.</div>
              ) : (
                <ul className="cl-load-cards">
                  {gameSlots.map((s) => {
                    const colors = crestColors(s.clubName);
                    return (
                      <li key={s.slot}>
                        <button
                          type="button"
                          className="cl-load-card"
                          data-testid={`load-game-slot-${s.slot}`}
                          onClick={() => onOpenCareerHub?.()}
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
                <div className="cl-load-empty">Belum ada save lama.</div>
              ) : (
                <ul className="cl-load-cards">
                  {slots.map((s) => {
                    const colors = crestColors(s.clubName);
                    return (
                      <li key={s.slot}>
                        <Link href="/saves" className="cl-load-card">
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
    </div>
  );
}
