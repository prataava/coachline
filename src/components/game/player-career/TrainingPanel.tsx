// COACHLINE Phase 3 — Panel latihan individu Player Career.
// Pilih fokus + intensitas → terapkan (angka sebelum/sesudah terlihat)
// atau jalankan 1 minggu (latihan + laga simulasi deterministik).
// Laga minggu ini juga bisa DIMAINKAN: Direct Play (engine live Phase 2)
// klub pemain vs lawan minggu ini; hasil nyata diklaim di sini dan
// menggantikan laga simulasi minggu itu.
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FORMATIONS } from "@/lib/engine/tactical-engine";
import { defaultTactics } from "@/lib/engine/live/types";
import { type StoredMatchResult } from "@/app/play/types";
import type { Player } from "@/lib/data/types";
import {
  autoPickBench,
  autoPickLineupForFormations,
  isLineupComplete,
} from "@/lib/play/lineup";
import { loadMatchResults, newMatchId, saveMatchConfig } from "@/lib/play/match-store";
import { ConfirmDialog } from "@/components/game/ui-kit";
import {
  ATTRIBUTE_LABELS,
  advanceWeek,
  applyTraining,
  clearPendingPlayedMatch,
  focusesFor,
  loadPendingPlayedMatch,
  savePendingPlayedMatch,
  type PendingPlayedMatch,
  type PlayerCareer,
  type PlayerCareerAttrKey,
  type WeekReport,
} from "@/lib/game/player-career-store";

interface TrainingPanelProps {
  career: PlayerCareer;
  opponentName: string;
  opponentStrength: number;
  opponentClubId?: string | null;
  homeSquad?: Player[];
  awaySquad?: Player[];
  onUpdate: (next: PlayerCareer) => void;
}

export default function TrainingPanel({
  career,
  opponentName,
  opponentStrength,
  opponentClubId,
  homeSquad = [],
  awaySquad = [],
  onUpdate,
}: TrainingPanelProps) {
  const focuses = focusesFor(career.position);
  const [focusId, setFocusId] = useState(focuses[0]?.id ?? "physical");
  const [intensity, setIntensity] = useState<1 | 2 | 3>(2);
  const [lastTraining, setLastTraining] = useState<{
    focusLabel: string;
    intensity: number;
    before: Partial<Record<PlayerCareerAttrKey, number>>;
    gains: Partial<Record<PlayerCareerAttrKey, number>>;
  } | null>(null);
  const [lastWeek, setLastWeek] = useState<WeekReport | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPlayedMatch | null>(null);
  const [pendingResult, setPendingResult] = useState<StoredMatchResult | null>(null);
  /** P2: konfirmasi 2-tahap sebelum "Jalankan 1 Minggu" menghanguskan laga tertunda. */
  const [runWeekOpen, setRunWeekOpen] = useState(false);
  const router = useRouter();

  const refreshPending = () => {
    const p = loadPendingPlayedMatch();
    // Klaim tertunda hanya milik karier + minggu ini.
    const mine =
      p && p.careerId === career.id && p.week === career.week && p.season === career.season
        ? p
        : null;
    setPending(mine);
    setPendingResult(
      mine
        ? (loadMatchResults().find((r) => r.matchId === mine.matchId) ?? null)
        : null,
    );
  };

  useEffect(refreshPending, [career.id, career.week, career.season]);

  const formation442 = useMemo(
    () => FORMATIONS.find((f) => f.id === "4-4-2") ?? FORMATIONS[0],
    [],
  );
  const homePick = useMemo(() => {
    if (homeSquad.length === 0 || !formation442) return null;
    const ordered = [
      formation442,
      ...FORMATIONS.filter((f) => f.id !== formation442.id),
    ];
    return autoPickLineupForFormations(
      homeSquad,
      ordered.map((f) => f.slots),
    );
  }, [homeSquad, formation442]);
  const awayPick = useMemo(() => {
    if (awaySquad.length === 0 || !formation442) return null;
    const ordered = [
      formation442,
      ...FORMATIONS.filter((f) => f.id !== formation442.id),
    ];
    return autoPickLineupForFormations(
      awaySquad,
      ordered.map((f) => f.slots),
    );
  }, [awaySquad, formation442]);
  const homeFormation =
    homePick && formation442
      ? [formation442, ...FORMATIONS.filter((f) => f.id !== formation442.id)][homePick.formationIndex]
      : formation442;
  const awayFormation =
    awayPick && formation442
      ? [formation442, ...FORMATIONS.filter((f) => f.id !== formation442.id)][awayPick.formationIndex]
      : formation442;
  const canPlayMatch =
    career.injuryWeeksLeft === 0 &&
    !career.contract.expired &&
    Boolean(opponentClubId) &&
    Boolean(homePick && homeFormation && isLineupComplete(homePick.lineup, homeFormation.slots)) &&
    Boolean(awayPick && awayFormation && isLineupComplete(awayPick.lineup, awayFormation.slots));

  const playMatch = () => {
    if (!canPlayMatch || !career.clubId || !opponentClubId || !homePick || !awayPick || !homeFormation || !awayFormation) return;
    const matchId = newMatchId();
    const homeBench = autoPickBench(homeSquad, homePick.lineup);
    const awayBench = autoPickBench(awaySquad, awayPick.lineup);
    saveMatchConfig(matchId, {
      home: {
        clubId: career.clubId,
        name: career.clubName ?? "Klubmu",
        lineup: homeFormation.slots.map((_, i) => homePick.lineup[i] ?? ""),
        bench: homeBench,
        formation: homeFormation.id,
      },
      away: {
        clubId: opponentClubId,
        name: opponentName,
        lineup: awayFormation.slots.map((_, i) => awayPick.lineup[i] ?? ""),
        bench: awayBench,
        formation: awayFormation.id,
      },
      tactics: defaultTactics(homeFormation.id),
      awayTactics: defaultTactics(awayFormation.id),
      difficulty: "amateur",
      durationMinutes: 20,
      stadium: career.clubName ?? "Stadion Utama",
      weather: "clear",
      seed: Math.floor(Math.random() * 1_000_000_000),
      mode: "direct",
      source: "quick",
    });
    savePendingPlayedMatch({
      matchId,
      careerId: career.id,
      week: career.week,
      season: career.season,
      opponentName,
      opponentStrength,
      opponentClubId,
      isHome: true,
      durationMinutes: 20,
      focusId: focus?.id ?? "physical",
      intensity,
      createdAt: new Date().toISOString(),
    });
    router.push(`/match/direct/${matchId}`);
  };

  const claimPlayedMatch = () => {
    if (!pending || !pendingResult) return;
    const { career: next, report } = advanceWeek(career, {
      focusId: pending.focusId,
      intensity: pending.intensity,
      opponentName: pending.opponentName,
      opponentStrength: pending.opponentStrength,
      playedMatch: {
        homeScore: pendingResult.score[0],
        awayScore: pendingResult.score[1],
        isHome: pending.isHome,
        durationMinutes: pending.durationMinutes,
      },
    });
    clearPendingPlayedMatch();
    setPending(null);
    setPendingResult(null);
    setRunWeekOpen(false);
    setLastWeek(report);
    setLastTraining(null);
    setMessage(null);
    onUpdate(next);
  };

  const cancelPending = () => {
    clearPendingPlayedMatch();
    setPending(null);
    setPendingResult(null);
    setRunWeekOpen(false);
  };

  const focus = focuses.find((f) => f.id === focusId) ?? focuses[0];

  const apply = () => {
    if (career.injuryWeeksLeft > 0) {
      setMessage("Kamu sedang cedera — latihan berat dilarang sampai pulih.");
      return;
    }
    if (!focus) return;
    const before: Partial<Record<PlayerCareerAttrKey, number>> = {};
    for (const k of focus.attrs) before[k] = career.attributes[k] ?? 0;
    const result = applyTraining(career, focus.id, intensity);
    setLastTraining({
      focusLabel: result.focusLabel,
      intensity,
      before,
      gains: result.gains,
    });
    setLastWeek(null);
    setMessage(null);
    onUpdate(result.career);
  };

  // P2: pending match hanya dikenali untuk minggu ini — bila minggu
  // maju, pending lama tak bisa diklaim/dibatalkan lagi dan hasil laga
  // hilang diam-diam. Konfirmasi ditangani ConfirmDialog terpadu
  // (tombol "Jalankan 1 Minggu" membuka dialog bila ada laga tertunda),
  // lalu pending dihapuskan secara eksplisit sebelum minggu berjalan.
  const runWeek = () => {
    if (!focus) return;
    if (pending) {
      clearPendingPlayedMatch();
      setPending(null);
      setPendingResult(null);
    }
    setRunWeekOpen(false);
    const { career: next, report } = advanceWeek(career, {
      focusId: focus.id,
      intensity,
      opponentName,
      opponentStrength,
    });
    setLastWeek(report);
    setLastTraining(null);
    setMessage(null);
    onUpdate(next);
  };

  return (
    <div>
      {career.injuryWeeksLeft > 0 && (
        <div className="cl-pc-error" role="alert">
          Cedera: {career.injuryDescription ?? "Cedera"} — absen{" "}
          {career.injuryWeeksLeft} minggu lagi. Latihan individu dan laga
          dijeda sampai pulih.
        </div>
      )}
      {message && <div className="cl-pc-ok">{message}</div>}

      <section className="cl-pc-card" style={{ marginBottom: 14 }}>
        <h2>Mainkan Laga Minggu Ini — {career.clubName ?? "Klubmu"} vs {opponentName}</h2>
        <p className="cl-pc-muted">
          Bukan simulasi: kamu memainkan laga ini sendiri lewat Direct Play
          (engine live Phase 2, 2 × 10 menit, lawan AI Amateur) — mengontrol
          pemain di lapangan. Setelah full-time, kembali ke sini dan klaim
          hasilnya: minggu berjalan dengan skor NYATA itu, bukan laga simulasi.
          Ratingmu dihitung dari hasil tim + overall. Jujur: gol/assist
          individu tidak tercatat — engine memainkan skuad database klub,
          pemain kariermu belum menjadi entitas engine.
        </p>
        {pending && !pendingResult && (
          <div data-testid="pc-pending-match" style={{ marginTop: 10 }}>
            <p className="cl-pc-muted">
              Laga minggu {pending.week} sudah dibuat tapi belum selesai.
            </p>
            <div className="cl-pc-actions">
              <a
                className="cl-pc-btn"
                data-primary="true"
                data-testid="pc-resume-match"
                href={`/match/direct/${pending.matchId}`}
              >
                Main Ulang Laga →
              </a>
              <button
                type="button"
                className="cl-pc-btn"
                data-testid="pc-cancel-pending-match"
                onClick={cancelPending}
              >
                Batalkan Laga Tertunda
              </button>
            </div>
            <p className="cl-pc-small" style={{ marginTop: 8 }}>
              Laga dimulai dari awal — progres laga sebelumnya tidak
              dilanjutkan.
            </p>
          </div>
        )}
        {pending && pendingResult && (
          <div data-testid="pc-played-match-claim" style={{ marginTop: 10 }}>
            <p className="cl-pc-muted">
              Hasil laga dimainkan: <b>{pendingResult.homeName} {pendingResult.score[0]}–{pendingResult.score[1]} {pendingResult.awayName}</b> (Direct Play, engine live).
              Klaim untuk menjalankan minggu {pending.week} dengan hasil ini.
            </p>
            <div className="cl-pc-actions">
              <button
                type="button"
                className="cl-pc-btn"
                data-primary="true"
                data-testid="pc-claim-played-match"
                onClick={claimPlayedMatch}
              >
                Klaim Hasil &amp; Lanjutkan Minggu
              </button>
              <button
                type="button"
                className="cl-pc-btn"
                data-testid="pc-cancel-pending-match"
                onClick={cancelPending}
              >
                Abaikan Hasil Ini
              </button>
            </div>
          </div>
        )}
        {!pending && (
          <div className="cl-pc-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="cl-pc-btn"
              data-primary="true"
              data-testid="pc-play-match"
              disabled={!canPlayMatch}
              onClick={playMatch}
            >
              Mainkan Laga (Direct Play)
            </button>
          </div>
        )}
        {!pending && !canPlayMatch && (
          <p className="cl-pc-small" style={{ marginTop: 8 }}>
            {career.injuryWeeksLeft > 0
              ? "Kamu sedang cedera — laga tidak bisa dimainkan sampai pulih."
              : career.contract.expired
                ? "Kontrak habis — selesaikan negosiasi dulu sebelum bermain."
                : "Laga belum bisa dibuat: skuad klub/lawan tidak lengkap untuk Starting XI (data database). Pakai simulasi minggu di bawah."}
          </p>
        )}
      </section>

      <div className="cl-pc-two">
        <section className="cl-pc-card cl-glass">
          <h2>Latihan Individu</h2>
          <p className="cl-pc-muted">
            Fokus menentukan atribut yang naik; intensitas menentukan seberapa
            besar kenaikan — dan seberapa besar kelelahan serta risiko cedera.
            Pemain muda berkembang lebih cepat.
          </p>
          <div className="cl-pc-field" style={{ marginTop: 12 }}>
            <label>Fokus latihan</label>
            <div className="cl-pc-choices">
              {focuses.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="cl-pc-choice"
                  data-selected={focusId === f.id}
                  data-testid={`pc-focus-${f.id}`}
                  onClick={() => setFocusId(f.id)}
                >
                  {f.label}
                  <small>{f.desc}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="cl-pc-field" style={{ marginTop: 14 }}>
            <label>Intensitas</label>
            <div className="cl-pc-choices">
              {([1, 2, 3] as const).map((i) => (
                <button
                  key={i}
                  type="button"
                  className="cl-pc-choice"
                  data-selected={intensity === i}
                  data-testid={`pc-intensity-${i}`}
                  onClick={() => setIntensity(i)}
                >
                  {i === 1 ? "Ringan" : i === 2 ? "Sedang" : "Berat"}
                  <small>
                    {i === 1
                      ? "Kenaikan kecil, lelah minim"
                      : i === 2
                        ? "Seimbang"
                        : "Kenaikan besar, lelah tinggi"}
                  </small>
                </button>
              ))}
            </div>
          </div>
          <div className="cl-pc-actions">
            <button
              type="button"
              className="cl-pc-btn"
              data-primary="true"
              data-testid="pc-apply-training"
              disabled={career.injuryWeeksLeft > 0}
              onClick={apply}
            >
              Terapkan Latihan
            </button>
            <button
              type="button"
              className="cl-pc-btn"
              data-testid="pc-run-week"
              disabled={career.injuryWeeksLeft > 0}
              onClick={() => {
                if (pending) setRunWeekOpen(true);
                else runWeek();
              }}
            >
              Jalankan 1 Minggu (Latihan + Laga)
            </button>
          </div>
          <p className="cl-pc-small" style={{ marginTop: 10 }}>
            Laga minggu ini: vs {opponentName} (kekuatan lawan{" "}
            {opponentStrength}/100, estimasi game — SIMULASI). Menit bermain
            ditentukan status skuad + hubungan pelatih + kebugaran.
          </p>
        </section>

        <section className="cl-pc-card cl-glass">
          <h2>Hasil Terakhir</h2>
          {lastTraining && (
            <div data-testid="pc-training-result">
              <p className="cl-pc-muted">
                Latihan {lastTraining.focusLabel} (intensitas{" "}
                {lastTraining.intensity}/3):
              </p>
              <table className="cl-pc-table">
                <thead>
                  <tr><th>Atribut</th><th>Sebelum</th><th>Sesudah</th><th>Naik</th></tr>
                </thead>
                <tbody>
                  {Object.entries(lastTraining.gains).map(([k, g]) => (
                    <tr key={k}>
                      <td>{ATTRIBUTE_LABELS[k as PlayerCareerAttrKey]}</td>
                      <td>{(lastTraining.before[k as PlayerCareerAttrKey] ?? 0).toFixed(1)}</td>
                      <td data-testid={`pc-train-after-${k}`}>
                        {((lastTraining.before[k as PlayerCareerAttrKey] ?? 0) + (g ?? 0)).toFixed(1)}
                      </td>
                      <td>+{(g ?? 0).toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {lastWeek && (
            <div data-testid="pc-week-report">
              <p className="cl-pc-muted">
                Minggu {lastWeek.week} musim {lastWeek.season} ·{" "}
                {lastWeek.date}
                {lastWeek.playedMatch && lastWeek.playedScore
                  ? ` · Laga DIMAINKAN (Direct Play): ${lastWeek.playedScore[0]}–${lastWeek.playedScore[1]}`
                  : " · Laga simulasi"}
              </p>
              <div className="cl-pc-statgrid" style={{ marginTop: 8 }}>
                <div className="cl-pc-stat"><b data-testid="pc-week-minutes">{lastWeek.minutes}</b><span>Menit main</span></div>
                <div className="cl-pc-stat"><b>{lastWeek.rating !== null ? lastWeek.rating.toFixed(1) : "—"}</b><span>Rating laga</span></div>
                <div className="cl-pc-stat"><b>{lastWeek.goals}</b><span>Gol</span></div>
                <div className="cl-pc-stat"><b>{lastWeek.assists}</b><span>Assist</span></div>
              </div>
              <ul className="cl-pc-log" style={{ marginTop: 10 }}>
                {lastWeek.events.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
                {Object.keys(lastWeek.trainingGains).length > 0 && (
                  <li>
                    Latihan:{" "}
                    {Object.entries(lastWeek.trainingGains)
                      .map(([k, g]) => `${ATTRIBUTE_LABELS[k as PlayerCareerAttrKey]} +${(g ?? 0).toFixed(1)}`)
                      .join(", ")}
                  </li>
                )}
                {Object.keys(lastWeek.attributeGains).length > 0 && (
                  <li>
                    Pengalaman laga:{" "}
                    {Object.entries(lastWeek.attributeGains)
                      .map(([k, g]) => `${ATTRIBUTE_LABELS[k as PlayerCareerAttrKey]} +${(g ?? 0).toFixed(1)}`)
                      .join(", ")}
                  </li>
                )}
                <li>
                  Hubungan pelatih {lastWeek.coachRelationshipDelta >= 0 ? "+" : ""}
                  {lastWeek.coachRelationshipDelta} · Moral{" "}
                  {lastWeek.moraleDelta >= 0 ? "+" : ""}
                  {lastWeek.moraleDelta}
                </li>
                {lastWeek.injured && (
                  <li>Cedera — absen {lastWeek.injuryWeeks} minggu.</li>
                )}
                {lastWeek.seasonEnded && <li>Musim berakhir — riwayat & penghargaan diperbarui.</li>}
              </ul>
            </div>
          )}
          {!lastTraining && !lastWeek && (
            <p className="cl-pc-muted">
              Belum ada latihan minggu ini. Pilih fokus + intensitas, lalu
              terapkan latihan atau jalankan satu minggu penuh.
            </p>
          )}
        </section>
      </div>

      {/* Konfirmasi jalankan minggu (ada laga tertunda yang akan hangus) */}
      <ConfirmDialog
        open={runWeekOpen}
        onConfirm={runWeek}
        onCancel={() => setRunWeekOpen(false)}
        title="Jalankan 1 Minggu?"
        message="Laga tertunda minggu ini belum diklaim — bila minggu dijalankan sekarang, laga itu hangus dan hasilnya hilang. Klaim atau batalkan laga di atas dulu bila ingin menyimpannya."
        confirmLabel="Ya, Jalankan 1 Minggu"
        testId="run-week-confirm-dialog"
        confirmTestId="pc-run-week-confirm"
      />
    </div>
  );
}
