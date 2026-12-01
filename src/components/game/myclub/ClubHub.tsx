// COACHLINE Phase 3 — Club Hub (My Club).
// Menampilkan identitas klub, keuangan, fasilitas (upgrade nyata),
// stadion, skuad (label DATA NYATA / GENERATED), jadwal + klasemen
// mini SIMULASI, dan log klub. Laga yang disimulasikan dari hub
// memakai advanceMatch (RNG seeded) dan mengubah kas/moral/poin.
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  FACILITY_META,
  advanceMatch,
  deleteMyClub,
  facilityUpgradeCost,
  formatEur,
  formatGameDate,
  saveMyClub,
  squadAverageOverall,
  upgradeFacility,
  type FacilityId,
  type MyClub,
} from "@/lib/game/myclub-store";
import {
  generateLeagueTable,
  pickNextOpponent,
} from "@/lib/game/career-store";
import type { Club } from "@/lib/data/types";
import { ClubCrestSvg, KitPreview } from "./ClubCrest";
import "./myclub.css";

type HubSection = "Home" | "Skuad" | "Fasilitas" | "Keuangan" | "Jadwal" | "Log";

const SECTIONS: HubSection[] = ["Home", "Skuad", "Fasilitas", "Keuangan", "Jadwal", "Log"];

export default function ClubHub({
  club,
  leagueClubs,
  onClubChange,
  onDeleted,
}: {
  club: MyClub;
  leagueClubs: Club[];
  onClubChange: (next: MyClub) => void;
  onDeleted: () => void;
}) {
  const [section, setSection] = useState<HubSection>("Home");
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const table = useMemo(() => {
    if (leagueClubs.length === 0) return [];
    const rows = generateLeagueTable(
      `myclub-${club.id}`,
      leagueClubs.map((c) => ({ id: c.id, name: c.name })),
      club.matchesPlayed,
    );
    // Baris klub sendiri memakai statistik NYATA dari laga yang sudah
    // disimulasikan di hub; baris klub lain SIMULASI deterministik.
    rows.push({
      clubId: club.id,
      name: club.name,
      played: club.matchesPlayed,
      won: club.wins,
      drawn: club.draws,
      lost: club.losses,
      goalsFor: club.goalsFor,
      goalsAgainst: club.goalsAgainst,
      points: club.points,
    });
    rows.sort(
      (a, b) =>
        b.points - a.points ||
        b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
        a.name.localeCompare(b.name),
    );
    return rows;
  }, [club.id, club.matchesPlayed, club.wins, club.draws, club.losses, club.goalsFor, club.goalsAgainst, club.points, club.name, leagueClubs]);

  const nextOpponent = useMemo(() => {
    if (leagueClubs.length === 0) return null;
    return pickNextOpponent(
      `myclub-${club.id}`,
      club.currentDate,
      leagueClubs.map((c) => ({ id: c.id, name: c.name })),
    );
  }, [club.id, club.currentDate, leagueClubs]);

  const myRow = table.find((r) => r.name === club.name);
  const position = myRow ? table.indexOf(myRow) + 1 : null;

  function persist(next: MyClub) {
    saveMyClub(next);
    onClubChange(next);
  }

  function doUpgrade(facilityId: FacilityId) {
    const result = upgradeFacility(club, facilityId);
    setNotice(result.message);
    if (result.ok) persist(result.club);
  }

  function simulateMatch() {
    const next = advanceMatch(club);
    const last = next.log[next.log.length - 1];
    setNotice(last ? last.text : "Laga disimulasikan.");
    persist(next);
  }

  function doDelete() {
    deleteMyClub(club.slot);
    onDeleted();
  }

  const wages = club.squad.reduce((s, p) => s + p.salary, 0);

  return (
    <main className="cl-myclub" data-testid="myclub-hub">
      <div className="cl-myclub-shell">
        {/* Title bar */}
        <div className="cl-myclub-titlebar">
          <ClubCrestSvg crest={club.crest} size={44} testId="hub-crest" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-black" data-testid="hub-club-name">
              {club.name}
            </p>
            <p className="text-xs text-[var(--cl-text-2)]" data-testid="hub-league">
              {club.leagueName} · Musim {club.season}
            </p>
          </div>
          <span className="rounded-lg bg-[var(--cl-surface-2)] px-3 py-2 text-sm font-bold" data-testid="hub-date">
            {formatGameDate(club.currentDate)}
          </span>
          <button
            type="button"
            className="cl-btn-primary"
            onClick={simulateMatch}
            data-testid="hub-simulate-match"
          >
            Simulasikan Laga Berikutnya
          </button>
          <Link href="/game/myclub" className="cl-btn-ghost">
            Klub Baru
          </Link>
        </div>

        {notice && (
          <p role="status" className="cl-myclub-notice mt-4" data-testid="hub-notice">
            {notice}
          </p>
        )}

        {/* Navigasi seksi */}
        <nav className="cl-myclub-menu" aria-label="Menu Club Hub">
          {SECTIONS.map((s) => (
            <button
              key={s}
              type="button"
              data-active={section === s}
              aria-pressed={section === s}
              onClick={() => setSection(s)}
              data-testid={`hub-nav-${s}`}
            >
              {s}
            </button>
          ))}
        </nav>

        {/* HOME */}
        {section === "Home" && (
          <div className="grid gap-4">
            <section className="cl-myclub-panel">
              <div className="flex flex-wrap items-center gap-4">
                <ClubCrestSvg crest={club.crest} size={110} testId="hub-crest-big" />
                <div>
                  <h1 className="text-2xl font-black">{club.name}</h1>
                  <p className="text-sm text-[var(--cl-text-2)]">
                    {club.shortName} · {club.stadiumName} ({club.capacity.toLocaleString("id-ID")} kursi)
                  </p>
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Pelatih: <span data-testid="hub-manager-name">{club.manager.name}</span> ({club.manager.license})
                  </p>
                  <p className="mt-1 text-sm">
                    Posisi liga (SIMULASI):{" "}
                    <strong data-testid="hub-league-position">
                      {position ? `#${position} dari ${table.length}` : "—"}
                    </strong>{" "}
                    · {club.points} poin · {club.wins}M {club.draws}S {club.losses}K · {club.goalsFor}–{club.goalsAgainst}
                  </p>
                </div>
                <div className="ml-auto flex gap-4">
                  <KitPreview kit={club.kit} which="home" testId="hub-kit-home" />
                  <KitPreview kit={club.kit} which="away" testId="hub-kit-away" />
                </div>
              </div>
            </section>

            <div className="cl-mc-home-cols">
              <div className="cl-mc-home-main">
            <section className="grid gap-4 sm:grid-cols-3">
              <div className="cl-myclub-panel">
                <p className="text-xs uppercase tracking-wide text-[var(--cl-text-2)]">Kas Klub</p>
                <p className="mt-1 text-xl font-black" data-testid="hub-balance">{formatEur(club.balance)}</p>
                <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                  Anggaran transfer {formatEur(club.transferBudget)}
                </p>
              </div>
              <div className="cl-myclub-panel">
                <p className="text-xs uppercase tracking-wide text-[var(--cl-text-2)]">Moral Skuad</p>
                <p className="mt-1 text-xl font-black" data-testid="hub-morale">{club.morale}/100</p>
                <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                  OVR rata-rata skuad {squadAverageOverall(club)}
                </p>
              </div>
              <div className="cl-myclub-panel">
                <p className="text-xs uppercase tracking-wide text-[var(--cl-text-2)]">Dewan / Suporter</p>
                <p className="mt-1 text-xl font-black">
                  <span data-testid="hub-board">{club.boardConfidence}</span> /{" "}
                  <span data-testid="hub-supporters">{club.supporterConfidence}</span>
                </p>
                <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                  Laga berikutnya: {nextOpponent ? `vs ${nextOpponent.name}` : "—"} (SIMULASI)
                </p>
              </div>
            </section>

            <section className="cl-myclub-panel">
              <p className="mb-2 font-bold">Objectives Musim</p>
              <ul className="grid gap-2">
                {club.objectives.map((o) => (
                  <li key={o.id} className="flex items-center gap-2 text-sm">
                    <span aria-hidden>{o.done ? "✓" : "○"}</span>
                    <span className={o.done ? "line-through opacity-70" : ""}>{o.text}</span>
                  </li>
                ))}
              </ul>
            </section>
              </div>
              <aside className="cl-mc-home-side">
                <section className="cl-myclub-panel">
                  <p className="mb-1 font-bold">Laga Berikutnya (SIMULASI)</p>
                  <p className="text-sm">
                    {nextOpponent
                      ? `${club.name} vs ${nextOpponent.name} — ${formatGameDate(club.currentDate)}`
                      : "Jadwal belum tersedia."}
                  </p>
                  <button
                    type="button"
                    className="cl-btn-primary mt-3"
                    onClick={simulateMatch}
                    data-testid="hub-simulate-match-side"
                  >
                    Simulasikan Laga Berikutnya
                  </button>
                </section>
                <section className="cl-myclub-panel">
                  <p className="mb-1 font-bold">Transfer Pemain</p>
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Transfer pemain My Club belum tersedia — skuad hanya bisa
                    diubah saat membuat klub (impor / generated). Bursa
                    transfer My Club menyusul.
                  </p>
                </section>
                <section className="cl-myclub-panel">
                  <p className="mb-2 font-bold">Klasemen Mini — 5 Besar (SIMULASI)</p>
                  {table.length === 0 ? (
                    <p className="text-sm text-[var(--cl-text-2)]">Klasemen belum tersedia.</p>
                  ) : (
                    <ol className="grid gap-1">
                      {table.slice(0, 5).map((row, i) => (
                        <li
                          key={row.clubId}
                          className="flex justify-between gap-2 rounded-lg bg-[var(--cl-surface-2)] px-3 py-1.5 text-sm"
                        >
                          <span>
                            {i + 1}. {row.name}
                            {row.name === club.name ? " (klubmu)" : ""}
                          </span>
                          <span>{row.points} poin</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </aside>
            </div>
          </div>
        )}

        {/* SKUAD */}
        {section === "Skuad" && (
          <section className="cl-myclub-panel">
            <p className="mb-1 font-bold">
              Skuad — {club.squad.length} pemain · OVR rata-rata {squadAverageOverall(club)} · gaji/tahun {formatEur(wages)}
            </p>
            <p className="mb-3 text-xs text-[var(--cl-text-2)]">
              Atribut pemain adalah ESTIMASI GAME. Pemain generated berlabel GENERATED.
            </p>
            <ul className="grid gap-2">
              {[...club.squad]
                .sort((a, b) => b.overall - a.overall)
                .map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2 text-sm"
                    data-testid={`hub-player-${p.id}`}
                  >
                    <span>
                      <strong>{p.number ? `#${p.number} ` : ""}{p.name}</strong> · {p.detail} · OVR {p.overall} · POT {p.potential} ·{" "}
                      {p.age ? `${p.age} th` : "—"} · {p.nationality} · gaji {formatEur(p.salary)}/th
                    </span>
                    <span className={`cl-myclub-tag ${p.source === "real" ? "real" : "sim"}`}>
                      {p.source === "real" ? "DATA NYATA" : "GENERATED"}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        )}

        {/* FASILITAS */}
        {section === "Fasilitas" && (
          <section className="grid gap-3">
            <p className="cl-myclub-notice">
              Upgrade fasilitas memotong kas klub secara nyata. Efeknya langsung
              berlaku: latihan/medis menaikkan moral, stadion menambah kapasitas
              5.000 kursi per level, akademi memperbaiki pemain generated berikutnya.
            </p>
            {FACILITY_META.map((f) => {
              const level = club.facilities[f.id];
              const cost = facilityUpgradeCost(f.id, level);
              const maxed = level >= f.maxLevel;
              const affordable = club.balance >= cost;
              return (
                <div key={f.id} className="cl-myclub-panel">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold">
                        {f.label}{" "}
                        <span className="text-sm font-semibold text-[var(--cl-text-2)]" data-testid={`facility-level-${f.id}`}>
                          Level {level}/{f.maxLevel}
                        </span>
                      </p>
                      <p className="text-sm text-[var(--cl-text-2)]">{f.desc}</p>
                      <p className="text-sm text-[var(--cl-text-2)]">{f.effect}</p>
                    </div>
                    <button
                      type="button"
                      className="cl-btn-primary"
                      disabled={maxed || !affordable}
                      onClick={() => doUpgrade(f.id)}
                      data-testid={`facility-upgrade-${f.id}`}
                    >
                      {maxed
                        ? "Level Maksimal"
                        : `Tingkatkan — ${formatEur(cost)}`}
                    </button>
                  </div>
                  {!affordable && !maxed && (
                    <p className="mt-2 text-sm text-amber-300">
                      Kas tidak cukup (butuh {formatEur(cost)}, kas {formatEur(club.balance)}).
                    </p>
                  )}
                  <p className="mt-1 text-xs text-[var(--cl-text-2)]" data-testid={`facility-cost-${f.id}`}>
                    Biaya upgrade berikutnya: {maxed ? "—" : formatEur(cost)}
                  </p>
                </div>
              );
            })}
          </section>
        )}

        {/* KEUANGAN */}
        {section === "Keuangan" && (
          <section className="grid gap-3 sm:grid-cols-2">
            {[
              ["Kas klub", club.balance],
              ["Anggaran transfer", club.transferBudget],
              ["Anggaran gaji/tahun", club.wageBudget],
              ["Total gaji skuad/tahun", wages],
              ["Gaji per laga (1/38 musim)", Math.round(wages / 38)],
              ["Pendapatan tiket per laga kandang (penuh)", club.capacity * 22],
            ].map(([label, value]) => (
              <div key={label as string} className="cl-myclub-panel">
                <p className="text-xs uppercase tracking-wide text-[var(--cl-text-2)]">{label as string}</p>
                <p className="mt-1 text-xl font-black" data-testid={`hub-finance-${(label as string).toLowerCase().replace(/[^a-z]+/g, "-")}`}>
                  {formatEur(value as number)}
                </p>
              </div>
            ))}
            <p className="cl-myclub-notice sm:col-span-2">
              Semua angka EUR adalah ESTIMASI GAME. Setiap laga yang
              disimulasikan mengubah kas: tiket + hadiah − gaji − perawatan
              fasilitas (lihat Log untuk rinciannya).
            </p>
          </section>
        )}

        {/* JADWAL */}
        {section === "Jadwal" && (
          <section className="grid gap-4">
            <div className="cl-myclub-panel">
              <p className="mb-1 font-bold">Laga Berikutnya (SIMULASI)</p>
              <p className="text-sm">
                {nextOpponent
                  ? `${club.name} vs ${nextOpponent.name} — ${formatGameDate(club.currentDate)}`
                  : "Jadwal belum tersedia."}
              </p>
              <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                Jadwal dan klasemen di bawah ini disimulasikan deterministik
                dari mesin game — BUKAN jadwal resmi liga. Baris klubmu memakai
                statistik nyata dari laga yang kamu simulasikan di hub.
              </p>
            </div>
            <div className="cl-myclub-panel">
              <p className="mb-2 font-bold">Klasemen Mini — {club.leagueName} (SIMULASI)</p>
              {table.length === 0 ? (
                <p className="text-sm text-[var(--cl-text-2)]">Klasemen belum tersedia.</p>
              ) : (
                <ol className="grid gap-1">
                  {table.slice(0, 10).map((row, i) => (
                    <li
                      key={row.clubId}
                      className="flex justify-between gap-2 rounded-lg bg-[var(--cl-surface-2)] px-3 py-1.5 text-sm"
                      data-testid={`hub-table-row-${row.clubId}`}
                    >
                      <span>
                        {i + 1}. {row.name}
                        {row.name === club.name ? " (klubmu)" : ""}
                      </span>
                      <span>
                        {row.played} laga · {row.points} poin · {row.goalsFor}–{row.goalsAgainst}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        )}

        {/* LOG */}
        {section === "Log" && (
          <section className="cl-myclub-panel">
            <p className="mb-2 font-bold">Log Klub</p>
            <ul className="grid gap-2">
              {[...club.log].reverse().map((entry, i) => (
                <li key={`${entry.date}-${i}`} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2 text-sm">
                  <span className="text-[var(--cl-text-2)]">{formatGameDate(entry.date)} — </span>
                  {entry.text}
                </li>
              ))}
            </ul>
            <div className="mt-6 border-t border-[var(--cl-line)] pt-4">
              {!confirmDelete ? (
                <button
                  type="button"
                  className="cl-btn-ghost"
                  onClick={() => setConfirmDelete(true)}
                  data-testid="hub-delete-club"
                >
                  Hapus Klub Ini
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-sm font-bold text-red-300">
                    Yakin menghapus {club.name}? Tindakan ini tidak bisa dibatalkan.
                  </p>
                  <button type="button" className="cl-btn-primary" onClick={doDelete} data-testid="hub-delete-confirm">
                    Ya, hapus klub
                  </button>
                  <button type="button" className="cl-btn-ghost" onClick={() => setConfirmDelete(false)}>
                    Batal
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
