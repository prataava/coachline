// COACHLINE Phase 3 — Player Hub (profil + atribut + form + hubungan
// pelatih + persaingan posisi + latihan + transfer + timnas + riwayat).
// Timnas: JUJUR "Segera Hadir" (tidak ada data timnas lengkap di database);
// yang ditampilkan hanya indikator "Dipantau timnas" (SIMULASI).
"use client";

import { useState } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import CoachAvatar from "@/components/CoachAvatar";
import type { Player, PlayerSummary } from "@/lib/data/types";
import {
  ATTRIBUTE_LABELS,
  ACADEMY_META,
  formatGameDate,
  marketValue,
  relevantAttrs,
  type ClubOption,
  type PlayerCareer,
} from "@/lib/game/player-career-store";
import TrainingPanel from "./TrainingPanel";
import TransferPanel from "./TransferPanel";

type Tab = "hub" | "training" | "transfer" | "history";

interface PlayerHubProps {
  career: PlayerCareer;
  rivals: PlayerSummary[];
  opponentName: string;
  opponentStrength: number;
  opponentClubId?: string | null;
  homeSquad?: Player[];
  awaySquad?: Player[];
  clubs: ClubOption[];
  onUpdate: (next: PlayerCareer) => void;
  onDelete: () => void;
}

function Bar({
  label,
  value,
  testId,
  tone,
}: {
  label: string;
  value: number;
  testId?: string;
  tone?: "warn" | "bad";
}) {
  return (
    <div className="cl-pc-bar-row">
      <header>
        <span>{label}</span>
        <b data-testid={testId}>{Math.round(value)}/100</b>
      </header>
      <div className="cl-pc-bar" data-tone={tone}>
        <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export default function PlayerHub({
  career,
  rivals,
  opponentName,
  opponentStrength,
  opponentClubId,
  homeSquad,
  awaySquad,
  clubs,
  onUpdate,
  onDelete,
}: PlayerHubProps) {
  const [tab, setTab] = useState<Tab>("hub");
  const [showAvatar3d, setShowAvatar3d] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const avgRating =
    career.seasonStats.ratings.length > 0
      ? career.seasonStats.ratings.reduce((a, b) => a + b, 0) /
        career.seasonStats.ratings.length
      : null;
  const sortedRivals = [...rivals].sort((a, b) => b.overall - a.overall);
  const rank =
    sortedRivals.filter((r) => r.overall > career.overall).length + 1;

  return (
    <div className="cl-pc-shell" data-testid="pc-hub">
      <div className="cl-pc-topbar">
        <a className="cl-pc-back" href="/">
          ← Menu Utama
        </a>
        <div>
          <h1 className="cl-pc-title">Player Career</h1>
          <p className="cl-pc-sub">
            {formatGameDate(career.currentDate)} · Minggu {career.week}/52 ·
            Musim {career.season} · Slot {career.slot}
          </p>
        </div>
      </div>

      {career.injuryWeeksLeft > 0 && (
        <div className="cl-pc-error" role="alert">
          Cedera: {career.injuryDescription ?? "Cedera"} — absen{" "}
          {career.injuryWeeksLeft} minggu lagi.
        </div>
      )}
      {career.contract.expired && (
        <div className="cl-pc-error" role="alert">
          Kontrak habis! Negosiasikan perpanjangan di tab Transfer atau terima
          tawaran klub lain — sampai ada kontrak baru kamu tidak dimainkan.
        </div>
      )}

      <div className="cl-pc-tabs" role="tablist" aria-label="Menu Player Career">
        {(
          [
            ["hub", "Profil"],
            ["training", "Latihan"],
            ["transfer", "Transfer & Kontrak"],
            ["history", "Riwayat & Penghargaan"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="cl-pc-tab"
            data-active={tab === id}
            data-testid={`pc-tab-${id}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "hub" && (
        <div>
          <section className="cl-pc-card">
            <div className="cl-pc-hero">
              <PlayerAvatar
                name={career.name}
                position={career.position}
                size={96}
                showNote
              />
              <div className="cl-pc-hero-info">
                <h2 data-testid="pc-player-name" style={{ fontSize: 22 }}>
                  {career.name}
                  {career.shirtNumber ? ` · #${career.shirtNumber}` : ""}
                </h2>
                <p className="cl-pc-muted">
                  {career.detail} · {career.position} · {career.clubName ?? "Tanpa Klub"}
                  {career.leagueName ? ` (${career.leagueName})` : ""} ·{" "}
                  {career.age} th · {career.heightCm} cm · {career.weightKg} kg ·{" "}
                  kaki {career.preferredFoot} · {career.nationality}
                </p>
                <p className="cl-pc-muted">
                  Akademi: {ACADEMY_META[career.academy].label} · Agen:{" "}
                  {career.agentName}
                </p>
                <div className="cl-pc-badges">
                  <span className="cl-pc-badge" data-tone="good">
                    Status: {career.squadStatus}
                  </span>
                  <span
                    className="cl-pc-badge"
                    data-tone={career.coachRelationship >= 70 ? "good" : career.coachRelationship >= 50 ? undefined : "bad"}
                  >
                    Pelatih: {Math.round(career.coachRelationship)}/100
                  </span>
                  {career.nationalWatch && (
                    <span className="cl-pc-badge" data-tone="good">
                      Dipantau timnas (SIMULASI)
                    </span>
                  )}
                  {career.transferRequested && (
                    <span className="cl-pc-badge" data-tone="warn">
                      Minta transfer
                    </span>
                  )}
                </div>
                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="cl-pc-btn"
                    data-testid="pc-toggle-avatar3d"
                    onClick={() => setShowAvatar3d((v) => !v)}
                  >
                    {showAvatar3d ? "Sembunyikan Avatar 3D" : "Lihat Avatar 3D"}
                  </button>
                </div>
              </div>
              <div style={{ textAlign: "center", minWidth: 130 }}>
                <div className="cl-pc-ovr">
                  <span data-testid="pc-overall">{career.overall}</span>
                  <small> OVR</small>
                </div>
                <div className="cl-pc-small">
                  Potential {career.potential} · Nilai pasar €{marketValue(career.overall, career.age).toLocaleString("id-ID")}
                </div>
                <div className="cl-pc-small">Estimasi game</div>
              </div>
            </div>
            {showAvatar3d && (
              <div style={{ maxWidth: 420, margin: "14px auto 0" }}>
                <CoachAvatar
                  manager={{
                    skinTone: career.skinTone,
                    hairStyle: career.hairStyle,
                    hairColor: career.hairColor,
                    outfit: "training",
                    heightCm: career.heightCm,
                    build: career.build,
                  }}
                />
              </div>
            )}
          </section>

          <div className="cl-pc-two">
            <section className="cl-pc-card">
              <h2>Atribut (estimasi game)</h2>
              <div className="cl-pc-bars">
                {relevantAttrs(career.position).map((k) => (
                  <div className="cl-pc-bar-row" key={k}>
                    <header>
                      <span>{ATTRIBUTE_LABELS[k]}</span>
                      <b data-testid={`pc-attr-${k}`}>
                        {(career.attributes[k] ?? 0).toFixed(1)}
                      </b>
                    </header>
                    <div className="cl-pc-bar">
                      <span style={{ width: `${career.attributes[k] ?? 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="cl-pc-small" style={{ marginTop: 10 }}>
                Atribut naik lewat latihan (fokus + intensitas) dan pengalaman
                bertanding — bukan angka acak. Mendekati potential (
                {career.potential}), perkembangan melambat.
              </p>
            </section>

            <section className="cl-pc-card">
              <h2>Kondisi & Form</h2>
              <div className="cl-pc-bars" style={{ marginBottom: 12 }}>
                <Bar label="Kebugaran" value={career.fitness} testId="pc-fitness" tone={career.fitness < 60 ? "warn" : undefined} />
                <Bar label="Moral" value={career.morale} testId="pc-morale" tone={career.morale < 50 ? "bad" : undefined} />
                <Bar label="Ketajaman" value={career.sharpness} testId="pc-sharpness" />
                <Bar label="Kelelahan" value={career.fatigue} testId="pc-fatigue" tone={career.fatigue > 70 ? "bad" : career.fatigue > 50 ? "warn" : undefined} />
                <Bar label="Hubungan Pelatih" value={career.coachRelationship} testId="pc-coach-rel" tone={career.coachRelationship < 50 ? "bad" : undefined} />
              </div>
              <div className="cl-pc-statgrid">
                <div className="cl-pc-stat"><b data-testid="pc-week">{career.week}</b><span>Minggu</span></div>
                <div className="cl-pc-stat"><b data-testid="pc-apps">{career.seasonStats.appearances}</b><span>Laga musim ini</span></div>
                <div className="cl-pc-stat"><b data-testid="pc-minutes">{career.seasonStats.minutes}</b><span>Menit</span></div>
                <div className="cl-pc-stat"><b data-testid="pc-goals">{career.seasonStats.goals}</b><span>Gol</span></div>
                <div className="cl-pc-stat"><b data-testid="pc-assists">{career.seasonStats.assists}</b><span>Assist</span></div>
                <div className="cl-pc-stat"><b>{avgRating !== null ? avgRating.toFixed(2) : "—"}</b><span>Rating rata-rata</span></div>
              </div>
              <p className="cl-pc-muted" style={{ marginTop: 10 }}>
                Form (5 laga terakhir):{" "}
                {career.form.length > 0
                  ? career.form.map((r) => r.toFixed(1)).join(" · ")
                  : "belum ada laga musim ini"}
              </p>
              <p className="cl-pc-muted">
                Laga berikutnya (SIMULASI): vs {opponentName} — kekuatan lawan{" "}
                {opponentStrength}/100.
              </p>
            </section>
          </div>

          <div className="cl-pc-two">
            <section className="cl-pc-card">
              <h2>Persaingan Posisi — {career.detail} di {career.clubName ?? "klub"}</h2>
              <p className="cl-pc-muted">
                Peringkatmu di antara pemain {career.detail} skuad (data nyata
                database 2026/27, overall estimasi game):{" "}
                <b data-testid="pc-squad-rank">#{rank} dari {sortedRivals.length + 1}</b>.
                Main bagus → status skuad naik; main buruk / hubungan pelatih
                memburuk → menit bermain berkurang.
              </p>
              {sortedRivals.length === 0 ? (
                <p className="cl-pc-muted" style={{ marginTop: 8 }}>
                  Data skuad belum termuat — persaingan posisi dihitung dari
                  database klub.
                </p>
              ) : (
                <table className="cl-pc-table" style={{ marginTop: 8 }}>
                  <thead>
                    <tr><th>#</th><th>Pemain</th><th>OVR</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {sortedRivals.slice(0, 5).map((r, i) => (
                      <tr key={r.id}>
                        <td>{i + 1}</td>
                        <td>{r.name}</td>
                        <td>{r.overall}</td>
                        <td>{r.overall > career.overall ? "Di atasmu" : "Di bawahmu"}</td>
                      </tr>
                    ))}
                    <tr>
                      <td>{rank}</td>
                      <td><b>{career.name} (kamu)</b></td>
                      <td><b>{career.overall}</b></td>
                      <td>{career.squadStatus}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </section>

            <section className="cl-pc-card">
              <h2>Timnas</h2>
              <div className="cl-pc-soon">
                <b>Segera Hadir — pemanggilan timnas belum bisa dimainkan.</b>
                <br />
                Data timnas lengkap belum tersedia di database (baru 13 liga
                klub), jadi tidak ada laga timnas yang disimulasikan sebagai
                fakta. Yang sudah berfungsi: indikator pantauan timnas — bila
                overall ≥ 70 dan rating rata-rata ≥ 6,8, pemandu timnas
                mencatatmu (SIMULASI, bukan pemanggilan resmi).
                <br />
                Status saat ini:{" "}
                <b data-testid="pc-national-watch">
                  {career.nationalWatch
                    ? "Dipantau timnas (SIMULASI)"
                    : "Belum dipantau timnas"}
                </b>
              </div>
              <h2 style={{ marginTop: 16 }}>Kontrak</h2>
              <table className="cl-pc-table">
                <tbody>
                  <tr><th>Klub</th><td>{career.clubName ?? "—"}</td></tr>
                  <tr><th>Gaji</th><td>€{career.contract.salaryPerYear.toLocaleString("id-ID")}/tahun (estimasi game)</td></tr>
                  <tr><th>Sisa</th><td>{career.contract.yearsLeft} tahun</td></tr>
                  <tr><th>Klausul lepas</th><td>€{career.contract.releaseClause.toLocaleString("id-ID")}</td></tr>
                </tbody>
              </table>
            </section>
          </div>

          <section className="cl-pc-card">
            <h2>Kelola Karier</h2>
            <div className="cl-pc-actions">
              {confirmDelete ? (
                <>
                  <button
                    type="button"
                    className="cl-pc-btn"
                    data-danger="true"
                    data-testid="pc-delete-confirm"
                    onClick={onDelete}
                  >
                    Ya, hapus karier ini
                  </button>
                  <button
                    type="button"
                    className="cl-pc-btn"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Batal
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="cl-pc-btn"
                  data-danger="true"
                  data-testid="pc-delete"
                  onClick={() => setConfirmDelete(true)}
                >
                  Hapus Karier Pemain
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === "training" && (
        <TrainingPanel
          career={career}
          opponentName={opponentName}
          opponentStrength={opponentStrength}
          opponentClubId={opponentClubId}
          homeSquad={homeSquad}
          awaySquad={awaySquad}
          onUpdate={onUpdate}
        />
      )}

      {tab === "transfer" && (
        <TransferPanel career={career} clubs={clubs} onUpdate={onUpdate} />
      )}

      {tab === "history" && (
        <div className="cl-pc-two">
          <section className="cl-pc-card">
            <h2>Career History</h2>
            {career.history.length === 0 && (
              <p className="cl-pc-muted">
                Belum ada musim yang selesai. Riwayat musim muncul di sini
                setiap akhir musim (minggu 52).
              </p>
            )}
            {career.history.length > 0 && (
              <table className="cl-pc-table">
                <thead>
                  <tr><th>Musim</th><th>Klub</th><th>Laga</th><th>Gol</th><th>Assist</th><th>Rating</th><th>Catatan</th></tr>
                </thead>
                <tbody>
                  {career.history.map((h, i) => (
                    <tr key={i}>
                      <td>{h.season}</td>
                      <td>{h.clubName}</td>
                      <td>{h.appearances}</td>
                      <td>{h.goals}</td>
                      <td>{h.assists}</td>
                      <td>{h.avgRating !== null ? h.avgRating.toFixed(2) : "—"}</td>
                      <td>{h.note ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <h2 style={{ marginTop: 16 }}>Penghargaan</h2>
            {career.awards.length === 0 ? (
              <p className="cl-pc-muted">
                Belum ada penghargaan. Top Skor Klub (penyerang, ≥15 gol),
                Pemain Terbaik Klub (rating ≥7,5), dan Pemain Paling Konsisten
                (≥30 laga) diberikan tiap akhir musim.
              </p>
            ) : (
              <ul className="cl-pc-log">
                {career.awards.map((a, i) => (
                  <li key={i}>
                    <b>{a.title}</b> — musim {a.season}
                    <time>{formatGameDate(a.date)}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="cl-pc-card">
            <h2>Log Karier</h2>
            <ul className="cl-pc-log">
              {[...career.log].reverse().slice(0, 30).map((l, i) => (
                <li key={i}>
                  {l.text}
                  <time>{formatGameDate(l.date)}</time>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
