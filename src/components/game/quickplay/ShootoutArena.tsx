// COACHLINE — Wave B2-F: Arena Adu Penalti mandiri (Quick Play).
//
// MEKANIK JUJUR (bukan hasil acak, bukan layar hasil karangan):
// Engine tidak punya entry point adu penalti mandiri — startShootout
// bersifat privat dan hanya berjalan saat laga knockout seri setelah
// extra time. Arena ini memakai API PUBLIK engine saja:
//  1. Laga knockout 2 menit ("laga jembatan", tidak ditonton) dijalankan
//     cepat dengan stepSubsteps; seed dicoba berurutan sampai laga itu
//     berakhir seri — lalu fase "penalties" engine dimulai.
//  2. Tiap tendangan dijalankan engine (liveStep): fisika bola +
//     finishing/composure penendang + tebakan kiper — hasilnya dibaca
//     dari LiveMatch.shootout, bukan dihitung sendiri.
//  3. Urutan penendang engine = urutan slot pemain lapangan, jadi XI
//     laga jembatan diurutkan ulang (orderLineupForShootout) agar 5
//     penendang pilihan menempati slot 1–5 (slot 0 tetap kiper).
// Bila 24 seed gagal seri, arena menampilkan itu dengan jujur + tombol
// ulangi — tidak pernah mengarang hasil. Aturan nyata: hanya pemain di
// lapangan (XI) yang boleh menendang.
"use client";

import { useEffect, useRef, useState } from "react";
import { createLiveMatch, getState, liveStep, stepSubsteps } from "@/lib/engine/live";
import type { LiveMatch, MatchConfig } from "@/lib/engine/live/types";
import { defaultTactics } from "@/lib/engine/live/types";
import type { Difficulty, Weather } from "@/lib/engine/live/types";
import type { Player } from "@/lib/data/types";
import {
  orderLineupForShootout,
  pickShootoutTakers,
  shootoutTakerScore,
} from "@/lib/game/quickplay";
import { formatScore } from "@/lib/game/format";

type Phase = "pick" | "hunting" | "shootout" | "done" | "no-draw";

interface KickView {
  team: 0 | 1;
  shooterName: string;
  result: string;
}

interface Snapshot {
  kicks: KickView[];
  score: [number, number];
  stage: string;
  round: number;
  currentShooterName: string;
  ball: { x: number; y: number };
  players: { id: string; team: number; x: number; y: number; name: string }[];
}

const MAX_HUNT_ATTEMPTS = 24;

export default function ShootoutArena({
  homeName,
  awayName,
  homeClubId,
  awayClubId,
  homeXI,
  awayXI,
  homeSquad,
  awaySquad,
  homeBenchIds,
  awayBenchIds,
  formation,
  stadium,
  weather,
  difficulty,
  onExit,
}: {
  homeName: string;
  awayName: string;
  homeClubId: string;
  awayClubId: string;
  homeXI: Player[];
  awayXI: Player[];
  homeSquad: Player[];
  awaySquad: Player[];
  homeBenchIds: string[];
  awayBenchIds: string[];
  formation: string;
  stadium: string;
  weather: Weather;
  difficulty: Difficulty;
  onExit: () => void;
}) {
  const [homeTakers, setHomeTakers] = useState<Player[]>(() =>
    pickShootoutTakers(homeXI),
  );
  const [awayTakers, setAwayTakers] = useState<Player[]>(() =>
    pickShootoutTakers(awayXI),
  );
  const [phase, setPhase] = useState<Phase>("pick");
  const [attempt, setAttempt] = useState(0);
  const [bridgeScore, setBridgeScore] = useState<[number, number] | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [running, setRunning] = useState(false);
  const matchRef = useRef<LiveMatch | null>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  const nameOf = (id: string): string =>
    [...homeSquad, ...awaySquad].find((p) => p.id === id)?.name ?? id;

  function snapshot(m: LiveMatch): Snapshot {
    const st = getState(m);
    const so = m.shootout;
    return {
      kicks: (so?.kicks ?? []).map((k) => ({
        team: k.team,
        shooterName: nameOf(k.shooterId),
        result: k.result,
      })),
      score: so ? [...so.score] as [number, number] : [0, 0],
      stage: so?.stage ?? "",
      round: so?.round ?? 1,
      currentShooterName: so?.currentShooterId
        ? nameOf(so.currentShooterId)
        : "—",
      ball: { x: st.ball.x, y: st.ball.y },
      players: st.players.map((p) => ({
        id: p.id,
        team: p.team,
        x: p.x,
        y: p.y,
        name: p.name,
      })),
    };
  }

  function buildConfig(seed: number): MatchConfig {
    const homeLineup = orderLineupForShootout(
      homeXI,
      homeTakers.map((p) => p.id),
    );
    const awayLineup = orderLineupForShootout(
      awayXI,
      awayTakers.map((p) => p.id),
    );
    return {
      home: {
        clubId: homeClubId,
        name: homeName,
        lineup: homeLineup,
        bench: homeBenchIds,
        formation,
        players: homeSquad,
      },
      away: {
        clubId: awayClubId,
        name: awayName,
        lineup: awayLineup,
        bench: awayBenchIds,
        formation,
        players: awaySquad,
      },
      tactics: defaultTactics(formation),
      awayTactics: defaultTactics(formation),
      difficulty,
      durationMinutes: 2,
      stadium,
      weather,
      seed,
      mode: "coach",
      knockout: true,
    };
  }

  async function startShootout() {
    if (homeTakers.length < 5 || awayTakers.length < 5) return;
    setPhase("hunting");
    setAttempt(0);
    const baseSeed = Math.floor(Math.random() * 1_000_000_000);
    for (let a = 0; a < MAX_HUNT_ATTEMPTS; a++) {
      if (cancelledRef.current) return;
      setAttempt(a + 1);
      const m = createLiveMatch(buildConfig(baseSeed + a * 7919));
      let drawn = false;
      for (let c = 0; c < 60; c++) {
        if (m.phase === "penalties") {
          drawn = true;
          break;
        }
        if (m.phase === "fulltime" || m.phase === "ended") break;
        stepSubsteps(m, 600);
      }
      if (drawn || m.phase === "penalties") {
        const so = m.shootout;
        setBridgeScore([
          m.score[0] - (so?.score[0] ?? 0),
          m.score[1] - (so?.score[1] ?? 0),
        ]);
        matchRef.current = m;
        setSnap(snapshot(m));
        setPhase("shootout");
        setRunning(true);
        return;
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    setPhase("no-draw");
  }

  useEffect(() => {
    if (!running || phase !== "shootout") return;
    const timer = window.setInterval(() => {
      const m = matchRef.current;
      if (!m) return;
      liveStep(m, 100 * speedRef.current);
      setSnap(snapshot(m));
      if (m.shootout?.stage === "done") {
        setRunning(false);
        const [h, a] = m.shootout.score;
        setWinner(
          h === a ? "Seri" : h > a ? homeName : awayName,
        );
        setPhase("done");
      }
    }, 100);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase]);

  function toggleTaker(team: 0 | 1, player: Player) {
    const list = team === 0 ? homeTakers : awayTakers;
    const setList = team === 0 ? setHomeTakers : setAwayTakers;
    if (list.some((p) => p.id === player.id)) {
      setList(list.filter((p) => p.id !== player.id));
    } else if (list.length < 5) {
      setList([...list, player]);
    }
  }

  function takerPicker(team: 0 | 1, xi: Player[], takers: Player[]) {
    const field = xi.filter((p) => p.position !== "GK");
    return (
      <div className="qp-shootout-team">
        <h3>{team === 0 ? homeName : awayName} — 5 penendang</h3>
        <ol className="qp-shootout-takers">
          {takers.map((p, i) => (
            <li key={p.id}>
              <span className="qp-shootout-order">{i + 1}</span>
              <span>{p.name}</span>
              <span className="qp-muted">
                Fin {p.attributes.finishing} · Com {p.attributes.composure}
              </span>
              <button
                type="button"
                onClick={() => toggleTaker(team, p)}
                className="qp-link"
                aria-label={`Hapus ${p.name} dari penendang`}
              >
                Hapus
              </button>
            </li>
          ))}
          {takers.length < 5 && (
            <li className="qp-muted">
              Pilih {5 - takers.length} penendang lagi dari daftar di bawah.
            </li>
          )}
        </ol>
        <ul className="qp-shootout-pool">
          {field
            .filter((p) => !takers.some((t) => t.id === p.id))
            .sort(
              (a, b) =>
                shootoutTakerScore(b) - shootoutTakerScore(a) ||
                b.overall - a.overall,
            )
            .map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={takers.length >= 5}
                  onClick={() => toggleTaker(team, p)}
                  className="qp-player"
                >
                  <span>
                    {p.number ? `#${p.number} ` : ""}
                    {p.name}{" "}
                    <span className="qp-muted">({p.detail})</span>
                  </span>
                  <span className="qp-ovr">{p.overall}</span>
                </button>
              </li>
            ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="qp-shootout cl-glass cl-anim-enter" data-testid="shootout-arena">
      <h3 className="qp-h3">Adu Penalti — 5 tendangan tiap tim</h3>
      <p className="qp-muted">
        Pilih 5 penendang tiap tim sesuai urutan. Hanya pemain di lapangan
        (XI) yang boleh menendang — seperti aturan nyata. Tiap tendangan
        dijalankan match engine (fisika bola, finishing + composure
        penendang, tebakan kiper), bukan hasil acak.
      </p>

      {phase === "pick" && (
        <>
          <div className="qp-shootout-pickers">
            {takerPicker(0, homeXI, homeTakers)}
            {takerPicker(1, awayXI, awayTakers)}
          </div>
          <div className="qp-shootout-actions">
            <button
              type="button"
              onClick={() => {
                setHomeTakers(pickShootoutTakers(homeXI));
                setAwayTakers(pickShootoutTakers(awayXI));
              }}
              className="qp-btn"
            >
              Penendang Otomatis
            </button>
            <button
              type="button"
              onClick={startShootout}
              disabled={homeTakers.length < 5 || awayTakers.length < 5}
              data-testid="shootout-start"
              className="qp-start qp-shootout-start"
            >
              ▶ MULAI ADU PENALTI
            </button>
          </div>
          <p className="qp-muted">
            Laga singkat 2 menit (tidak ditonton) dilewati cepat untuk
            mencapai adu penalti — seed dicoba sampai laga itu berakhir seri.
          </p>
        </>
      )}

      {phase === "hunting" && (
        <p data-testid="shootout-hunting">
          Mencari laga singkat yang berakhir seri… (percobaan ke-{attempt} dari{" "}
          {MAX_HUNT_ATTEMPTS})
        </p>
      )}

      {phase === "no-draw" && (
        <div data-testid="shootout-no-draw">
          <p>
            {MAX_HUNT_ATTEMPTS} laga singkat dicoba, tidak ada yang berakhir
            seri — jadi adu penalti tidak bisa dimulai. Tidak ada hasil yang
            dikarang.
          </p>
          <button
            type="button"
            onClick={startShootout}
            data-testid="shootout-retry"
            className="qp-btn qp-btn-primary"
          >
            Coba Lagi (seed baru)
          </button>
        </div>
      )}

      {(phase === "shootout" || phase === "done") && snap && (
        <div data-testid="shootout-live">
          <p className="qp-muted">
            Laga singkat berakhir{" "}
            {bridgeScore ? formatScore(bridgeScore[0], bridgeScore[1]) : "seri"}{" "}
            — lanjut adu penalti.
          </p>
          <div className="qp-shootout-score" data-testid="shootout-score">
            <span>{homeName}</span>
            <strong>
              {snap.score[0]} – {snap.score[1]}
            </strong>
            <span>{awayName}</span>
          </div>
          <p className="qp-shootout-round" data-testid="shootout-round">
            {phase === "done"
              ? "Adu penalti selesai"
              : `Ronde ${snap.round} dari 5 — penendang: ${snap.currentShooterName}`}
          </p>
          <div
            className="qp-shootout-scene"
            role="img"
            aria-label="Adegan adu penalti"
          >
            <div className="qp-shootout-goal" />
            {snap.players.map((p) => (
              <span
                key={p.id}
                className={`qp-shootout-dot ${p.team === 0 ? "qp-dot-home" : "qp-dot-away"}`}
                style={{
                  left: `${(p.x / 105) * 100}%`,
                  top: `${(p.y / 68) * 100}%`,
                }}
                title={p.name}
              />
            ))}
            <span
              className="qp-shootout-ball"
              style={{
                left: `${(snap.ball.x / 105) * 100}%`,
                top: `${(snap.ball.y / 68) * 100}%`,
              }}
            />
          </div>
          <div className="qp-shootout-controls">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              disabled={phase === "done"}
              className="qp-btn"
            >
              {running ? "⏸ Jeda" : "▶ Lanjut"}
            </button>
            {[1, 2, 4].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                aria-pressed={speed === s}
                className={`qp-btn ${speed === s ? "qp-btn-primary" : ""}`}
              >
                {s}x
              </button>
            ))}
          </div>
          <ol className="qp-shootout-kicks" data-testid="shootout-kicks">
            {snap.kicks.map((k, i) => (
              <li key={i} className={k.result === "goal" ? "is-goal" : "is-miss"}>
                <span>Tendangan {i + 1}</span>
                <strong>{k.shooterName}</strong>
                <span>
                  {k.result === "goal"
                    ? "GOL"
                    : k.result === "save"
                      ? "Diselamatkan kiper"
                      : "Melenceng"}
                </span>
              </li>
            ))}
            {snap.kicks.length === 0 && (
              <li className="qp-muted">Belum ada tendangan — tekan Lanjut.</li>
            )}
          </ol>
          {phase === "done" && (
            <p className="qp-shootout-winner" data-testid="shootout-winner">
              {winner === "Seri"
                ? "Adu penalti berakhir seri."
                : `Pemenang adu penalti: ${winner} (${snap.score[0]} – ${snap.score[1]})`}
            </p>
          )}
        </div>
      )}

      <button type="button" onClick={onExit} className="qp-link">
        ← Kembali ke persiapan laga
      </button>
    </div>
  );
}
