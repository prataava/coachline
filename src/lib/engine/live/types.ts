// COACHLINE — Live match engine: tipe kontrak bersama (Gelombang 1).
//
// File ini MILIK agen ENGINE (lihat ~/workspace/coachline-phase2/COORDINATOR.md).
// Agen lain (Play Center, Coach Mode, Direct Play, Analysis) memakai tipe
// ini apa adanya — jangan membuat duplikat lokal.
//
// Lapangan: 105 x 68 meter, x [0,105], y [0,68]. Home menyerang +x di
// babak pertama; babak kedua arah serangan bertukar. Gawang: garis x=0 /
// x=105, mulut gawang y [30.34, 37.66] (lebar 7,32 m), tinggi 2,44 m.

import type { Player, PlayerAttributes } from "../../data/types";

export type TeamIndex = 0 | 1;

export type Difficulty =
  | "beginner"
  | "amateur"
  | "semipro"
  | "professional"
  | "worldclass"
  | "legendary";

export type Weather = "clear" | "rain" | "snow" | "wind";

export type MatchPhase =
  | "prematch"
  | "playing"
  | "paused"
  | "halftime"
  | "fulltime"
  | "extratime"
  | "penalties"
  | "ended";

export type MatchEventType =
  | "kickoff"
  | "goal"
  | "shot"
  | "save"
  | "blocked"
  | "foul"
  | "yellow"
  | "red"
  | "offside"
  | "corner"
  | "throwin"
  | "goalkick"
  | "freekick"
  | "penalty"
  | "substitution"
  | "halftime"
  | "fulltime"
  | "injury";

export interface PlayerState {
  id: string;
  team: TeamIndex;
  name: string;
  position: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Kecepatan sesaat (m/s). */
  speed: number;
  /** 0–100. */
  stamina: number;
  hasBall: boolean;
}

export interface BallState {
  x: number;
  y: number;
  /** Ketinggian (m). */
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Putaran (rad/s, sumbu vertikal) — memengaruhi lintasan (Magnus). */
  spin: number;
  ownerId: string | null;
}

export interface MatchEvent {
  id: string;
  minute: number;
  second: number;
  type: MatchEventType;
  team?: TeamIndex;
  playerId?: string;
  description: string;
  x?: number;
  y?: number;
}

export interface MatchStats {
  possession: [number, number];
  shots: [number, number];
  shotsOnTarget: [number, number];
  xG: [number, number];
  passAccuracy: [number, number];
  tackles: [number, number];
  interceptions: [number, number];
  fouls: [number, number];
  corners: [number, number];
  offsides: [number, number];
}

export interface MatchState {
  clockSeconds: number;
  phase: MatchPhase;
  score: [number, number];
  possession: TeamIndex | null;
  ball: BallState;
  players: PlayerState[];
  events: MatchEvent[];
  stats: MatchStats;
  /** Adu penalti (hanya saat phase "penalties" / setelahnya); null bila tidak ada. */
  shootout?: ShootoutSnapshot | null;
}

/**
 * Snapshot adu penalti untuk UI (Batch B4): skor penalti per tim, ronde,
 * penendang aktif + daftar tendangan. Diisi getState dari m.shootout.
 */
export interface ShootoutSnapshot {
  /** Skor adu penalti [home, away] (bukan skor agregat laga). */
  score: [number, number];
  /** Ronde berjalan (1 = lima penendang pertama, 6+ = sudden death). */
  round: number;
  /** Tim yang sedang menendang. */
  currentTeam: TeamIndex;
  /** Penendang aktif (null bila shootout selesai). */
  currentShooterId: string | null;
  /** Nama penendang aktif (di-resolve getState dari pemain). */
  currentShooterName: string | null;
  /** 'setup' = menuju titik; 'kick' = bola ditendang; 'done' = selesai. */
  stage: "setup" | "kick" | "done";
  /** Semua tendangan sejauh ini (urut kronologis). */
  kicks: ShootoutKick[];
}

// ---------------------------------------------------------------------------
// Taktik — nilai ternormalisasi 0..1 agar simulasi bisa membaca langsung.
// (Taktik Phase 1 memakai label "Rendah/Sedang/Tinggi"; konversi label ->
// Tactics ini dilakukan Wave 2 / Analysis, bukan di sini.)
// ---------------------------------------------------------------------------

export type Mentality =
  | "defensive"
  | "balanced"
  | "attacking"
  | "very-attacking";

export type TacklingStyle = "careful" | "normal" | "aggressive";

export interface Tactics {
  formation: string;
  mentality: Mentality;
  /** 0 = lambat, 1 = sangat cepat. */
  tempo: number;
  /** 0 = sempit, 1 = lebar. */
  width: number;
  /** 0 = operan pendek, 1 = operan langsung/panjang. */
  passingDirectness: number;
  /** 0 = tidak pressing, 1 = pressing ekstrem. */
  pressing: number;
  /** 0 = garis bertahan rendah, 1 = sangat tinggi. */
  defensiveLine: number;
  /** 0 = garis engagement rendah, 1 = tinggi. */
  lineOfEngagement: number;
  tackling: TacklingStyle;
  offsideTrap: boolean;
  counterPress: boolean;
  counterAttack: boolean;
  /** Kiper ikut menyerang saat tim menguasai bola di sepertiga akhir. */
  gkJoinAttack: boolean;
  /** 0 = santai, 1 = urgensi maksimal (tempo + pressing naik sementara). */
  urgency: number;
}

export function defaultTactics(formation = "4-4-2"): Tactics {
  return {
    formation,
    mentality: "balanced",
    tempo: 0.5,
    width: 0.5,
    passingDirectness: 0.4,
    pressing: 0.5,
    defensiveLine: 0.5,
    lineOfEngagement: 0.5,
    tackling: "normal",
    offsideTrap: false,
    counterPress: false,
    counterAttack: false,
    gkJoinAttack: false,
    urgency: 0.5,
  };
}

// ---------------------------------------------------------------------------
// Konfigurasi pertandingan
// ---------------------------------------------------------------------------

export interface TeamSetup {
  clubId: string;
  name: string;
  /** 11 ID pemain starter (urut slot formasi 0–10). */
  lineup: string[];
  bench: string[];
  formation: string;
  /**
   * Objek Player lengkap (starter + bench). Bila tidak diisi, engine
   * membuat pemain sintetis deterministik dari ID (atribut estimasi dari
   * hash ID + slot formasi) agar Quick Match tetap bisa jalan hanya
   * dengan ID. UI WAJIB memakai Player DB asli bila tersedia.
   */
  players?: Player[];
}

export interface MatchConfig {
  home: TeamSetup;
  away: TeamSetup;
  /** Taktik tim home (tim yang dikontrol coach / pemain manusia). */
  tactics: Tactics;
  /** Taktik tim away; default = defaultTactics(away.formation). */
  awayTactics?: Tactics;
  difficulty: Difficulty;
  /** Durasi regulasi (menit). Default 90. */
  durationMinutes: number;
  stadium: string;
  weather: Weather;
  /** Seed RNG — seed sama + input sama = hasil sama. */
  seed: number;
  /**
   * Perintah adaptasi lawan yang tercatat selama laga live (lihat
   * RecordedOpponentCommand). Diisi match shell saat full-time; dipakai
   * replay deterministik (src/lib/analysis/replay.ts) untuk menerapkan
   * perintah yang sama pada detik yang sama. Diabaikan createLiveMatch.
   * Kosong/absen = laga lama (sebelum perekaman) atau tanpa adaptasi.
   */
  opponentCommands?: RecordedOpponentCommand[];
  /**
   * Perintah PELATIH (tim home) yang tercatat selama laga live — team
   * talk pra-laga/jeda babak, tweak, shout, pergantian, tempo (lihat
   * RecordedOpponentCommand: bentuknya sama, hanya sisi yang beda).
   * Diisi match shell saat full-time; dipakai replay deterministik untuk
   * menerapkan perintah pelatih pada detik yang sama. Diabaikan
   * createLiveMatch. Kosong/absen = laga lama (sebelum perekaman) —
   * replay laga seperti itu tetap diverifikasi skornya dan jatuh ke
   * score-only bila menyimpang (mis. team talk jeda babak yang tidak
   * tercatat membuat replay AC Milan 4–0 Ajax jadi 0–2).
   */
  coachCommands?: RecordedOpponentCommand[];
  /** true = bila seri setelah extra time, lanjut adu penalti. */
  knockout?: boolean;
  /** 'coach' = semua pemain AI; 'direct' = pemain manusia mengontrol satu pemain. */
  mode?: "coach" | "direct";
  /**
   * Skala waktu simulasi: 1 = real-time. Coach Mode UI boleh menaikkan
   * (mis. 4 = 1 detik nyata = 4 detik pertandingan). Default 1.
   */
  timeScale?: number;
}

export type CoachCommandType =
  | "tweak"
  | "shout"
  | "substitution"
  | "tempo"
  | "pressing"
  | "mentality"
  | "formation"
  | "teamtalk";

export interface CoachCommand {
  type: CoachCommandType;
  payload: unknown;
}

/**
 * Perintah yang TERCATAT selama laga live — metadata replay, BUKAN input
 * engine: `createLiveMatch` mengabaikan field ini. Ditulis match shell
 * ke konfigurasi tersimpan saat full-time (`opponentCommands` untuk
 * adaptasi lawan, `coachCommands` untuk perintah pelatih) agar replay
 * deterministik bisa menerapkan perintah yang sama pada detik yang sama.
 * Tanpa ini, perintah adaptasi (khususnya team talk half-time yang
 * memutasi state: stamina +3 / pressing +0,1 / shout) membuat replay
 * menyimpang dari laga asli dan laporan analisis jatuh ke score-only.
 * Bentuk yang sama dipakai kedua sisi; yang membedakan hanyalah API
 * penerapnya (applyCoachCommand = tim home, applyOpponentCommand =
 * tim away).
 */
export interface RecordedOpponentCommand {
  /** Detik jam pertandingan (jam internal engine) saat perintah diterapkan live. */
  clockSeconds: number;
  command: CoachCommand;
}

export interface DirectInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  pass?: boolean;
  through?: boolean;
  shoot?: boolean;
  cross?: boolean;
  skill?: boolean;
  tackle?: boolean;
  slide?: boolean;
  switch?: boolean;
}

/** Input per tick dari Wave 2 (UI / jaringan multiplayer). */
export interface LiveInput {
  direct?: DirectInput;
  commands?: CoachCommand[];
}

// ---------------------------------------------------------------------------
// Tipe internal engine (tidak diekspos ke UI kecuali lewat getState).
// ---------------------------------------------------------------------------

/** Keadaan satu pemain di dalam simulasi (PlayerState + data internal). */
export interface SimPlayer extends PlayerState {
  attrs: PlayerAttributes;
  detail: string;
  slotIndex: number;
  /** Posisi dasar formasi (meter, sudah memperhitungkan arah serangan babak ini). */
  homeX: number;
  homeY: number;
  facingX: number;
  facingY: number;
  yellowCards: number;
  sentOff: boolean;
  onField: boolean;
  /** Waktu sim berikutnya pemain ini mengambil keputusan AI. */
  nextDecisionAt: number;
  /** Target pergerakan saat ini. */
  targetX: number;
  targetY: number;
  /** Target pergerakan saat ini adalah sprint. */
  targetSprint: boolean;
  controlled: boolean;
  /** Kiper sedang diving: target + sisa waktu. */
  diveX: number;
  diveY: number;
  diveT: number;
  /** ID pemain yang di-press / di-marking. */
  pressTargetId: string | null;
  markTargetId: string | null;
  /** Berada di posisi offside saat operan terakhir rekan dibuat. */
  offsideFlagged: boolean;
  skillCooldownUntil: number;
  /** Waktu sim terakhir pemain ini menyentuh bola. */
  lastTouchAt: number;
  /** Kecepatan lari maksimum saat ini (m/s, sudah termasuk stamina). */
  topSpeed: number;
}

export type DeadBallKind =
  | "kickoff"
  | "throwin"
  | "corner"
  | "goalkick"
  | "freekick"
  | "penalty";

export interface DeadBall {
  kind: DeadBallKind;
  team: TeamIndex;
  x: number;
  y: number;
  /** Sisa waktu setup (detik sim) sebelum eksekusi. */
  timer: number;
  executed: boolean;
  /** Untuk penalti: ID penendang. */
  shooterId?: string;
  /** Untuk free kick: apakah tendangan langsung ke gawang diizinkan. */
  directShot?: boolean;
}

export interface ShootoutKick {
  team: TeamIndex;
  shooterId: string;
  result: "goal" | "save" | "miss" | "pending";
}

export interface ShootoutState {
  kicks: ShootoutKick[];
  /** Skor adu penalti [home, away]. */
  score: [number, number];
  /** Tim yang sedang menendang. */
  currentTeam: TeamIndex;
  /** Penendang saat ini. */
  currentShooterId: string | null;
  /** 'setup' = pemain menuju titik; 'kick' = bola ditendang, tunggu hasil; 'done'. */
  stage: "setup" | "kick" | "done";
  timer: number;
  round: number;
}

/** Objek pertandingan live — dibuat createLiveMatch, dimutasi liveStep. */
export interface LiveMatch {
  config: MatchConfig;
  rngSeed: number;
  /** Detik sim sejak kickoff babak berjalan (jam pertandingan). */
  clockSeconds: number;
  phase: MatchPhase;
  /** Babak: 1 | 2 | 3 (ET 1) | 4 (ET 2). */
  half: 1 | 2 | 3 | 4;
  score: [number, number];
  /** Arah serangan per tim: +1 = menyerang +x, -1 = menyerang -x. */
  attackDir: [number, number];
  ball: BallState;
  players: SimPlayer[];
  bench: SimPlayer[][];
  events: MatchEvent[];
  /** Detik penguasaan bola per tim (untuk possession %). */
  possessionSeconds: [number, number];
  passesAttempted: [number, number];
  passesCompleted: [number, number];
  stats: MatchStats;
  tactics: [Tactics, Tactics];
  deadBall: DeadBall | null;
  shootout: ShootoutState | null;
  /** Timer advantage (detik) setelah pelanggaran ringan; 0 = tidak ada. */
  advantageTimer: number;
  advantageFoul: {
    team: TeamIndex;
    x: number;
    y: number;
    byPlayerId: string;
    victimId: string;
  } | null;
  /** Shout aktif: { jenis, sampai clockSeconds }. */
  activeShout: { kind: string; until: number } | null;
  /** Input direct terakhir (untuk pemain yang dikontrol). */
  pendingDirect: DirectInput | null;
  controlledPlayerId: string | null;
  /** ID pemain terakhir yang menyentuh bola. */
  lastTouchId: string | null;
  lastTouchTeam: TeamIndex | null;
  /** Info operan terakhir (untuk offside + akurasi). */
  lastPass: {
    passerId: string;
    team: TeamIndex;
    targetId: string | null;
    originX: number;
    originY: number;
    flaggedIds: string[];
    completed: boolean | null;
  } | null;
  /** Info tembakan terakhir yang masih dalam penerbangan. */
  lastShot: {
    shooterId: string;
    team: TeamIndex;
    xg: number;
    onTarget: boolean;
    resolved: boolean;
    /** Waktu sim tembakan dilakukan (untuk delay reaksi kiper). */
    at: number;
    /** Penalti (in-play atau shootout): kiper menebak sisi, bukan
     * membaca lintasan bola — tanpa ini kiper selalu dive ke arah
     * yang benar dan penalti mustahil gol. */
    penalty?: boolean;
  } | null;
  /** Penghitung event (ID deterministik ev-1, ev-2, ...). */
  eventCounter: number;
  /** Waktu sim internal (termasuk jeda antar babak) — penggerak AI. */
  simTime: number;
  /** Akumulator dt untuk substep fixed 1/60 detik. */
  accumulator: number;
  /** Posisi bola pada substep sebelumnya (untuk interpolasi titik keluar). */
  prevBallX: number;
  prevBallY: number;
  prevBallZ: number;
  /** Arah angin deterministik dari seed (-1..1 per sumbu). */
  windX: number;
  windY: number;
  /** Apakah kickoff babak ini sudah dieksekusi. */
  kickoffDone: boolean;
  /** Timer jeda half-time / antar fase (detik sim). */
  phaseTimer: number;
  /** Kartu merah sudah dikeluarkan? (debug/statistik) */
  redCards: number;
}
