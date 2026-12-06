// COACHLINE — ProfileScreen (FM VIDEO REBUILD, Wave B2-G, layar 17).
// Profil manajer sebagai layar game sungguhan (bukan kolom placeholder):
// identitas manajer + klub, reputasi, statistik karier, dan area trofi.
// Data dibaca dari karier aktif yang benar-benar ada di perangkat ini.
// Bila belum ada karier, tiap seksi menampilkan keadaan kosong yang jujur
// — riwayat lengkap & trofi mengikuti hub karier (spec-only, dilabeli).
"use client";

import { useEffect, useState } from "react";
import { loadActiveGameCareer } from "@/lib/game/career-store";
import { loadActivePlayerCareer } from "@/lib/game/player-career-store";
import { loadActiveMyClub } from "@/lib/game/myclub-store";
import { loadMatchResults } from "@/lib/play/match-store";
import { ClubCrest } from "@/components/game/identity";
import { RCheck } from "./r-icons";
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

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ProfileScreen() {
  const [career, setCareer] = useState<ReturnType<typeof loadActiveGameCareer>>(null);
  const [playerCareer, setPlayerCareer] = useState<ReturnType<typeof loadActivePlayerCareer>>(null);
  const [myClub, setMyClub] = useState<ReturnType<typeof loadActiveMyClub>>(null);
  const [matchCount, setMatchCount] = useState(0);

  useEffect(() => {
    try {
      setCareer(loadActiveGameCareer());
    } catch {
      setCareer(null);
    }
    try {
      setPlayerCareer(loadActivePlayerCareer());
    } catch {
      setPlayerCareer(null);
    }
    try {
      setMyClub(loadActiveMyClub());
    } catch {
      setMyClub(null);
    }
    try {
      setMatchCount(loadMatchResults().length);
    } catch {
      setMatchCount(0);
    }
  }, []);

  const managerName = career?.manager.name ?? playerCareer?.name ?? myClub?.manager.name ?? null;
  const clubName = career?.clubName ?? playerCareer?.clubName ?? myClub?.name ?? null;
  const reputation =
    (career?.manager as { reputation?: number } | undefined)?.reputation ?? null;
  const objectivesDone = career ? career.objectives.filter((o) => o.done).length : 0;
  const results = career?.results ?? [];
  const myGoals = (r: (typeof results)[number]) =>
    r.homeClubId === career?.clubId ? r.homeGoals : r.awayGoals;
  const oppGoals = (r: (typeof results)[number]) =>
    r.homeClubId === career?.clubId ? r.awayGoals : r.homeGoals;
  const wins = results.filter((r) => myGoals(r) > oppGoals(r)).length;
  const draws = results.filter((r) => myGoals(r) === oppGoals(r)).length;
  const losses = results.filter((r) => myGoals(r) < oppGoals(r)).length;
  const colors = crestColors(clubName ?? "COACHLINE");

  return (
    <div className="cl-settings-root cl-anim-enter" data-testid="profile-screen">
      <div className="cl-settings-shell">
        <p className="cl-settings-eyebrow">COACHLINE</p>
        <h1 className="cl-settings-title">Profil</h1>
        <p className="cl-settings-sub">
          Profil manajer — identitas, reputasi, statistik karier, dan trofi.
        </p>

        <div className="cl-profile-grid">
          <section className="cl-settings-panel cl-glass" aria-label="Identitas manajer">
            <div className="cl-profile-identity">
              {clubName ? (
                <ClubCrest
                  name={clubName}
                  primary={colors.primary}
                  secondary={colors.secondary}
                  size={72}
                  testId="profile-club-crest"
                />
              ) : (
                <span className="cl-profile-avatar" aria-hidden>
                  {managerName ? initials(managerName) : "?"}
                </span>
              )}
              <div>
                <h2 data-testid="profile-manager-name">
                  {managerName ?? "Belum ada manajer"}
                </h2>
                <p>
                  {clubName
                    ? `${clubName}${career?.leagueName ? ` · ${career.leagueName}` : ""}${career?.season ? ` · Musim ${career.season}` : ""}`
                    : "Belum ada karier aktif di perangkat ini."}
                </p>
                <div className="cl-profile-badges">
                  <span className="cl-profile-badge">
                    Reputasi: {reputation !== null ? `${reputation}/100` : "—"}
                  </span>
                  <span className="cl-profile-badge">
                    Kepercayaan dewan: {career ? `${career.boardConfidence}/100` : "—"}
                  </span>
                  <span className="cl-profile-badge">
                    Kepercayaan suporter: {career ? `${career.supporterConfidence}/100` : "—"}
                  </span>
                  <span className="cl-profile-badge">
                    Moral skuad: {career ? `${career.squadMorale}/100` : "—"}
                  </span>
                </div>
              </div>
            </div>

            <div className="cl-profile-stats">
              <div className="cl-profile-stat">
                <b data-testid="profile-matches">{career?.matchesPlayed ?? matchCount}</b>
                <span>Laga dimainkan</span>
              </div>
              <div className="cl-profile-stat">
                <b data-testid="profile-wins">{wins}</b>
                <span>Menang (karier)</span>
              </div>
              <div className="cl-profile-stat">
                <b data-testid="profile-draws">{draws}</b>
                <span>Seri (karier)</span>
              </div>
              <div className="cl-profile-stat">
                <b data-testid="profile-losses">{losses}</b>
                <span>Kalah (karier)</span>
              </div>
              <div className="cl-profile-stat">
                <b data-testid="profile-objectives">
                  {career ? `${objectivesDone}/${career.objectives.length}` : "—"}
                </b>
                <span>Objective selesai</span>
              </div>
            </div>

            {!career && !playerCareer && !myClub && (
              <p className="cl-settings-note">
                Belum ada karier manajer, pemain, atau My Club di perangkat
                ini. Mulai New Game untuk mengisi profil ini.
              </p>
            )}
            {/* Tautan <a> biasa (bukan Next Link): layar ini hidup DI DALAM
                shell game di URL "/" — Link ke URL yang sama tidak
                me-remount shell sehingga klik tidak terlihat hasilnya.
                Anchor penuh memuat ulang "/" dan boot mendarat di menu
                utama (layar profil tidak dipulihkan). */}
            <a href="/" className="cl-profile-link">
              Buka Menu Utama →
            </a>
          </section>

          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <section className="cl-settings-panel cl-glass" aria-label="Trofi">
              <h2>Trofi &amp; Pencapaian</h2>
              {career && objectivesDone > 0 ? (
                <ul className="cl-profile-list">
                  {career.objectives
                    .filter((o) => o.done)
                    .map((o) => (
                      <li key={o.id}><RCheck size={14} /> {o.text}</li>
                    ))}
                </ul>
              ) : (
                <p className="cl-settings-note">
                  Belum ada trofi tercatat. Trofi mengikuti objective karier
                  yang selesai — riwayat trofi lengkap (liga, piala, penghargaan
                  individu) menyusul bersama hub karier.
                </p>
              )}
              {playerCareer && playerCareer.awards.length > 0 && (
                <ul className="cl-profile-list" style={{ marginTop: 10 }}>
                  {playerCareer.awards.map((a, i) => (
                    <li key={i}>
                      {a.title} — musim {a.season} (Player Career)
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="cl-settings-panel cl-glass" aria-label="Karier lain">
              <h2>Karier Lain di Perangkat Ini</h2>
              <ul className="cl-profile-list">
                <li>
                  Player Career:{" "}
                  {playerCareer
                    ? `${playerCareer.name} · ${playerCareer.clubName ?? "Tanpa Klub"} · OVR ${playerCareer.overall}`
                    : "tidak ada"}
                </li>
                <li>
                  My Club:{" "}
                  {myClub
                    ? `${myClub.name} · ${myClub.leagueName} · ${myClub.points} poin`
                    : "tidak ada"}
                </li>
                <li>
                  Laga tersimpan (semua mode): {matchCount} pertandingan
                </li>
              </ul>
              <p className="cl-settings-note">
                Riwayat karier lengkap per musim dan reputasi antar musim
                menyusul bersama hub karier.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
