// COACHLINE — Demo MatchState sintetis untuk stadium preview (Phase 2).
//
// BUKAN pertandingan nyata: 22 pemain bergerak mengikuti pola formasi
// 4-4-2 + bola berpindah antar pemain. Dipakai HANYA oleh
// /play/stadium-preview dan ReplayViewer. Tidak menyentuh engine live,
// tidak menghasilkan skor/karier. DILABELI di UI sebagai demo visual.

import type {
  BallState,
  MatchEvent,
  MatchState,
  PlayerState,
  TeamIndex,
} from "@/lib/engine/live/types";

export interface DemoTeam {
  name: string;
  /** Warna jersey (hex CSS). */
  color: string;
  /** Warna celana. */
  shortsColor: string;
}

const FORMATION_442: Array<[number, number]> = [
  [5, 34], // GK
  [18, 12],
  [18, 26],
  [18, 42],
  [18, 56],
  [38, 12],
  [38, 28],
  [38, 40],
  [38, 56],
  [62, 24],
  [62, 44],
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DemoHandle {
  /** Maju satu tick (dt detik) dan kembalikan state baru. */
  tick: (dtSeconds: number) => MatchState;
  /** State terakhir. */
  getState: () => MatchState;
  /** Suntik event gol demo (untuk menguji selebrasi + VAR overlay). */
  injectGoal: (team: TeamIndex) => void;
  /** Suntik event kartu merah demo (untuk menguji VAR overlay). */
  injectRed: (team: TeamIndex) => void;
}

export function createDemoMatch(
  home: DemoTeam = { name: "COACHLINE XI", color: "#16a34a", shortsColor: "#f8fafc" },
  away: DemoTeam = { name: "Tamu FC", color: "#dc2626", shortsColor: "#1e293b" },
  seed = 7,
): DemoHandle {
  const rng = mulberry32(seed);
  const players: PlayerState[] = [];
  const base: Array<{ x: number; y: number; phase: number; amp: number }> = [];

  for (let team = 0 as TeamIndex; team < 2; team++) {
    const flip = team === 0 ? 1 : -1;
    for (let i = 0; i < 11; i++) {
      const [fx, fy] = FORMATION_442[i];
      const x = team === 0 ? fx : 105 - fx;
      const y = fy;
      players.push({
        id: `demo-${team}-${i}`,
        team: team as TeamIndex,
        name: `Pemain ${team === 0 ? "H" : "A"}${i + 1}`,
        position: i === 0 ? "GK" : i < 5 ? "DF" : i < 9 ? "MF" : "FW",
        x,
        y,
        vx: 0,
        vy: 0,
        speed: 0,
        stamina: 90 + Math.floor(rng() * 10),
        hasBall: false,
      });
      base.push({ x, y, phase: rng() * Math.PI * 2, amp: 3 + rng() * 5 });
      void flip;
    }
  }

  let clock = 0;
  let ball: BallState = { x: 52.5, y: 34, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: "demo-0-7" };
  let score: [number, number] = [0, 0];
  let events: MatchEvent[] = [
    {
      id: "demo-kickoff",
      minute: 0,
      second: 0,
      type: "kickoff",
      description: "Kick-off demo visual",
    },
  ];
  let eventSeq = 1;
  let ballCarrier = 7; // indeks pemain home pembawa bola
  let carrierTeam: TeamIndex = 0;
  let passTimer = 0;
  let t = 0;

  const buildState = (): MatchState => ({
    clockSeconds: clock,
    phase: "playing",
    score: [...score] as [number, number],
    possession: carrierTeam,
    ball: { ...ball },
    players: players.map((p) => ({ ...p })),
    events: [...events],
    stats: {
      possession: [55, 45],
      shots: [score[0] + 2, score[1] + 1],
      shotsOnTarget: [score[0] + 1, score[1]],
      xG: [0.8 + score[0], 0.4 + score[1]],
      passAccuracy: [86, 82],
      tackles: [9, 11],
      interceptions: [6, 5],
      fouls: [4, 6],
      corners: [3, 2],
      offsides: [1, 0],
    },
  });

  const tick = (dt: number): MatchState => {
    t += dt;
    clock += dt;
    passTimer += dt;

    // Pemain: bergerak sinusoidal di sekitar posisi formasi, mengikuti bola.
    const ballPullX = (ball.x - 52.5) * 0.18;
    const ballPullY = (ball.y - 34) * 0.18;
    players.forEach((p, i) => {
      const b = base[i];
      const wobbleX = Math.sin(t * 0.5 + b.phase) * b.amp;
      const wobbleY = Math.cos(t * 0.4 + b.phase) * b.amp * 0.7;
      const tx = Math.min(103, Math.max(2, b.x + ballPullX + wobbleX));
      const ty = Math.min(66, Math.max(2, b.y + ballPullY + wobbleY));
      p.vx = (tx - p.x) / Math.max(dt, 0.01);
      p.vy = (ty - p.y) / Math.max(dt, 0.01);
      p.x += (tx - p.x) * Math.min(1, dt * 1.2);
      p.y += (ty - p.y) * Math.min(1, dt * 1.2);
      p.speed = Math.hypot(p.vx, p.vy);
      p.hasBall = p.id === ball.ownerId;
    });

    // Bola: mengikuti pembawa; tiap ~4 detik oper ke rekan terdekat.
    if (passTimer > 4) {
      passTimer = 0;
      const candidates = players
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p.team === carrierTeam && p.id !== ball.ownerId);
      const next = candidates[Math.floor(rng() * candidates.length)];
      if (next) {
        ball.ownerId = next.p.id;
        ballCarrier = next.i;
      }
    }
    const carrier = players[ballCarrier];
    if (carrier) {
      ball.x += (carrier.x + 0.4 - ball.x) * Math.min(1, dt * 6);
      ball.y += (carrier.y - ball.y) * Math.min(1, dt * 6);
      ball.z = 0;
    }
    return buildState();
  };

  const pushEvent = (ev: Omit<MatchEvent, "id">): void => {
    events = [
      ...events.slice(-29),
      { ...ev, id: `demo-ev-${eventSeq++}` },
    ];
  };

  return {
    tick,
    getState: buildState,
    injectGoal(team) {
      score = team === 0 ? [score[0] + 1, score[1]] : [score[0], score[1] + 1];
      const scorer = players.find((p) => p.team === team && p.position === "FW");
      pushEvent({
        minute: Math.floor(clock / 60),
        second: Math.floor(clock % 60),
        type: "goal",
        team,
        playerId: scorer?.id,
        description: `GOOOL! ${scorer?.name ?? "Penyerang"} mencetak gol untuk ${(team === 0 ? home : away).name}`,
        x: team === 0 ? 100 : 5,
        y: 34,
      });
    },
    injectRed(team) {
      const p = players.find((pl) => pl.team === team && pl.position === "DF");
      pushEvent({
        minute: Math.floor(clock / 60),
        second: Math.floor(clock % 60),
        type: "red",
        team,
        playerId: p?.id,
        description: `Kartu merah untuk ${p?.name ?? "pemain bertahan"} — VAR memeriksa insiden`,
        x: 55,
        y: 34,
      });
    },
  };
}
