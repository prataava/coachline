// COACHLINE — Live match engine: simulasi pertandingan (orkestrator).
//
// Satu engine untuk Coach Mode, Direct Play, dan multiplayer.
// Headless + deterministik: semua keacakan lewat seed RNG; tidak ada
// Math.random() / Date.now() di jalur simulasi. Gol HANYA dari bola yang
// melewati garis gawang dalam simulasi fisik (rules.classifyOutOfBounds).
//
// Tick: fixed substep 1/60 detik. liveStep(match, dtMs, input) boleh
// dipanggil dengan dt berapa pun; sisanya diakumulasi.

import { estimateAttributes } from "../../data/attributes";
import { getFormation } from "../tactical-engine";
import type { Player, PlayerAttributes } from "../../data/types";
import {
  decideWithBall,
  difficultyParams,
  gkJoinAttackTarget,
  gkTarget,
  offBallTarget,
  paramsFor,
  type AiContext,
} from "./ai-teammate";
import {
  contestLooseBall,
  FIELD_LENGTH,
  FIELD_WIDTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_Y_CENTER,
  PENALTY_SPOT_DIST,
  resolvePlayerCollisions,
  stepBall,
  stepPlayerMovement,
  weatherFactors,
} from "./physics";
import { createRng, attr01, clamp, dist2d, type Rng } from "./rng";
import {
  cardDecision,
  classifyOutOfBounds,
  distanceToGoal,
  foulChance,
  inPenaltyArea,
  isOffsidePosition,
  offsideLine,
  tackleSuccessChance,
} from "./rules";
import { defaultTactics } from "./types";
import type {
  CoachCommand,
  DeadBall,
  DirectInput,
  LiveInput,
  LiveMatch,
  MatchConfig,
  MatchEvent,
  MatchEventType,
  MatchState,
  PlayerState,
  SimPlayer,
  Tactics,
  TeamIndex,
} from "./types";
import { expectedGoals, shotContext } from "./xg";

const SUBSTEP = 1 / 60;
const HALFTIME_SECONDS = 6; // jeda half-time dalam detik sim (dipercepat)
const PHASE_END_SECONDS = 2;
const DEAD_BALL_SETUP = 1.6;

/** Buat pemain sintetis deterministik dari ID + slot formasi. */
function synthPlayer(
  id: string,
  team: TeamIndex,
  slotIndex: number,
  position: string,
  detail: string,
): SimPlayer {
  const est = estimateAttributes({
    id,
    position: position as "GK" | "DF" | "MF" | "FW",
    detail,
    leagueId: null,
    age: 25,
  });
  return makeSimPlayer(id, id, team, slotIndex, position, detail, est.attributes, 80);
}

function makeSimPlayer(
  id: string,
  name: string,
  team: TeamIndex,
  slotIndex: number,
  position: string,
  detail: string,
  attrs: PlayerAttributes,
  stamina: number,
): SimPlayer {
  return {
    id, team, name, position,
    x: 0, y: 0, vx: 0, vy: 0, speed: 0, stamina, hasBall: false,
    attrs, detail, slotIndex,
    homeX: 0, homeY: 0, facingX: 1, facingY: 0,
    yellowCards: 0, sentOff: false, onField: false,
    nextDecisionAt: 0, targetX: 0, targetY: 0, targetSprint: false,
    controlled: false, diveX: 0, diveY: 0, diveT: 0,
    pressTargetId: null, markTargetId: null, offsideFlagged: false,
    skillCooldownUntil: 0, lastTouchAt: -10, topSpeed: 0,
  };
}

interface BuiltTeam {
  field: SimPlayer[];
  bench: SimPlayer[];
}

function buildTeam(
  setup: MatchConfig["home"],
  team: TeamIndex,
  attackDir: number,
): BuiltTeam {
  const formation = getFormation(setup.formation);
  const slots = formation?.slots ?? getFormation("4-4-2")!.slots;
  const byId = new Map<string, Player>();
  for (const p of setup.players ?? []) byId.set(p.id, p);

  const field: SimPlayer[] = [];
  for (let i = 0; i < 11; i++) {
    const id = setup.lineup[i] ?? `${setup.clubId}-p${i}`;
    const slot = slots[i] ?? slots[0];
    const real = byId.get(id);
    let sp: SimPlayer;
    if (real) {
      sp = makeSimPlayer(
        real.id, real.name, team, i, real.position, real.detail,
        real.attributes, real.fitness,
      );
    } else {
      sp = synthPlayer(id, team, i, slot.position, slot.detail);
    }
    const pos = slotToField(slot.x, slot.y, attackDir);
    sp.homeX = pos.x;
    sp.homeY = pos.y;
    // Kiper berdiri di garis gawang (~1 m), bukan 5 m di depannya
    // (slot formasi GK y=5 menempatkannya 5,25 m dari garis).
    if (sp.position === "GK") {
      const ownGoalX = attackDir > 0 ? 0 : FIELD_LENGTH;
      sp.homeX = attackDir > 0 ? ownGoalX + 1 : ownGoalX - 1;
    }
    sp.x = sp.homeX;
    sp.y = sp.homeY;
    sp.targetX = sp.homeX;
    sp.targetY = sp.homeY;
    sp.onField = true;
    sp.facingX = attackDir;
    field.push(sp);
  }
  const bench: SimPlayer[] = [];
  for (let i = 0; i < setup.bench.length; i++) {
    const id = setup.bench[i];
    const real = byId.get(id);
    let sp: SimPlayer;
    if (real) {
      sp = makeSimPlayer(
        real.id, real.name, team, 11 + i, real.position, real.detail,
        real.attributes, real.fitness,
      );
    } else {
      sp = synthPlayer(id, team, 11 + i, "MF", "CM");
    }
    sp.x = -3;
    sp.y = FIELD_WIDTH / 2;
    sp.onField = false;
    bench.push(sp);
  }
  return { field, bench };
}

/** Slot formasi (x 0–100 kiri→kanan, y 0–100 belakang→depan) -> meter lapangan. */
function slotToField(
  sx: number,
  sy: number,
  attackDir: number,
): { x: number; y: number } {
  const fx = (sy / 100) * FIELD_LENGTH;
  const fy = (sx / 100) * FIELD_WIDTH;
  return attackDir > 0
    ? { x: fx, y: fy }
    : { x: FIELD_LENGTH - fx, y: FIELD_WIDTH - fy };
}

function recomputeHomePositions(m: LiveMatch, team: TeamIndex): void {
  const formation = getFormation(m.tactics[team].formation);
  const slots = formation?.slots ?? getFormation("4-4-2")!.slots;
  for (const p of m.players) {
    if (p.team !== team || !p.onField) continue;
    const slot = slots[p.slotIndex] ?? slots[0];
    const pos = slotToField(slot.x, slot.y, m.attackDir[team]);
    p.homeX = pos.x;
    p.homeY = pos.y;
    // Kiper berdiri di garis gawang (~1 m), bukan 5 m di depannya
    // (slot formasi GK y=5 menempatkannya 5,25 m dari garis — posisi
    // itu membuatnya berdiri di jalur tembakan dan "menyelamatkan"
    // tanpa diving).
    if (p.position === "GK") {
      const ownGoalX = m.attackDir[team] > 0 ? 0 : FIELD_LENGTH;
      p.homeX =
        m.attackDir[team] > 0 ? ownGoalX + 1 : ownGoalX - 1;
    }
  }
}

// ---------------------------------------------------------------------------
// createLiveMatch
// ---------------------------------------------------------------------------

export function createLiveMatch(config: MatchConfig): LiveMatch {
  const rng = createRng(config.seed);
  const windX = rng.range(-1, 1);
  const windY = rng.range(-1, 1);
  const tactics: [Tactics, Tactics] = [
    { ...defaultTactics(config.home.formation), ...config.tactics },
    config.awayTactics
      ? { ...defaultTactics(config.away.formation), ...config.awayTactics }
      : defaultTactics(config.away.formation),
  ];

  const home = buildTeam(config.home, 0, 1);
  const away = buildTeam(config.away, 1, -1);
  const players = [...home.field, ...away.field];

  const m: LiveMatch = {
    config,
    rngSeed: config.seed,
    clockSeconds: 0,
    phase: "playing",
    half: 1,
    score: [0, 0],
    attackDir: [1, -1],
    ball: {
      x: FIELD_LENGTH / 2, y: FIELD_WIDTH / 2, z: 0,
      vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null,
    },
    players,
    bench: [home.bench, away.bench],
    events: [],
    possessionSeconds: [0, 0],
    passesAttempted: [0, 0],
    passesCompleted: [0, 0],
    stats: {
      possession: [50, 50], shots: [0, 0], shotsOnTarget: [0, 0],
      xG: [0, 0], passAccuracy: [0, 0], tackles: [0, 0],
      interceptions: [0, 0], fouls: [0, 0], corners: [0, 0],
      offsides: [0, 0],
    },
    tactics,
    deadBall: null,
    shootout: null,
    advantageTimer: 0,
    advantageFoul: null,
    activeShout: null,
    pendingDirect: null,
    controlledPlayerId: null,
    lastTouchId: null,
    lastTouchTeam: null,
    lastPass: null,
    lastShot: null,
    eventCounter: 0,
    simTime: 0,
    accumulator: 0,
    prevBallX: FIELD_LENGTH / 2,
    prevBallY: FIELD_WIDTH / 2,
    prevBallZ: 0,
    windX,
    windY,
    kickoffDone: false,
    phaseTimer: 0,
    redCards: 0,
  };

  // Kickoff babak 1 untuk home.
  setupKickoff(m, 0);
  return m;
}

/** RNG per match (WeakMap agar LiveMatch tetap data murni). */
const rngByMatch = new WeakMap<LiveMatch, Rng>();

function rngOf(m: LiveMatch): Rng {
  let r = rngByMatch.get(m);
  if (!r) {
    r = createRng(m.rngSeed);
    // Lewati dua draw angin yang dipakai createLiveMatch.
    r.next();
    r.next();
    rngByMatch.set(m, r);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

function pushEvent(
  m: LiveMatch,
  type: MatchEventType,
  description: string,
  opts?: { team?: TeamIndex; playerId?: string; x?: number; y?: number },
): void {
  m.eventCounter += 1;
  const minute = Math.floor(m.clockSeconds / 60);
  const second = Math.floor(m.clockSeconds % 60);
  const ev: MatchEvent = {
    id: `ev-${m.eventCounter}`,
    minute,
    second,
    type,
    description,
    ...(opts?.team !== undefined ? { team: opts.team } : {}),
    ...(opts?.playerId ? { playerId: opts.playerId } : {}),
    ...(opts?.x !== undefined ? { x: opts.x } : {}),
    ...(opts?.y !== undefined ? { y: opts.y } : {}),
  };
  m.events.push(ev);
}

function teamName(m: LiveMatch, team: TeamIndex): string {
  return team === 0 ? m.config.home.name : m.config.away.name;
}

function playerById(m: LiveMatch, id: string | null): SimPlayer | undefined {
  if (!id) return undefined;
  return (
    m.players.find((p) => p.id === id) ??
    m.bench[0].find((p) => p.id === id) ??
    m.bench[1].find((p) => p.id === id)
  );
}

function gkOf(m: LiveMatch, team: TeamIndex): SimPlayer | undefined {
  return m.players.find(
    (p) => p.team === team && p.position === "GK" && p.onField,
  );
}

function ownerOf(m: LiveMatch): SimPlayer | undefined {
  return playerById(m, m.ball.ownerId);
}

// ---------------------------------------------------------------------------
// Kickoff / reset posisi
// ---------------------------------------------------------------------------

function setupKickoff(m: LiveMatch, team: TeamIndex): void {
  // Semua pemain ke posisi formasi (di paruh sendiri saat kickoff).
  for (const p of m.players) {
    if (!p.onField) continue;
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.diveT = 0;
    p.offsideFlagged = false;
    p.hasBall = false;
    // Saat kickoff, pemain harus di paruh sendiri.
    const ownHalfMax = m.attackDir[p.team] > 0 ? FIELD_LENGTH / 2 - 1 : FIELD_LENGTH / 2 + 1;
    if (m.attackDir[p.team] > 0 && p.x > ownHalfMax) p.x = ownHalfMax;
    if (m.attackDir[p.team] < 0 && p.x < ownHalfMax) p.x = ownHalfMax;
    p.targetX = p.x;
    p.targetY = p.y;
  }
  const taker =
    m.players.find(
      (p) => p.team === team && p.onField && p.position === "FW",
    ) ??
    m.players.find((p) => p.team === team && p.onField && p.position === "MF");
  m.ball.x = FIELD_LENGTH / 2;
  m.ball.y = FIELD_WIDTH / 2;
  m.ball.z = 0;
  m.ball.vx = 0;
  m.ball.vy = 0;
  m.ball.vz = 0;
  m.ball.spin = 0;
  m.ball.ownerId = taker?.id ?? null;
  if (taker) {
    taker.x = FIELD_LENGTH / 2 - m.attackDir[team] * 0.6;
    taker.y = FIELD_WIDTH / 2;
    taker.hasBall = true;
  }
  m.deadBall = {
    kind: "kickoff",
    team,
    x: FIELD_LENGTH / 2,
    y: FIELD_WIDTH / 2,
    timer: 1.0,
    executed: false,
  };
  m.kickoffDone = false;
  m.lastPass = null;
  m.lastShot = null;
  pushEvent(m, "kickoff", `Kickoff ${teamName(m, team)}`, { team });
}

// ---------------------------------------------------------------------------
// Eksekusi aksi bola: operan, tembakan, crossing, sapuan
// ---------------------------------------------------------------------------

function ballSpeedTo(dist: number, kind: "pass" | "through" | "long"): number {
  if (kind === "long") return clamp(12 + dist * 0.5, 12, 28);
  if (kind === "through") return clamp(9 + dist * 0.45, 9, 23);
  return clamp(7 + dist * 0.35, 7, 19);
}

/** Error operan (meter, tegak lurus arah) dari atribut + tekanan + stamina + cuaca. */
function passErrorMeters(
  passer: SimPlayer,
  dist: number,
  pressure: number,
  weatherPassError: number,
): number {
  const pass01 = attr01(passer.attrs.passing, 50);
  // Tekanan lawan membuat operan jauh lebih tidak akurat — inilah cara
  // pressing tinggi memaksa kesalahan (operan terburu-buru dipotong).
  const base = 0.25 + (1 - pass01) * 1.0 + Math.max(0, 4 - pressure) * 0.4;
  const staminaFactor = passer.stamina < 30 ? 0.35 : 0;
  const distFactor = dist * 0.008;
  return (base + staminaFactor + distFactor) * weatherPassError;
}

function launchBall(
  m: LiveMatch,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  speed: number,
  arcZ: number,
  spin: number,
): void {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  const flightTime = d / Math.max(speed, 1);
  m.ball.vx = (dx / d) * speed;
  m.ball.vy = (dy / d) * speed;
  m.ball.vz = arcZ > 0 ? (2 * arcZ) / Math.max(flightTime, 0.2) : 0;
  m.ball.spin = spin;
  m.ball.ownerId = null;
}

function executePass(
  m: LiveMatch,
  passer: SimPlayer,
  target: SimPlayer,
  opts: { through?: boolean; cross?: boolean; long?: boolean },
): void {
  const rng = rngOf(m);
  const w = weatherFactors(m.config.weather);
  const dir = m.attackDir[passer.team];
  const lead = opts.through ? 0.55 : 0.25;
  let tx = target.x + target.vx * lead;
  let ty = target.y + target.vy * lead;
  if (opts.cross) {
    const gx = dir > 0 ? FIELD_LENGTH : 0;
    tx = gx - dir * (9 + rng.range(0, 4));
    ty = GOAL_Y_CENTER + rng.range(-6, 6);
  }
  const dist = dist2d(passer.x, passer.y, tx, ty);
  const opp = nearestOpponentOf(m, passer);
  const pressure = opp ? dist2d(passer.x, passer.y, opp.x, opp.y) : 99;
  const err = passErrorMeters(passer, dist, pressure, w.passError);
  const perp = rng.gaussian() * err;
  const dx = tx - passer.x;
  const dy = ty - passer.y;
  const d = Math.hypot(dx, dy) || 1;
  tx += (-dy / d) * perp;
  ty += (dx / d) * perp;

  // Catat operan untuk offside + akurasi.
  const flagged = computeOffsideFlags(m, passer);
  m.lastPass = {
    passerId: passer.id,
    team: passer.team,
    targetId: opts.cross ? null : target.id,
    originX: passer.x,
    originY: passer.y,
    flaggedIds: flagged,
    completed: null,
  };
  m.passesAttempted[passer.team] += 1;

  const kind = opts.long ? "long" : opts.through ? "through" : "pass";
  const speed = ballSpeedTo(dist, kind);
  launchBall(m, passer.x, passer.y, tx, ty, speed, opts.cross ? 3.2 : 0.4, rng.range(-2, 2));
  passer.hasBall = false;
  passer.lastTouchAt = m.simTime;
  m.lastTouchId = passer.id;
  m.lastTouchTeam = passer.team;
}

/** Pemain tim penyerang yang berada di posisi offside saat operan dibuat. */
function computeOffsideFlags(m: LiveMatch, passer: SimPlayer): string[] {
  const dir = m.attackDir[passer.team];
  // Tidak ada offside bila operan dari paruh sendiri.
  const inOppHalf =
    dir > 0 ? passer.x > FIELD_LENGTH / 2 : passer.x < FIELD_LENGTH / 2;
  if (!inOppHalf) return [];
  const line = offsideLine(m.players, (1 - passer.team) as TeamIndex, dir);
  const flagged: string[] = [];
  for (const q of m.players) {
    if (q.team !== passer.team || q.id === passer.id || !q.onField) continue;
    if (isOffsidePosition(q, passer.x, line, dir)) flagged.push(q.id);
  }
  return flagged;
}

function nearestOpponentOf(m: LiveMatch, p: SimPlayer): SimPlayer | null {
  let best: SimPlayer | null = null;
  let bestD = Infinity;
  for (const q of m.players) {
    if (q.team === p.team || !q.onField) continue;
    const d = dist2d(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

/** Pilih titik sasaran tembakan di gawang + eksekusi fisika tembakan. */
function executeShot(m: LiveMatch, shooter: SimPlayer): void {
  const rng = rngOf(m);
  const dir = m.attackDir[shooter.team];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  const distGoal = distanceToGoal(shooter.x, shooter.y, dir);

  // Blok tembakan: bek yang berdiri di antara penembak dan gawang bisa
  // memblok tembakan sebelum bola meluncur — tanpa ini, tembakan jarak
  // dekat dari kotak hampir selalu lolos dan gol jadi jauh di atas nyata.
  const toGoalX = gx - shooter.x;
  const toGoalY = GOAL_Y_CENTER - shooter.y;
  const goalDist = Math.hypot(toGoalX, toGoalY) || 1;
  const blockers = m.players.filter((q) => {
    if (q.team === shooter.team || !q.onField) return false;
    const bx = q.x - shooter.x;
    const by = q.y - shooter.y;
    const bd = Math.hypot(bx, by);
    if (bd > 3.5 || bd >= goalDist) return false;
    // Bek harus berada di jalur tembak (sudut kecil terhadap garis gawang).
    const dot = (toGoalX * bx + toGoalY * by) / (goalDist * bd);
    return dot > 0.7;
  });
  for (const b of blockers) {
    const blockP = 0.15 + attr01(b.attrs.tackling, 50) * 0.35;
    if (rng.chance(blockP)) {
      const xg = expectedGoals(
        shotContext(
          shooter.x, shooter.y, dir,
          nearestOpponentOf(m, shooter)
            ? dist2d(shooter.x, shooter.y, nearestOpponentOf(m, shooter)!.x, nearestOpponentOf(m, shooter)!.y)
            : 99,
          distGoal > 25 ? "long" : "open",
          shooter.speed < 5,
        ),
      );
      m.stats.shots[shooter.team] += 1;
      m.stats.xG[shooter.team] =
        Math.round((m.stats.xG[shooter.team] + xg) * 1000) / 1000;
      m.lastShot = null;
      pushEvent(m, "blocked", `${b.name} memblok tembakan ${shooter.name}`, {
        team: b.team, playerId: b.id, x: b.x, y: b.y,
      });
      // Bola terdefleksi dari bek — jadi bola liar di dekat kotak.
      m.ball.ownerId = null;
      shooter.hasBall = false;
      m.ball.vx = rng.range(-3, 3) - dir * rng.range(2, 5);
      m.ball.vy = rng.range(-6, 6);
      m.ball.vz = rng.range(1, 3);
      m.lastTouchId = b.id;
      m.lastTouchTeam = b.team;
      shooter.skillCooldownUntil = m.simTime + 2.5;
      return;
    }
  }

  const opp = nearestOpponentOf(m, shooter);
  const pressure = opp ? dist2d(shooter.x, shooter.y, opp.x, opp.y) : 99;
  const xg = expectedGoals(
    shotContext(shooter.x, shooter.y, dir, pressure, distGoal > 25 ? "long" : "open", shooter.speed < 5),
  );

  // Sasaran: salah satu sudut gawang (prefer tiang jauh).
  const farPost = shooter.y < GOAL_Y_CENTER ? 1 : -1;
  const side = rng.chance(0.65) ? farPost : -farPost;
  const targetY = GOAL_Y_CENTER + side * (GOAL_HALF_WIDTH - rng.range(0.4, 1.1));
  const targetZ = rng.range(0.3, 1.7);

  // Error arah dari atribut + tekanan + stamina + keseimbangan.
  const fin01 = attr01(shooter.attrs.finishing, 50);
  const sht01 = attr01(shooter.attrs.shooting, 50);
  const comp01 = attr01(shooter.attrs.composure, 50);
  const bal01 = attr01(shooter.attrs.balance, 50);
  const errSd =
    0.3 +
    (1 - fin01) * 0.9 +
    (1 - sht01) * 0.5 +
    (1 - comp01) * 0.4 +
    (1 - bal01) * 0.3 +
    Math.max(0, 2.5 - pressure) * 0.18 +
    (shooter.stamina < 30 ? 0.45 : 0);
  const ty = targetY + rng.gaussian() * errSd;
  const tz = Math.max(0.1, targetZ + rng.gaussian() * errSd * 0.4);

  const speed = clamp(15 + sht01 * 7 + distGoal * 0.1, 15, 28);
  const dx = gx - shooter.x;
  const dy = ty - shooter.y;
  const d = Math.hypot(dx, dy) || 1;
  const flightTime = d / speed;
  // vz agar bola tiba di ketinggian tz (kompensasi gravitasi).
  const vz = (tz - 0 + 0.5 * 9.81 * flightTime * flightTime) / flightTime;

  m.ball.vx = (dx / d) * speed;
  m.ball.vy = (dy / d) * speed;
  m.ball.vz = vz;
  m.ball.spin = rng.range(-1.5, 1.5);
  m.ball.ownerId = null;
  shooter.hasBall = false;
  shooter.lastTouchAt = m.simTime;
  // Cooldown tembakan: cegah spam tembakan dari rebound beruntun.
  shooter.skillCooldownUntil = m.simTime + 2.5;
  m.lastTouchId = shooter.id;
  m.lastTouchTeam = shooter.team;

  // Apakah lintasan (tanpa kiper) tepat sasaran?
  const tCross = (gx - shooter.x) / m.ball.vx;
  const yAt = shooter.y + m.ball.vy * tCross;
  const zAt = 0 + m.ball.vz * tCross - 0.5 * 9.81 * tCross * tCross;
  const onTarget =
    Math.abs(yAt - GOAL_Y_CENTER) <= GOAL_HALF_WIDTH && zAt < GOAL_HEIGHT && zAt > 0;
  m.stats.shots[shooter.team] += 1;
  if (onTarget) m.stats.shotsOnTarget[shooter.team] += 1;
  m.stats.xG[shooter.team] = Math.round((m.stats.xG[shooter.team] + xg) * 1000) / 1000;
  m.lastShot = {
    shooterId: shooter.id,
    team: shooter.team,
    xg,
    onTarget,
    resolved: false,
    at: m.simTime,
  };
  pushEvent(m, "shot", `${shooter.name} menembak (xG ${xg.toFixed(2)})`, {
    team: shooter.team,
    playerId: shooter.id,
    x: shooter.x,
    y: shooter.y,
  });
}

function executeClear(m: LiveMatch, p: SimPlayer): void {
  const rng = rngOf(m);
  const dir = m.attackDir[p.team];
  const tx = clamp(p.x + dir * rng.range(25, 40), 2, FIELD_LENGTH - 2);
  const ty = clamp(p.y + rng.range(-15, 15), 4, FIELD_WIDTH - 4);
  launchBall(m, p.x, p.y, tx, ty, 24, 2.5, rng.range(-1, 1));
  p.hasBall = false;
  p.lastTouchAt = m.simTime;
  m.lastTouchId = p.id;
  m.lastTouchTeam = p.team;
  m.lastPass = null;
}

// ---------------------------------------------------------------------------
// Keputusan AI per pemain (staggered, tiap reaction detik)
// ---------------------------------------------------------------------------

function aiContext(m: LiveMatch): AiContext {
  return {
    players: m.players,
    ball: m.ball,
    attackDir: m.attackDir,
    tactics: m.tactics,
    awayParams: difficultyParams(m.config.difficulty),
    homeParams: difficultyParams("professional"),
    directMode: m.config.mode === "direct",
    controlledPlayerId: m.controlledPlayerId,
    rng: rngOf(m),
    simTime: m.simTime,
    weatherPassError: weatherFactors(m.config.weather).passError,
  };
}

function updatePlayerDecision(m: LiveMatch, p: SimPlayer, ctx: AiContext): void {
  const params = paramsFor(p, ctx);
  // Interval keputusan: pembawa bola butuh waktu menilai (0,5–0,9 detik),
  // pemain tanpa bola bereaksi lebih cepat.
  const interval = p.hasBall ? params.reaction * 2.2 : params.reaction;
  p.nextDecisionAt = m.simTime + interval * (0.8 + rngOf(m).next() * 0.4);

  if (!p.onField || p.sentOff) return;
  if (m.deadBall && !m.deadBall.executed) {
    positionForDeadBall(m, p);
    return;
  }

  // Kiper.
  if (p.position === "GK") {
    const join = gkJoinAttackTarget(p, ctx);
    if (join) {
      p.targetX = join.x;
      p.targetY = join.y;
      p.targetSprint = true;
      return;
    }
    // Tembakan sedang meluncur ke gawang: kiper DIAM di posisinya dan
    // mengandalkan dive (updateGoalkeeperSave) — bukan menggeser lateral
    // mengikuti bola, karena geseran itu menempatkannya di jalur bola
    // dan "menyelamatkan" tanpa diving.
    const shot = m.lastShot;
    if (
      shot && !shot.resolved && m.ball.ownerId === null &&
      m.simTime - shot.at < 0.6 &&
      Math.sign(m.ball.vx) === -m.attackDir[p.team]
    ) {
      p.targetX = p.x;
      p.targetY = p.y;
      p.targetSprint = false;
      return;
    }
    const g = gkTarget(p, ctx);
    p.targetX = g.x;
    p.targetY = g.y;
    p.targetSprint = false;
    return;
  }

  // Pembawa bola -> putuskan aksi.
  if (m.ball.ownerId === p.id) {
    const action = decideWithBall(p, ctx);
    applyAiAction(m, p, action);
    return;
  }

  // Bola lepas dan dekat: kejar bola.
  if (m.ball.ownerId === null && m.ball.z < 1.5) {
    const d = dist2d(p.x, p.y, m.ball.x, m.ball.y);
    const nearestOwn = m.players
      .filter((q) => q.team === p.team && q.onField && q.id !== p.id)
      .every((q) => dist2d(q.x, q.y, m.ball.x, m.ball.y) >= d);
    if (d < 12 && (nearestOwn || d < 3)) {
      p.targetX = m.ball.x + m.ball.vx * 0.25;
      p.targetY = m.ball.y + m.ball.vy * 0.25;
      p.targetSprint = d > 4;
      return;
    }
  }

  // Operan sedang menuju saya: sambut bola.
  if (
    m.lastPass?.targetId === p.id &&
    m.ball.ownerId === null &&
    m.ball.z < 2
  ) {
    p.targetX = clamp(m.ball.x + m.ball.vx * 0.3, 1, FIELD_LENGTH - 1);
    p.targetY = clamp(m.ball.y + m.ball.vy * 0.3, 1, FIELD_WIDTH - 1);
    p.targetSprint = dist2d(p.x, p.y, m.ball.x, m.ball.y) > 5;
    return;
  }

  // Tanpa bola: posisi formasi / pressing / marking.
  const t = offBallTarget(p, ctx);
  p.targetX = t.x;
  p.targetY = t.y;
  p.targetSprint = t.sprint;
  // Penyerang/gelandang menahan posisi agar tetap onside saat tim
  // menguasai bola (berlaku untuk SEMUA cabang offBallTarget, termasuk
  // lari ke depan — garis dihitung dari posisi bek saat ini).
  const owner = ownerOf(m);
  if (
    owner &&
    owner.team === p.team &&
    (p.position === "FW" || p.position === "MF")
  ) {
    const dir = m.attackDir[p.team];
    const line = offsideLine(m.players, (1 - p.team) as TeamIndex, dir);
    if (line !== null) {
      const inOppHalf =
        dir > 0 ? p.targetX > FIELD_LENGTH / 2 : p.targetX < FIELD_LENGTH / 2;
      if (inOppHalf) {
        p.targetX =
          dir > 0
            ? Math.min(p.targetX, line - 10)
            : Math.max(p.targetX, line + 10);
      }
    }
  }

  // Tekel: bila sangat dekat dengan pembawa bola lawan.
  const carrier = ownerOf(m);
  if (carrier && carrier.team !== p.team && m.ball.ownerId !== null) {
    const d = dist2d(p.x, p.y, carrier.x, carrier.y);
    if (d < 1.3 && p.skillCooldownUntil <= m.simTime) {
      const tackle = decideTackleAttempt(m, p, carrier);
      if (tackle) attemptTackle(m, p, carrier, tackle === "slide");
    }
  }
}

function decideTackleAttempt(
  m: LiveMatch,
  defender: SimPlayer,
  carrier: SimPlayer,
): "stand" | "slide" | null {
  const rng = rngOf(m);
  const tac = m.tactics[defender.team];
  const aggressive =
    tac.tackling === "aggressive" || m.activeShout?.kind === "get-stuck-in";
  // Tekel adalah aksi yang disengaja, bukan spam tiap 0,25 detik.
  // Lebih agresif saat pembawa bola menggiring cepat ke gawang.
  // (Final third diukur dari arah serang PEMBAWA bola.)
  const carrierDir = m.attackDir[carrier.team];
  const carrierInFinalThird =
    carrierDir > 0
      ? carrier.x > FIELD_LENGTH * 0.66
      : carrier.x < FIELD_LENGTH * 0.33;
  const base =
    0.3 +
    tac.pressing * 0.35 +
    (aggressive ? 0.15 : 0) +
    (carrier.speed > 5 ? 0.2 : 0) +
    (carrierInFinalThird ? 0.15 : 0);
  const inOwnBox =
    inPenaltyArea(defender.x, defender.y, defender.team === 0 ? 0 : 105);
  // Jangan slide sembrono di kotak sendiri.
  if (inOwnBox) return rng.chance(base * 0.4) ? "stand" : null;
  if (!rng.chance(base)) return null;
  if (rng.chance(aggressive ? 0.4 : 0.18)) return "slide";
  return "stand";
}

function applyAiAction(
  m: LiveMatch,
  p: SimPlayer,
  action: ReturnType<typeof decideWithBall>,
): void {
  switch (action.type) {
    case "pass":
    case "through": {
      const target = playerById(m, action.targetId);
      if (target) executePass(m, p, target, { through: action.type === "through" });
      break;
    }
    case "shoot":
      executeShot(m, p);
      break;
    case "cross": {
      const target =
        m.players.find(
          (q) => q.team === p.team && q.onField && q.position === "FW",
        ) ?? p;
      executePass(m, p, target, { cross: true });
      break;
    }
    case "clear":
      executeClear(m, p);
      break;
    case "dribble":
      p.targetX = action.tx;
      p.targetY = action.ty;
      p.targetSprint = action.sprint;
      break;
    case "hold":
    default:
      p.targetX = p.x;
      p.targetY = p.y;
      p.targetSprint = false;
      break;
  }
}

// ---------------------------------------------------------------------------
// Posisi saat bola mati (set-piece setup)
// ---------------------------------------------------------------------------

function positionForDeadBall(m: LiveMatch, p: SimPlayer): void {
  const db = m.deadBall;
  if (!db) return;
  const dir = m.attackDir[db.team];
  const oppGoalX = dir > 0 ? FIELD_LENGTH : 0;

  // Penendang ke titik bola.
  const taker = pickSetPieceTaker(m, db);
  if (taker && taker.id === p.id) {
    if (db.kind === "penalty") {
      p.targetX = oppGoalX - dir * PENALTY_SPOT_DIST;
      p.targetY = GOAL_Y_CENTER;
    } else {
      p.targetX = db.x;
      p.targetY = db.y;
    }
    p.targetSprint = false;
    return;
  }

  if (db.kind === "penalty") {
    // Kiper di garis; pemain lain di luar kotak.
    if (p.position === "GK" && p.team !== db.team) {
      p.targetX = dir > 0 ? FIELD_LENGTH - 0.8 : 0.8;
      p.targetY = GOAL_Y_CENTER;
    } else {
      p.targetX = clamp(p.homeX, 30, FIELD_LENGTH - 30);
      p.targetY = p.homeY;
    }
    p.targetSprint = false;
    return;
  }

  if (db.kind === "corner" || (db.kind === "freekick" && isNearOppBox(m, db))) {
    if (p.team === db.team) {
      // Penyerang masuk kotak (kecuali 2 pemain jaga belakang).
      if (p.position === "FW" || p.position === "MF") {
        p.targetX = oppGoalX - dir * (6 + ((p.slotIndex * 7) % 10));
        p.targetY = GOAL_Y_CENTER + (((p.slotIndex * 5) % 12) - 6);
      } else {
        p.targetX = p.homeX;
        p.targetY = p.homeY;
      }
    } else {
      // Bertahan: jaga kotak + tiang.
      if (p.position === "DF" || p.position === "GK") {
        p.targetX = oppGoalX - dir * (4 + ((p.slotIndex * 3) % 8));
        p.targetY = GOAL_Y_CENTER + (((p.slotIndex * 7) % 14) - 7);
      } else {
        p.targetX = clamp(oppGoalX - dir * 22, 5, FIELD_LENGTH - 5);
        p.targetY = p.homeY;
      }
    }
    p.targetSprint = false;
    return;
  }

  // Kickoff / throw-in / goalkick / freekick jauh: kembali ke formasi,
  // tapi saat kickoff semua harus di paruh sendiri.
  let tx = p.homeX;
  if (db.kind === "kickoff") {
    const ownHalfMax =
      m.attackDir[p.team] > 0 ? FIELD_LENGTH / 2 - 1 : FIELD_LENGTH / 2 + 1;
    if (m.attackDir[p.team] > 0 && tx > ownHalfMax) tx = ownHalfMax;
    if (m.attackDir[p.team] < 0 && tx < ownHalfMax) tx = ownHalfMax;
  }
  p.targetX = tx;
  p.targetY = p.homeY;
  p.targetSprint = false;
}

function isNearOppBox(m: LiveMatch, db: DeadBall): boolean {
  const dir = m.attackDir[db.team];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  return Math.abs(gx - db.x) < 32;
}

/** Penendang set-piece: atribut setPieces/finishing tertinggi di tim. */
function pickSetPieceTaker(m: LiveMatch, db: DeadBall): SimPlayer | undefined {
  const cands = m.players.filter(
    (p) => p.team === db.team && p.onField && p.position !== "GK",
  );
  if (cands.length === 0) return undefined;
  if (db.kind === "penalty") {
    return cands.reduce((best, p) =>
      p.attrs.finishing + p.attrs.setPieces > best.attrs.finishing + best.attrs.setPieces ? p : best,
    );
  }
  if (db.kind === "freekick" && isNearOppBox(m, db)) {
    return cands.reduce((best, p) =>
      p.attrs.setPieces > best.attrs.setPieces ? p : best,
    );
  }
  // Corner / throw-in / goalkick / kickoff: pemain terdekat titik.
  return cands.reduce((best, p) => {
    const d = dist2d(p.x, p.y, db.x, db.y);
    const bd = dist2d(best.x, best.y, db.x, db.y);
    return d < bd ? p : best;
  });
}

// ---------------------------------------------------------------------------
// Direct input
// ---------------------------------------------------------------------------

export function applyDirectInput(m: LiveMatch, input: DirectInput): void {
  m.pendingDirect = { ...input };
}

function ensureControlledPlayer(m: LiveMatch): SimPlayer | undefined {
  const owner = ownerOf(m);
  if (owner && owner.team === 0 && owner.onField) {
    m.controlledPlayerId = owner.id;
    return owner;
  }
  const current = playerById(m, m.controlledPlayerId);
  if (current && current.onField && current.team === 0) return current;
  // Bila bertahan: pemain home terdekat bola.
  let best: SimPlayer | undefined;
  let bestD = Infinity;
  for (const p of m.players) {
    if (p.team !== 0 || !p.onField || p.position === "GK") continue;
    const d = dist2d(p.x, p.y, m.ball.x, m.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  m.controlledPlayerId = best?.id ?? null;
  return best;
}

function applyPendingDirect(m: LiveMatch): void {
  const input = m.pendingDirect;
  if (!input || m.config.mode !== "direct") return;
  if (m.deadBall && !m.deadBall.executed) {
    m.pendingDirect = null;
    return;
  }
  const p = ensureControlledPlayer(m);
  if (!p) {
    m.pendingDirect = null;
    return;
  }
  for (const q of m.players) q.controlled = q.id === p.id;

  const mx = clamp(input.moveX, -1, 1);
  const my = clamp(input.moveY, -1, 1);
  const mag = Math.hypot(mx, my);
  if (mag > 0.05) {
    p.targetX = clamp(p.x + (mx / Math.max(mag, 1)) * 12, 0, FIELD_LENGTH);
    p.targetY = clamp(p.y + (my / Math.max(mag, 1)) * 12, 0, FIELD_WIDTH);
    p.targetSprint = input.sprint;
  } else {
    p.targetX = p.x;
    p.targetY = p.y;
    p.targetSprint = false;
  }

  const hasBall = m.ball.ownerId === p.id;
  if (input.switch) {
    // Ganti ke rekan home terdekat bola.
    let best: SimPlayer | undefined;
    let bestD = Infinity;
    for (const q of m.players) {
      if (q.team !== 0 || !q.onField || q.id === p.id) continue;
      const d = dist2d(q.x, q.y, m.ball.x, m.ball.y);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    if (best) m.controlledPlayerId = best.id;
  }
  if (hasBall) {
    if (input.shoot) executeShot(m, p);
    else if (input.cross) {
      const target =
        m.players.find((q) => q.team === 0 && q.onField && q.position === "FW") ?? p;
      executePass(m, p, target, { cross: true });
    } else if (input.through) {
      const target = bestThroughTarget(m, p);
      if (target) executePass(m, p, target, { through: true });
    } else if (input.pass) {
      const target = bestPassTargetDirect(m, p);
      if (target) executePass(m, p, target, {});
    } else if (input.skill && p.skillCooldownUntil <= m.simTime) {
      // Skill move: akselerasi singkat ke arah hadap + biaya stamina.
      p.vx += p.facingX * 3.5;
      p.vy += p.facingY * 3.5;
      p.stamina = clamp(p.stamina - 4, 0, 100);
      p.skillCooldownUntil = m.simTime + 3;
    }
  } else {
    if (input.tackle || input.slide) {
      const carrier = ownerOf(m);
      if (carrier && carrier.team !== 0) {
        const d = dist2d(p.x, p.y, carrier.x, carrier.y);
        if (d < (input.slide ? 2.2 : 1.6)) {
          attemptTackle(m, p, carrier, !!input.slide);
        }
      }
    }
  }
  m.pendingDirect = null;
}

function bestPassTargetDirect(m: LiveMatch, p: SimPlayer): SimPlayer | null {
  const dir = m.attackDir[0];
  let best: SimPlayer | null = null;
  let bestScore = -Infinity;
  for (const q of m.players) {
    if (q.team !== 0 || q.id === p.id || !q.onField || q.position === "GK") continue;
    const d = dist2d(p.x, p.y, q.x, q.y);
    if (d > 45) continue;
    const progress = (q.x - p.x) * dir;
    const s = progress * 0.1 - d * 0.02 + attr01(q.attrs.positioning, 50);
    if (s > bestScore) {
      bestScore = s;
      best = q;
    }
  }
  return best;
}

function bestThroughTarget(m: LiveMatch, p: SimPlayer): SimPlayer | null {
  const dir = m.attackDir[0];
  let best: SimPlayer | null = null;
  let bestScore = -Infinity;
  for (const q of m.players) {
    if (q.team !== 0 || q.id === p.id || !q.onField) continue;
    const fwd = (q.x - p.x) * dir;
    if (fwd < 5 || fwd > 35) continue;
    const s = fwd * 0.1;
    if (s > bestScore) {
      bestScore = s;
      best = q;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Tekel & pelanggaran
// ---------------------------------------------------------------------------

function attemptTackle(
  m: LiveMatch,
  tackler: SimPlayer,
  carrier: SimPlayer,
  slide: boolean,
): void {
  const rng = rngOf(m);
  tackler.skillCooldownUntil = m.simTime + 2.5;
  const dx = carrier.x - tackler.x;
  const dy = carrier.y - tackler.y;
  const d = Math.hypot(dx, dy) || 1;
  // Dari belakang = arah tekel searah lari carrier (carrier membelakangi).
  const carrierMoving = carrier.speed > 1;
  const fromBehind =
    carrierMoving &&
    (carrier.vx * dx + carrier.vy * dy) / (carrier.speed * d) > 0.5;
  const successP = tackleSuccessChance({ tackler, carrier, slide, fromBehind });
  if (rng.chance(successP)) {
    // Berhasil: bola lepas ke arah tim tackler.
    m.stats.tackles[tackler.team] += 1;
    carrier.hasBall = false;
    const dir = m.attackDir[tackler.team];
    m.ball.vx = dir * rng.range(2, 5) + rng.range(-2, 2);
    m.ball.vy = rng.range(-3, 3);
    m.ball.vz = 0.3;
    m.ball.ownerId = null;
    m.lastTouchId = tackler.id;
    m.lastTouchTeam = tackler.team;
    m.lastPass = null;
    // Tackler langsung menguasai bila sangat dekat.
    if (dist2d(tackler.x, tackler.y, m.ball.x, m.ball.y) < 1.2) {
      takePossession(m, tackler);
    }
    return;
  }
  // Gagal: kemungkinan pelanggaran.
  const tac = m.tactics[tackler.team];
  const aggressive =
    tac.tackling === "aggressive" || m.activeShout?.kind === "get-stuck-in";
  let foulP = foulChance({ tackler, slide, fromBehind, aggressive });
  if (m.activeShout?.kind === "calm-down") foulP *= 0.5;
  if (rng.chance(foulP)) {
    commitFoul(m, tackler, carrier, { slide, fromBehind });
  } else {
    // Lolos tanpa pelanggaran tapi kehilangan posisi sejenak.
    tackler.targetX = tackler.x;
    tackler.targetY = tackler.y;
    tackler.nextDecisionAt = m.simTime + 0.6;
  }
}

function commitFoul(
  m: LiveMatch,
  fouler: SimPlayer,
  victim: SimPlayer,
  opts: { slide: boolean; fromBehind: boolean },
): void {
  const rng = rngOf(m);
  m.stats.fouls[fouler.team] += 1;
  const dir = m.attackDir[victim.team];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  const inBox = inPenaltyArea(m.ball.x, m.ball.y, gx === 0 ? 0 : 105);
  const deniesChance =
    distanceToGoal(victim.x, victim.y, dir) < 22 &&
    m.players.filter(
      (q) => q.team === fouler.team && q.onField && q.position !== "GK" &&
        Math.abs(gx - q.x) < Math.abs(gx - victim.x),
    ).length === 0;
  pushEvent(m, "foul", `${fouler.name} melanggar ${victim.name}`, {
    team: fouler.team,
    playerId: fouler.id,
    x: m.ball.x,
    y: m.ball.y,
  });

  // Kartu.
  const card = cardDecision({
    slide: opts.slide,
    fromBehind: opts.fromBehind,
    inBox,
    deniesClearChance: deniesChance,
    alreadyYellow: fouler.yellowCards > 0,
    roll: rng.next(),
  });
  if (card === "yellow" || card === "red") {
    applyCard(m, fouler, card);
  }

  // Pelanggaran di kotak penalti tim bertahan -> penalti.
  if (inBox && fouler.team !== victim.team) {
    awardPenalty(m, victim.team, victim);
    return;
  }

  // Advantage: pelanggaran ringan, korban masih menguasai bola dan maju.
  const victimKeepsBall = m.ball.ownerId === victim.id;
  const movingForward =
    victim.vx * dir > 1 || dist2d(victim.x, victim.y, gx, GOAL_Y_CENTER) < 30;
  if (victimKeepsBall && movingForward && card === "none" && !deniesChance) {
    m.advantageTimer = 2.5;
    m.advantageFoul = {
      team: victim.team,
      x: m.ball.x,
      y: m.ball.y,
      byPlayerId: fouler.id,
      victimId: victim.id,
    };
    return;
  }

  // Langsung: free kick untuk tim korban.
  awardFreeKick(m, victim.team, m.ball.x, m.ball.y);
}

function applyCard(m: LiveMatch, p: SimPlayer, card: "yellow" | "red"): void {
  if (card === "yellow") {
    p.yellowCards += 1;
    if (p.yellowCards >= 2) {
      pushEvent(m, "red", `${p.name} kartu merah (kuning kedua)`, {
        team: p.team, playerId: p.id,
      });
      sendOff(m, p);
      return;
    }
    pushEvent(m, "yellow", `${p.name} kartu kuning`, {
      team: p.team, playerId: p.id,
    });
  } else {
    pushEvent(m, "red", `${p.name} kartu merah`, {
      team: p.team, playerId: p.id,
    });
    sendOff(m, p);
  }
}

function sendOff(m: LiveMatch, p: SimPlayer): void {
  p.sentOff = true;
  p.onField = false;
  p.hasBall = false;
  if (m.ball.ownerId === p.id) {
    m.ball.ownerId = null;
    m.ball.vx = 0;
    m.ball.vy = 0;
  }
  p.x = -3;
  p.y = FIELD_WIDTH / 2;
  m.redCards += 1;
}

function awardFreeKick(m: LiveMatch, team: TeamIndex, x: number, y: number): void {
  stopBall(m);
  m.deadBall = {
    kind: "freekick",
    team,
    x: clamp(x, 1, FIELD_LENGTH - 1),
    y: clamp(y, 1, FIELD_WIDTH - 1),
    timer: DEAD_BALL_SETUP,
    executed: false,
    directShot: true,
  };
  pushEvent(m, "freekick", `Tendangan bebas ${teamName(m, team)}`, {
    team, x, y,
  });
}

function awardPenalty(m: LiveMatch, team: TeamIndex, victim?: SimPlayer): void {
  stopBall(m);
  const dir = m.attackDir[team];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  const shooter =
    victim ??
    m.players
      .filter((p) => p.team === team && p.onField && p.position !== "GK")
      .reduce((best, p) =>
        p.attrs.finishing > best.attrs.finishing ? p : best,
      );
  m.deadBall = {
    kind: "penalty",
    team,
    x: gx - dir * PENALTY_SPOT_DIST,
    y: GOAL_Y_CENTER,
    timer: DEAD_BALL_SETUP + 0.6,
    executed: false,
    shooterId: shooter?.id,
  };
  pushEvent(m, "penalty", `Penalti untuk ${teamName(m, team)}`, { team });
}

function stopBall(m: LiveMatch): void {
  m.ball.vx = 0;
  m.ball.vy = 0;
  m.ball.vz = 0;
  m.ball.ownerId = null;
  m.advantageTimer = 0;
  m.advantageFoul = null;
}

// ---------------------------------------------------------------------------
// Penguasaan bola, intersep, sundulan
// ---------------------------------------------------------------------------

function takePossession(m: LiveMatch, p: SimPlayer): void {
  // Offside: penerima yang ditandai saat operan dibuat.
  if (m.lastPass && m.lastPass.team === p.team && m.lastPass.passerId !== p.id) {
    if (m.lastPass.flaggedIds.includes(p.id)) {
      m.stats.offsides[p.team] += 1;
      pushEvent(m, "offside", `${p.name} offside`, {
        team: p.team, playerId: p.id, x: p.x, y: p.y,
      });
      m.lastPass = null;
      awardFreeKick(m, (1 - p.team) as TeamIndex, p.x, p.y);
      return;
    }
    if (m.lastPass.completed === null) {
      // Rekan mana pun yang menerima operan = operan berhasil.
      m.lastPass.completed = true;
      m.passesCompleted[p.team] += 1;
    }
  }
  m.ball.ownerId = p.id;
  m.ball.x = p.x + p.facingX * 0.55;
  m.ball.y = p.y + p.facingY * 0.55;
  m.ball.z = 0;
  m.ball.vx = p.vx;
  m.ball.vy = p.vy;
  m.ball.vz = 0;
  p.hasBall = true;
  p.lastTouchAt = m.simTime;
  // Waktu kontrol bola: pemain butuh 0,5–1,3 detik untuk menguasai bola
  // sebelum memutuskan aksi berikutnya (bergantung first touch). Tanpa
  // ini, pembawa bola mengoper/menembak instan dan pertahanan tidak
  // pernah sempat menutup — tempo jadi tidak realistis.
  const controlDelay = 0.5 + (1 - attr01(p.attrs.firstTouch, 50)) * 0.8;
  p.nextDecisionAt = Math.max(p.nextDecisionAt, m.simTime + controlDelay);
  // Selama mengontrol bola, pemain tetap bergerak (dribble ke depan),
  // bukan berdiri diam jadi sasaran tekel.
  if (p.position !== "GK") {
    const dir = m.attackDir[p.team];
    p.targetX = clamp(p.x + dir * 6, 2, FIELD_LENGTH - 2);
    p.targetY = clamp(p.y + (p.y < GOAL_Y_CENTER ? 2 : -2), 2, FIELD_WIDTH - 2);
    p.targetSprint = false;
  }
  m.lastTouchId = p.id;
  m.lastTouchTeam = p.team;
  if (m.lastShot && !m.lastShot.resolved && m.lastShot.team !== p.team) {
    m.lastShot.resolved = true;
  }
}

function handleLooseBall(m: LiveMatch): void {
  const ball = m.ball;
  if (ball.ownerId !== null) return;
  if (m.deadBall && !m.deadBall.executed) return;
  if (m.phase === "penalties" && m.shootout?.stage !== "kick") return;

  // Pemain yang baru menendang bola tidak boleh langsung merebutnya
  // kembali (bola mulai dari kakinya) — jendela 0,5 detik.
  const justKicked = (q: SimPlayer): boolean =>
    q.id === m.lastTouchId && m.simTime - q.lastTouchAt < 0.5;

  // Intersep: lawan dekat bola yang melaju.
  // Tembakan keras yang tepat sasaran HANYA bisa dihentikan kiper lewat
  // mekanisme penyelamatan (dive) — bukan dipotong mentah oleh siapa pun.
  const liveShot =
    m.lastShot && !m.lastShot.resolved && m.lastShot.onTarget;
  const shotSpeed = Math.hypot(ball.vx, ball.vy);
  if (ball.z < 2 && shotSpeed > 6 && !(liveShot && shotSpeed > 16)) {
    const rng = rngOf(m);
    for (const q of m.players) {
      if (!q.onField) continue;
      if (justKicked(q)) continue;
      if (m.lastTouchTeam !== null && q.team === m.lastTouchTeam) continue;
      if (m.lastPass && q.team === m.lastPass.team) continue;
      if (dist2d(q.x, q.y, ball.x, ball.y) < 1.6) {
        // Peluang per substep kecil — bola hanya lewat sesaat.
        const p = attr01(q.attrs.anticipation, 50) * 0.02 + 0.01;
        if (rng.chance(p)) {
          m.stats.interceptions[q.team] += 1;
          if (m.lastPass) m.lastPass.completed = false;
          takePossession(m, q);
          return;
        }
      }
    }
  }

  // Sundulan: bola udara dijangkau kepala — hanya bila bola tidak terlalu
  // kencang (tembakan keras tidak bisa disundul).
  if (ball.z >= 1.0 && ball.z <= 2.8 && Math.hypot(ball.vx, ball.vy) < 14) {
    const rng = rngOf(m);
    for (const q of m.players) {
      if (!q.onField) continue;
      if (justKicked(q)) continue;
      if (q.skillCooldownUntil > m.simTime) continue;
      if (dist2d(q.x, q.y, ball.x, ball.y) < 0.9) {
        const jumpReach = 1.0 + attr01(q.attrs.jumping, 50) * 1.6;
        if (ball.z <= jumpReach && rng.chance(0.35 + attr01(q.attrs.heading, 50) * 0.4)) {
          q.skillCooldownUntil = m.simTime + 1.5;
          headerBall(m, q);
          return;
        }
      }
    }
  }

  // Kontrol bola tanah.
  if (ball.z > 0.6) return;
  // (liveShot / shotSpeed sudah dihitung di atas untuk blok intersep.)
  if (liveShot && shotSpeed > 16) return;
  // Target operan menjangkau lebih jauh (1,5 m) — ia mengharapkan bola.
  const near = m.players.filter((q) => {
    if (!q.onField || justKicked(q)) return false;
    const reach = m.lastPass?.targetId === q.id ? 1.5 : 1.1;
    return ball.z <= 2.6 && dist2d(q.x, q.y, ball.x, ball.y) < reach;
  });
  if (near.length === 0) return;
  if (near.length === 1) {
    const q = near[0];
    // Target operan yang mengharapkan bola: lebih mudah mengontrol.
    const intended = m.lastPass?.targetId === q.id;
    if (shotSpeed < (intended ? 19 : 13)) {
      // Penerima yang dijaga ketat bisa gagal mengontrol umpan lunak —
      // operan ke striker yang ditempel bek bukan jaminan.
      if (intended) {
        const marker = m.players.find(
          (r) =>
            r.team !== q.team &&
            r.onField &&
            dist2d(r.x, r.y, q.x, q.y) < 1.5,
        );
        if (marker && rngOf(m).chance(0.25)) {
          ball.vx *= 0.3;
          ball.vy *= 0.3;
          ball.vx += rngOf(m).range(-2, 2);
          ball.vy += rngOf(m).range(-2, 2);
          return;
        }
      }
      takePossession(m, q);
      return;
    }
    // Bola keras: peluang kontrol dari first touch / ball control.
    const controlP = clamp(
      0.25 + attr01(q.attrs.firstTouch, 50) * 0.5 + attr01(q.attrs.ballControl, 50) * 0.25 + (intended ? 0.2 : 0),
      0.1, 0.97,
    );
    if (rngOf(m).chance(controlP)) takePossession(m, q);
    else {
      ball.vx *= 0.35;
      ball.vy *= 0.35;
      ball.vx += rngOf(m).range(-2, 2);
      ball.vy += rngOf(m).range(-2, 2);
    }
    return;
  }
  if (shotSpeed < 10) {
    const winner = contestLooseBall(ball, near, rngOf(m).next);
    if (winner) takePossession(m, winner);
  }
}

function headerBall(m: LiveMatch, p: SimPlayer): void {
  const rng = rngOf(m);
  const dir = m.attackDir[p.team];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  const distGoal = distanceToGoal(p.x, p.y, dir);
  m.lastTouchId = p.id;
  m.lastTouchTeam = p.team;
  if (distGoal < 14 && rng.chance(0.35 + attr01(p.attrs.heading, 50) * 0.3)) {
    // Sundulan ke gawang.
    const targetY = GOAL_Y_CENTER + rng.range(-2.5, 2.5);
    const speed = 12 + attr01(p.attrs.heading, 50) * 6;
    launchBall(m, p.x, p.y, gx, targetY, speed, 0.8, 0);
    m.stats.shots[p.team] += 1;
    m.lastShot = {
      shooterId: p.id, team: p.team,
      xg: expectedGoals(shotContext(p.x, p.y, dir, 5, "header", true)),
      onTarget: true, resolved: false, at: m.simTime,
    };
    return;
  }
  // Sundulan operan ke rekan / sapuan ke depan.
  const mates = m.players.filter(
    (q) => q.team === p.team && q.onField && q.id !== p.id && q.position !== "GK",
  );
  const target = mates.length > 0 ? rng.pick(mates) : null;
  if (target && rng.chance(0.6)) {
    launchBall(m, p.x, p.y, target.x, target.y, 12, 1.2, 0);
  } else {
    launchBall(
      m, p.x, p.y,
      clamp(p.x + dir * 25, 2, FIELD_LENGTH - 2),
      clamp(p.y + rng.range(-10, 10), 3, FIELD_WIDTH - 3),
      16, 2, 0,
    );
  }
}

// ---------------------------------------------------------------------------
// Kiper: penyelamatan (dive)
// ---------------------------------------------------------------------------

function updateGoalkeeperSave(m: LiveMatch, dt: number): void {
  const shot = m.lastShot;
  if (!shot || shot.resolved || !shot.onTarget) return;
  const gk = gkOf(m, (1 - shot.team) as TeamIndex);
  if (!gk || !gk.onField) return;
  const ball = m.ball;
  if (ball.ownerId !== null) {
    shot.resolved = true;
    return;
  }
  const dir = m.attackDir[shot.team];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  const movingTowardGoal =
    (dir > 0 && ball.vx > 3) || (dir < 0 && ball.vx < -3);
  if (!movingTowardGoal) return;
  const distToGoal = Math.abs(gx - ball.x);
  if (distToGoal > 28) return;

  // Titik prediksi bola melewati garis gawang.
  const tCross = (gx - ball.x) / ball.vx;
  if (tCross < 0 || tCross > 2.5) return;
  const yAt = ball.y + ball.vy * tCross;
  const zAt = ball.z + ball.vz * tCross - 0.5 * 9.81 * tCross * tCross;
  if (Math.abs(yAt - GOAL_Y_CENTER) > GOAL_HALF_WIDTH + 0.6 || zAt > GOAL_HEIGHT + 0.4) {
    shot.resolved = true;
    return;
  }

  // Delay reaksi kiper dari reflexes + difficulty (lawan).
  // Kiper membaca arah tembakan (antisipasi), jadi delay lebih pendek
  // daripada reaksi murni — kalau tidak, tembakan sudut dekat mustahil
  // diselamatkan dan konversi gol jadi jauh di atas sepak bola nyata.
  const params =
    gk.team === 1
      ? difficultyParams(m.config.difficulty)
      : difficultyParams("professional");
  // Skala reflexes khusus kiper: 30 (lemah) -> 0, 60 (rata-rata) -> 0,5,
  // 90 (elite) -> 1. attr01(.,50) memetakan 50 -> 0 sehingga kiper
  // rata-rata jadi yang terlemah — itu yang membuat gol 90 menit naik.
  const reflex01 = clamp(((gk.attrs.reflexes ?? 50) - 30) / 60, 0, 1);
  // Reaksi lebih bergantung pada reflexes: kiper lemah (reflexes rendah)
  // benar-benar lambat, kiper bagus benar-benar cepat.
  const reactionDelay = params.gkReaction * 0.7 + (1 - reflex01) * 0.4;
  if (m.simTime - shot.at < reactionDelay) return;

  // Dive: gerak cepat ke titik prediksi (kecepatan dive ~7–12,5 m/s,
  // sangat bergantung reflexes).
  // Selama diving, pergerakan normal di-skip (lihat substep).
  // PENALTI: kiper dive ke sisi yang ditebaknya (gk.targetY, diset saat
  // eksekusi), BUKAN ke titik prediksi — kalau tidak kiper selalu tahu
  // arah bola dan penalti mustahil gol.
  const diveSpeed = 7 + reflex01 * 5.5;
  const diveTargetY = shot.penalty ? gk.targetY : yAt;
  const dx = gx - gk.x;
  const dy = diveTargetY - gk.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.05) {
    const step = Math.min(d, diveSpeed * dt);
    gk.x += (dx / d) * step;
    gk.y += (dy / d) * step;
    gk.diveT = 0.5;
  }
  // Penyelamatan: kiper cukup dekat dengan bola saat bola tiba.
  const ballDist = Math.hypot(ball.x - gk.x, ball.y - gk.y);
  const reach = 0.9 + reflex01 * 0.8;
  if (ballDist < reach && ball.z < 2.3 && distToGoal < 6) {
    const rng = rngOf(m);
    shot.resolved = true;
    pushEvent(m, "save", `${gk.name} menyelamatkan tembakan`, {
      team: gk.team, playerId: gk.id, x: gk.x, y: gk.y,
    });
    // Tepis JAUH dari gawang agar tidak jadi rebound beruntun.
    // Kadang tepis ke belakang melewati garis -> sepak pojok.
    if (rng.chance(0.25)) {
      ball.vx = dir * rng.range(2, 5);
      ball.vy = (ball.y < GOAL_Y_CENTER ? -1 : 1) * rng.range(6, 10);
    } else {
      ball.vx = -dir * rng.range(7, 11);
      ball.vy = rng.range(-8, 8);
    }
    ball.vz = rng.range(2, 4);
    ball.spin = rng.range(-2, 2);
    m.lastTouchId = gk.id;
    m.lastTouchTeam = gk.team;
    // Saat adu penalti, penyelamatan = tendangan gagal.
    if (m.phase === "penalties" && m.shootout?.stage === "kick") {
      resolveShootoutKick(m, "save");
    }
  }
}

// ---------------------------------------------------------------------------
// Bola keluar & set-piece
// ---------------------------------------------------------------------------

function checkOutOfBounds(m: LiveMatch): void {
  const ball = m.ball;
  if (ball.ownerId !== null) return;
  if (m.deadBall && !m.deadBall.executed) return;
  if (m.phase === "penalties") return; // ditangani logika shootout
  // Interpolasi titik tepat saat bola melewati garis (posisi saat ini bisa
  // sudah 0,4 m melewati garis karena substep) — tembakan 10 cm di dalam
  // tiang tidak boleh disebut keluar.
  const px = m.prevBallX;
  const py = m.prevBallY;
  const pz = m.prevBallZ;
  let cx = ball.x;
  let cy = ball.y;
  let cz = ball.z;
  const crossedX = ball.x < 0 || ball.x > FIELD_LENGTH;
  const crossedY = ball.y < 0 || ball.y > FIELD_WIDTH;
  if (!crossedX && !crossedY) return;
  let tX = Infinity;
  let tY = Infinity;
  if (crossedX) {
    const line = ball.x > FIELD_LENGTH ? FIELD_LENGTH : 0;
    tX = (line - px) / (ball.x - px);
  }
  if (crossedY) {
    const line = ball.y > FIELD_WIDTH ? FIELD_WIDTH : 0;
    tY = (line - py) / (ball.y - py);
  }
  if (tX <= tY) {
    const line = ball.x > FIELD_LENGTH ? FIELD_LENGTH : 0;
    const t = clamp(tX, 0, 1);
    cx = line + (ball.x > FIELD_LENGTH ? 0.01 : -0.01);
    cy = py + t * (ball.y - py);
    cz = pz + t * (ball.z - pz);
  } else {
    const line = ball.y > FIELD_WIDTH ? FIELD_WIDTH : 0;
    const t = clamp(tY, 0, 1);
    cx = px + t * (ball.x - px);
    cy = line + (ball.y > FIELD_WIDTH ? 0.01 : -0.01);
    cz = pz + t * (ball.z - pz);
  }
  const out = classifyOutOfBounds(
    cx, cy, cz,
    m.lastTouchTeam,
    m.lastTouchTeam !== null ? m.attackDir[m.lastTouchTeam] : 1,
  );
  if (out.kind === "none") return;

  if (out.kind === "goal") {
    // Tim pencetak = tim yang menyerang ke arah garis gawang yang
    // dilewati, BUKAN tim lastTouch. Sebelumnya onGoal memakai
    // lastTouchTeam: tepisan kiper ke gawang sendiri (save 25% ke
    // belakang, simulation.ts ~1615) tercatat sebagai gol UNTUK tim
    // kiper dengan pencetak kiper itu sendiri — skor dan pencetak
    // sama-sama salah (kasus live: Slonina, Schmeichel).
    const crossedLeft = cx <= 0;
    const scoringTeam = (m.attackDir[0] === (crossedLeft ? -1 : 1)
      ? 0
      : 1) as TeamIndex;
    onGoal(m, scoringTeam);
    return;
  }
  if (out.kind === "corner" && out.team !== null) {
    m.stats.corners[out.team] += 1;
    pushEvent(m, "corner", `Sepak pojok ${teamName(m, out.team)}`, {
      team: out.team, x: out.x, y: out.y,
    });
    setupDeadBall(m, "corner", out.team, out.x, out.y);
    return;
  }
  if (out.kind === "goalkick" && out.team !== null) {
    pushEvent(m, "goalkick", `Tendangan gawang ${teamName(m, out.team)}`, {
      team: out.team, x: out.x, y: out.y,
    });
    setupDeadBall(m, "goalkick", out.team, out.x === 0 ? 5.5 : FIELD_LENGTH - 5.5, clamp(out.y, 15, FIELD_WIDTH - 15));
    return;
  }
  if (out.kind === "throwin" && out.team !== null) {
    pushEvent(m, "throwin", `Lemparan ke dalam ${teamName(m, out.team)}`, {
      team: out.team, x: out.x, y: out.y,
    });
    setupDeadBall(m, "throwin", out.team, out.x, out.y);
  }
}

function setupDeadBall(
  m: LiveMatch,
  kind: DeadBall["kind"],
  team: TeamIndex,
  x: number,
  y: number,
): void {
  stopBall(m);
  m.ball.x = clamp(x, 0.5, FIELD_LENGTH - 0.5);
  m.ball.y = clamp(y, 0.5, FIELD_WIDTH - 0.5);
  m.ball.z = 0;
  m.lastPass = null;
  m.lastShot = null;
  m.deadBall = {
    kind, team,
    x: m.ball.x, y: m.ball.y,
    timer: kind === "corner" ? DEAD_BALL_SETUP + 0.6 : DEAD_BALL_SETUP,
    executed: false,
  };
}

/**
 * Jendela atribusi gol ke penembak (detik sim): tembakan tepat sasaran
 * yang berujung gol — langsung atau lewat tepisan/defleksi kiper/bek —
 * dikreditkan ke penembak. Di luar jendela, gol dianggap fase baru.
 */
const GOAL_SHOT_WINDOW_SECONDS = 4;

/**
 * Pilih pencetak gol permainan terbuka — kiper TIDAK PERNAH dicatat
 * sebagai pencetak gol:
 * 1. Tembakan tepat sasaran tim pencetak yang masih segar -> penembak
 *    (termasuk bila bola masuk lewat tepisan kiper — di sepak bola
 *    nyata itu gol penembak, bukan gol kiper).
 * 2. Sentuhan terakhir pemain lapangan tim pencetak -> pemain itu.
 * 3. Tidak terlacak -> undefined (gol tim tanpa nama) — jangan mengarang
 *    nama, khususnya bukan kiper.
 * `viaShot` = gol dikreditkan ke penembak (bukan gol bunuh diri).
 */
function pickGoalScorer(
  m: LiveMatch,
  scoringTeam: TeamIndex,
): { scorer?: SimPlayer; viaShot: boolean } {
  const shot = m.lastShot;
  if (
    shot &&
    shot.team === scoringTeam &&
    shot.onTarget &&
    m.simTime - shot.at <= GOAL_SHOT_WINDOW_SECONDS
  ) {
    const shooter = playerById(m, shot.shooterId);
    if (shooter && shooter.position !== "GK") {
      return { scorer: shooter, viaShot: true };
    }
  }
  const lastTouch = playerById(m, m.lastTouchId);
  if (
    lastTouch &&
    lastTouch.team === scoringTeam &&
    lastTouch.position !== "GK"
  ) {
    return { scorer: lastTouch, viaShot: false };
  }
  return { scorer: undefined, viaShot: false };
}

function onGoal(m: LiveMatch, scoringTeam: TeamIndex | null): void {
  if (scoringTeam === null) return;
  m.score[scoringTeam] += 1;
  if (m.lastShot) m.lastShot.resolved = true;
  const { scorer, viaShot } = pickGoalScorer(m, scoringTeam);
  const lastTouch = playerById(m, m.lastTouchId);
  // Gol bunuh diri: sentuhan terakhir dari tim yang kebobolan dan gol
  // tidak dikreditkan ke penembak (tanpa tembakan tepat sasaran yang
  // segar). Nama pelaku tetap ditulis di teks agar jelas, tapi TANPA
  // playerId — tidak masuk statistik gol pemain mana pun, dan kiper
  // tidak tercatat mencetak gol.
  const ownGoal =
    lastTouch !== undefined && lastTouch.team !== scoringTeam && !viaShot;
  pushEvent(
    m, "goal",
    `GOL ${teamName(m, scoringTeam)}${scorer ? ` — ${scorer.name}` : ""}${ownGoal ? ` (gol bunuh diri ${lastTouch.name})` : ""} (${m.score[0]}-${m.score[1]})`,
    { team: scoringTeam, playerId: scorer?.id, x: m.ball.x, y: m.ball.y },
  );
  // Kickoff untuk tim yang kebobolan.
  setupKickoff(m, (1 - scoringTeam) as TeamIndex);
}

function executeDeadBall(m: LiveMatch): void {
  const db = m.deadBall;
  if (!db || db.executed) return;
  db.executed = true;
  const rng = rngOf(m);
  const taker = pickSetPieceTaker(m, db);
  if (!taker) {
    m.deadBall = null;
    return;
  }
  // Tempatkan penendang di bola.
  taker.x = db.x;
  taker.y = db.kind === "penalty" ? GOAL_Y_CENTER : db.y;
  m.ball.x = db.x;
  m.ball.y = db.y;
  m.ball.z = 0;

  switch (db.kind) {
    case "kickoff": {
      const mates = m.players.filter(
        (q) => q.team === db.team && q.onField && q.id !== taker.id && q.position === "MF",
      );
      const target = mates.length > 0 ? mates[0] : taker;
      executePass(m, taker, target, {});
      m.lastPass = null; // kickoff tidak dihitung offside/akurasi
      m.passesAttempted[db.team] -= 1;
      break;
    }
    case "throwin": {
      const mates = m.players.filter(
        (q) => q.team === db.team && q.onField && q.id !== taker.id,
      );
      mates.sort((a, b) => dist2d(a.x, a.y, db.x, db.y) - dist2d(b.x, b.y, db.x, db.y));
      const target = mates[0];
      if (target) {
        executePass(m, taker, target, {});
        // Throw-in: bola dilempar (arc), bukan ditendang.
        m.ball.vz = Math.max(m.ball.vz, 3.5);
      }
      break;
    }
    case "corner": {
      const target =
        m.players.find((q) => q.team === db.team && q.onField && q.position === "FW") ?? taker;
      executePass(m, taker, target, { cross: true });
      break;
    }
    case "goalkick": {
      const gk = gkOf(m, db.team);
      const kicker = gk ?? taker;
      const mates = m.players.filter(
        (q) => q.team === db.team && q.onField && q.id !== kicker.id && q.position === "DF",
      );
      const target = mates.length > 0 ? mates[0] : taker;
      executePass(m, kicker, target, {
        long: m.tactics[db.team].passingDirectness > 0.6,
      });
      break;
    }
    case "freekick": {
      const dir = m.attackDir[db.team];
      const gx = dir > 0 ? FIELD_LENGTH : 0;
      const distGoal = Math.abs(gx - db.x);
      const shootNow =
        distGoal < 30 &&
        db.directShot &&
        taker.attrs.setPieces > 55 &&
        rng.chance(0.55);
      if (shootNow) {
        executeShot(m, taker);
      } else {
        const mates = m.players.filter(
          (q) => q.team === db.team && q.onField && q.id !== taker.id,
        );
        // Jangan oper ke rekan yang sedang offside.
        const fkLine = offsideLine(m.players, (1 - db.team) as TeamIndex, dir);
        let best: SimPlayer | null = null;
        let bestScore = -Infinity;
        for (const q of mates) {
          if (isOffsidePosition(q, db.x, fkLine, dir)) continue;
          const s = (q.x - db.x) * dir * 0.05 - dist2d(q.x, q.y, db.x, db.y) * 0.01;
          if (s > bestScore) {
            bestScore = s;
            best = q;
          }
        }
        if (best) executePass(m, taker, best, { long: distGoal > 35 });
        else executeClear(m, taker);
      }
      break;
    }
    case "penalty": {
      executePenaltyKick(m, taker);
      break;
    }
  }
  m.deadBall = null;
}

/** Tendangan penalti (in-play): tembakan fisik ke sudut + kiper dive. */
function executePenaltyKick(m: LiveMatch, shooter: SimPlayer): void {
  const rng = rngOf(m);
  const dir = m.attackDir[shooter.team];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  const side = rng.chance(0.5) ? 1 : -1;
  const targetY = GOAL_Y_CENTER + side * (GOAL_HALF_WIDTH - rng.range(0.3, 0.9));
  const targetZ = rng.range(0.4, 1.4);
  const comp01 = attr01(shooter.attrs.composure, 50);
  const fin01 = attr01(shooter.attrs.finishing, 50);
  const errSd = 0.3 + (1 - comp01) * 0.6 + (1 - fin01) * 0.4;
  const ty = targetY + rng.gaussian() * errSd;
  const tz = Math.max(0.1, targetZ + rng.gaussian() * errSd * 0.3);
  const speed = 22 + fin01 * 6;
  const dx = gx - shooter.x;
  const dy = ty - shooter.y;
  const d = Math.hypot(dx, dy) || 1;
  const flightTime = d / speed;
  m.ball.vx = (dx / d) * speed;
  m.ball.vy = (dy / d) * speed;
  m.ball.vz = (tz + 0.5 * 9.81 * flightTime * flightTime) / flightTime;
  m.ball.spin = rng.range(-1, 1);
  m.ball.ownerId = null;
  shooter.hasBall = false;
  shooter.lastTouchAt = m.simTime;
  m.lastTouchId = shooter.id;
  m.lastTouchTeam = shooter.team;
  const onTarget =
    Math.abs(ty - GOAL_Y_CENTER) <= GOAL_HALF_WIDTH && tz < GOAL_HEIGHT;
  m.stats.shots[shooter.team] += 1;
  if (onTarget) m.stats.shotsOnTarget[shooter.team] += 1;
  m.stats.xG[shooter.team] =
    Math.round((m.stats.xG[shooter.team] + 0.76) * 1000) / 1000;
  m.lastShot = {
    shooterId: shooter.id, team: shooter.team,
    xg: 0.76, onTarget, resolved: false, at: m.simTime, penalty: true,
  };
  pushEvent(m, "shot", `${shooter.name} mengeksekusi penalti`, {
    team: shooter.team, playerId: shooter.id, x: shooter.x, y: shooter.y,
  });
  // Kiper langsung dive ke satu sisi (tebakan + reaksi).
  const gk = gkOf(m, (1 - shooter.team) as TeamIndex);
  if (gk && onTarget) {
    const reflex01 = attr01(gk.attrs.reflexes, 50);
    const guessRight = rng.chance(0.35 + reflex01 * 0.35);
    const diveY = guessRight ? ty : GOAL_Y_CENTER - side * 2.5;
    gk.targetX = gx + (dir > 0 ? -0.8 : 0.8);
    gk.targetY = clamp(diveY, GOAL_Y_CENTER - 3.6, GOAL_Y_CENTER + 3.6);
    gk.targetSprint = true;
    gk.diveT = 0.8;
  }
}

// ---------------------------------------------------------------------------
// Alur pertandingan: babak, extra time, adu penalti
// ---------------------------------------------------------------------------

function halfLengthSeconds(m: LiveMatch): number {
  return (m.config.durationMinutes * 60) / 2;
}

function extraHalfLengthSeconds(m: LiveMatch): number {
  return Math.min(15 * 60, (m.config.durationMinutes * 60) / 6);
}

function isDraw(m: LiveMatch): boolean {
  return m.score[0] === m.score[1];
}

function endHalf(m: LiveMatch): void {
  if (m.half === 1) {
    m.phase = "halftime";
    m.phaseTimer = HALFTIME_SECONDS;
    pushEvent(m, "halftime", `Babak pertama berakhir (${m.score[0]}-${m.score[1]})`);
  } else if (m.half === 2) {
    if (m.config.knockout && isDraw(m)) {
      m.phase = "extratime";
      m.half = 3;
      m.phaseTimer = 1;
      pushEvent(m, "kickoff", "Extra time dimulai");
      swapEnds(m);
      setupKickoff(m, 0);
    } else {
      finishMatch(m);
    }
  } else if (m.half === 3) {
    // Jeda antar babak extra time (singkat).
    m.phase = "extratime";
    m.half = 4;
    m.phaseTimer = 1;
    swapEnds(m);
    setupKickoff(m, 1);
  } else {
    if (m.config.knockout && isDraw(m)) {
      startShootout(m);
    } else {
      finishMatch(m);
    }
  }
}

function swapEnds(m: LiveMatch): void {
  m.attackDir = [-m.attackDir[0], -m.attackDir[1]] as [number, number];
  recomputeHomePositions(m, 0);
  recomputeHomePositions(m, 1);
  for (const p of m.players) {
    if (!p.onField) continue;
    p.facingX = m.attackDir[p.team];
  }
}

function finishMatch(m: LiveMatch): void {
  m.phase = "fulltime";
  m.phaseTimer = PHASE_END_SECONDS;
  pushEvent(m, "fulltime", `Full time: ${m.config.home.name} ${m.score[0]}-${m.score[1]} ${m.config.away.name}`);
}

function startShootout(m: LiveMatch): void {
  m.phase = "penalties";
  // Penendang: pemain lapangan per tim (urut slot), lalu kiper.
  const order = (team: TeamIndex): SimPlayer[] => {
    const field = m.players
      .filter((p) => p.team === team && p.onField && p.position !== "GK")
      .sort((a, b) => a.slotIndex - b.slotIndex);
    const gk = m.players.filter((p) => p.team === team && p.onField && p.position === "GK");
    return [...field, ...gk];
  };
  const shooters: Record<TeamIndex, SimPlayer[]> = { 0: order(0), 1: order(1) };
  m.shootout = {
    kicks: [],
    score: [0, 0],
    currentTeam: 0,
    currentShooterId: shooters[0][0]?.id ?? null,
    stage: "setup",
    timer: 1.5,
    round: 1,
  };
  // Simpan urutan penendang di match (dipakai advanceShootout).
  (m as unknown as { shootoutOrder: Record<TeamIndex, SimPlayer[]> }).shootoutOrder = shooters;
  pushEvent(m, "penalty", "Adu penalti dimulai");
  setupShootoutKick(m);
}

function setupShootoutKick(m: LiveMatch): void {
  const so = m.shootout;
  if (!so) return;
  const shooter = playerById(m, so.currentShooterId);
  if (!shooter) {
    endShootout(m);
    return;
  }
  const dir = m.attackDir[so.currentTeam];
  const gx = dir > 0 ? FIELD_LENGTH : 0;
  // Semua pemain ke tengah lapangan kecuali penendang + kiper.
  for (const p of m.players) {
    if (!p.onField) continue;
    if (p.id === shooter.id) {
      p.x = gx - dir * PENALTY_SPOT_DIST;
      p.y = GOAL_Y_CENTER;
      p.vx = 0;
      p.vy = 0;
    } else if (p.position === "GK" && p.team !== so.currentTeam) {
      p.x = gx + (dir > 0 ? -0.8 : 0.8);
      p.y = GOAL_Y_CENTER;
      p.vx = 0;
      p.vy = 0;
    } else {
      p.x = FIELD_LENGTH / 2 + (p.team === 0 ? -6 : 6);
      p.y = clamp(20 + (p.slotIndex % 5) * 7, 5, FIELD_WIDTH - 5);
      p.vx = 0;
      p.vy = 0;
    }
    p.targetX = p.x;
    p.targetY = p.y;
  }
  stopBall(m);
  m.ball.x = gx - dir * PENALTY_SPOT_DIST;
  m.ball.y = GOAL_Y_CENTER;
  m.ball.z = 0;
  so.stage = "setup";
  so.timer = 1.2;
}

function executeShootoutKick(m: LiveMatch): void {
  const so = m.shootout;
  if (!so) return;
  const shooter = playerById(m, so.currentShooterId);
  if (!shooter) return;
  so.stage = "kick";
  so.timer = 3.5;
  so.kicks.push({
    team: so.currentTeam,
    shooterId: shooter.id,
    result: "pending",
  });
  executePenaltyKick(m, shooter);
}

function resolveShootoutKick(m: LiveMatch, result: "goal" | "save" | "miss"): void {
  const so = m.shootout;
  if (!so) return;
  const kick = [...so.kicks].reverse().find((k) => k.result === "pending");
  if (!kick) return;
  kick.result = result;
  if (result === "goal") {
    so.score[kick.team] += 1;
    m.score[kick.team] += 1; // skor akhir mencerminkan adu penalti
  }
  pushEvent(
    m, result === "goal" ? "goal" : "save",
    result === "goal"
      ? `Penalti masuk — ${teamName(m, kick.team)}`
      : `Penalti gagal — ${teamName(m, kick.team)}`,
    { team: kick.team, playerId: kick.shooterId },
  );
  advanceShootout(m);
}

function advanceShootout(m: LiveMatch): void {
  const so = m.shootout;
  if (!so) return;
  const order = (m as unknown as { shootoutOrder: Record<TeamIndex, SimPlayer[]> }).shootoutOrder;
  const taken0 = so.kicks.filter((k) => k.team === 0).length;
  const taken1 = so.kicks.filter((k) => k.team === 1).length;
  const s0 = so.score[0];
  const s1 = so.score[1];

  // Pemenang ditentukan bila:
  // - kedua tim sudah menendang jumlah sama (>=5) dan skor berbeda, atau
  // - satu tim sudah menendang 5 dan tim lain tak mungkin mengejar.
  let decided = false;
  if (taken0 >= 5 && taken1 >= 5 && taken0 === taken1 && s0 !== s1) decided = true;
  if (taken0 === 5 && taken1 < 5 && s1 + (5 - taken1) < s0) decided = true;
  if (taken1 === 5 && taken0 < 5 && s0 + (5 - taken0) < s1) decided = true;
  if (decided) {
    endShootout(m);
    return;
  }
  // Giliran berikutnya (bergantian, home dulu tiap ronde).
  const nextTeam: TeamIndex = taken0 === taken1 ? 0 : 1;
  const takenByNext = nextTeam === 0 ? taken0 : taken1;
  const orderNext = order[nextTeam];
  if (!orderNext || orderNext.length === 0) {
    endShootout(m);
    return;
  }
  // DAUR ULANG penendang (Batch B4): bila daftar penendang habis saat
  // sudden death masih seri, urutan diulang dari awal (modulo) — laga
  // knockout TIDAK PERNAH berakhir "Seri". Tanpa ini, tendangan ke-12
  // tiap tim (order.length = 11: 10 pemain lapangan + kiper) jatuh ke
  // `!shooter` di atas dan endShootout menulis winner "Seri".
  const shooter = orderNext[takenByNext % orderNext.length];
  so.currentTeam = nextTeam;
  so.currentShooterId = shooter.id;
  so.round = takenByNext + 1;
  setupShootoutKick(m);
}

function endShootout(m: LiveMatch): void {
  const so = m.shootout;
  if (so) so.stage = "done";
  m.phase = "fulltime";
  m.phaseTimer = PHASE_END_SECONDS;
  const winner =
    so && so.score[0] !== so.score[1]
      ? teamName(m, so.score[0] > so.score[1] ? 0 : 1)
      : "Seri";
  pushEvent(
    m, "fulltime",
    `Adu penalti selesai (${so?.score[0] ?? 0}-${so?.score[1] ?? 0}) — ${winner}`,
  );
}

/** Deteksi hasil tendangan penalti shootout dari fisika bola. */
function updateShootout(m: LiveMatch, dt: number): void {
  const so = m.shootout;
  if (!so || so.stage !== "kick") return;
  so.timer -= dt;
  const ball = m.ball;
  const dir = m.attackDir[so.currentTeam];
  const crossed =
    (dir > 0 && ball.x >= FIELD_LENGTH) || (dir < 0 && ball.x <= 0);
  if (crossed) {
    const inMouth =
      Math.abs(ball.y - GOAL_Y_CENTER) <= GOAL_HALF_WIDTH && ball.z < GOAL_HEIGHT;
    resolveShootoutKick(m, inMouth ? "goal" : "miss");
    return;
  }
  if (ball.ownerId !== null) {
    resolveShootoutKick(m, "save");
    return;
  }
  if (so.timer <= 0 || Math.hypot(ball.vx, ball.vy) < 0.3) {
    resolveShootoutKick(m, "miss");
  }
}

// ---------------------------------------------------------------------------
// Coach commands — semuanya mengubah perilaku simulasi secara nyata.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Perintah pelatih — satu implementasi untuk kedua tim (Gelombang 3,
// agen INTEGRASI-B). applyCoachCommand = tim 0 (home), applyOpponentCommand
// = tim 1 (away, cerminan persis per README AI §5): tactics[team],
// recomputeHomePositions(m, team), bench[team], attackDir[team], event
// team. Satu pengecualian jujur engine v1: "shout"/"teamtalk passionate"
// menulis m.activeShout yang dipakai BERSAMA kedua tim (foul agresif
// "get-stuck-in" / "calm-down" memengaruhi tekel kedua tim, lihat
// decideTackleAttempt/attemptTackle) — bukan shout per tim. Perintah
// "demand-more" sendiri tidak dibaca engine (hanya disimpan + kedaluwarsa).
// ---------------------------------------------------------------------------

function applyCommandForTeam(
  m: LiveMatch,
  cmd: CoachCommand,
  team: TeamIndex,
): void {
  const tac = m.tactics[team];
  const other: TeamIndex = team === 0 ? 1 : 0;
  switch (cmd.type) {
    case "tweak": {
      const p = cmd.payload as Partial<{
        urgency: number | "increase" | "decrease";
        width: number | "wider" | "narrower";
        passingDirectness: number | "direct" | "shorter";
        pressing: number | "increase" | "decrease";
        defensiveLine: number | "push" | "drop";
        gkJoinAttack: boolean;
      }>;
      if (p.urgency !== undefined)
        tac.urgency = clamp(adjust(tac.urgency, p.urgency, 0.2), 0, 1);
      if (p.width !== undefined)
        tac.width = clamp(p.width === "wider" ? tac.width + 0.2 : p.width === "narrower" ? tac.width - 0.2 : (p.width as number), 0, 1);
      if (p.passingDirectness !== undefined)
        tac.passingDirectness = clamp(
          p.passingDirectness === "direct" ? tac.passingDirectness + 0.2 : p.passingDirectness === "shorter" ? tac.passingDirectness - 0.2 : (p.passingDirectness as number), 0, 1);
      if (p.pressing !== undefined)
        tac.pressing = clamp(adjust(tac.pressing, p.pressing, 0.2), 0, 1);
      if (p.defensiveLine !== undefined)
        tac.defensiveLine = clamp(
          p.defensiveLine === "push" ? tac.defensiveLine + 0.2 : p.defensiveLine === "drop" ? tac.defensiveLine - 0.2 : (p.defensiveLine as number), 0, 1);
      if (p.gkJoinAttack !== undefined) tac.gkJoinAttack = p.gkJoinAttack;
      break;
    }
    case "shout": {
      const p = cmd.payload as { kind: string };
      const kinds = ["get-stuck-in", "calm-down", "push-up", "focus", "demand-more"];
      if (kinds.includes(p.kind)) {
        m.activeShout = { kind: p.kind, until: m.clockSeconds + 300 };
      }
      break;
    }
    case "substitution": {
      const p = cmd.payload as { outId: string; inId: string };
      const out = playerById(m, p.outId);
      const inn = m.bench[team].find((b) => b.id === p.inId) ??
        m.bench[other].find((b) => b.id === p.inId);
      if (
        out && inn && out.onField && !inn.onField &&
        out.team === team && inn.team === team
      ) {
        inn.slotIndex = out.slotIndex;
        inn.homeX = out.homeX;
        inn.homeY = out.homeY;
        inn.x = out.x;
        inn.y = out.y;
        inn.targetX = out.x;
        inn.targetY = out.y;
        inn.onField = true;
        inn.facingX = m.attackDir[team];
        out.onField = false;
        out.sentOff = false;
        out.hasBall = false;
        out.x = -3;
        out.y = FIELD_WIDTH / 2;
        // Pindahkan antar array.
        m.players = m.players.filter((q) => q.id !== out.id);
        m.players.push(inn);
        const benchArr = m.bench[team].includes(inn) ? m.bench[team] : m.bench[other];
        const bi = benchArr.indexOf(inn);
        if (bi >= 0) benchArr.splice(bi, 1);
        benchArr.push(out);
        pushEvent(m, "substitution", `Pergantian: ${out.name} keluar, ${inn.name} masuk`, {
          team, playerId: inn.id,
        });
      }
      break;
    }
    case "tempo": {
      const p = cmd.payload as { value: number | "increase" | "decrease" };
      tac.tempo = clamp(adjust(tac.tempo, p.value, 0.15), 0, 1);
      break;
    }
    case "pressing": {
      const p = cmd.payload as { value: number | "increase" | "decrease" };
      tac.pressing = clamp(adjust(tac.pressing, p.value, 0.2), 0, 1);
      break;
    }
    case "mentality": {
      const p = cmd.payload as { value: Tactics["mentality"] };
      if (["defensive", "balanced", "attacking", "very-attacking"].includes(p.value)) {
        tac.mentality = p.value;
      }
      break;
    }
    case "formation": {
      const p = cmd.payload as { formation: string };
      if (getFormation(p.formation)) {
        tac.formation = p.formation;
        recomputeHomePositions(m, team);
      }
      break;
    }
    case "teamtalk": {
      const p = cmd.payload as { kind: "calm" | "passionate" | "demanding" };
      if (p.kind === "calm") {
        for (const q of m.players) if (q.team === team) q.stamina = clamp(q.stamina + 3, 0, 100);
      } else if (p.kind === "passionate") {
        m.activeShout = { kind: "demand-more", until: m.clockSeconds + 600 };
      } else if (p.kind === "demanding") {
        tac.pressing = clamp(tac.pressing + 0.1, 0, 1);
      }
      break;
    }
  }
}

/** Perintah pelatih tim home (tactics[0]). */
export function applyCoachCommand(m: LiveMatch, cmd: CoachCommand): void {
  applyCommandForTeam(m, cmd, 0);
}

/**
 * Perintah pelatih lawan / AI tim away (tactics[1]) — cerminan
 * applyCoachCommand per README AI §5 (Gelombang 3, agen INTEGRASI-B).
 */
export function applyOpponentCommand(m: LiveMatch, cmd: CoachCommand): void {
  applyCommandForTeam(m, cmd, 1);
}

function adjust(
  current: number,
  value: number | "increase" | "decrease",
  step: number,
): number {
  if (value === "increase") return current + step;
  if (value === "decrease") return current - step;
  return value;
}

// ---------------------------------------------------------------------------
// Loop utama
// ---------------------------------------------------------------------------

export function liveStep(m: LiveMatch, dtMs: number, input?: LiveInput): void {
  if (input?.commands) {
    for (const cmd of input.commands) applyCoachCommand(m, cmd);
  }
  if (input?.direct) applyDirectInput(m, input.direct);
  // Sama seperti paused: panggilan berulang pasca-"ended" (loop halaman
  // yang tidak berhenti) menjadi no-op — tidak ada akumulator yang
  // dikonsumsi, tidak ada substep yang jalan. Perintah pelatih di atas
  // tetap diterapkan seperti pada paused (semantik tidak berubah).
  // Dibaca lewat lokal agar TS tidak menyempitkan m.phase di loop bawah
  // (cek "ended" untuk break di sana harus tetap valid).
  const phase = m.phase;
  if (phase === "paused" || phase === "ended") return;

  const scale = m.config.timeScale ?? 1;
  m.accumulator += (dtMs / 1000) * scale;
  let guard = 0;
  while (m.accumulator >= SUBSTEP && guard < 200000) {
    m.accumulator -= SUBSTEP;
    guard += 1;
    substep(m, SUBSTEP);
    if (m.phase === "ended") break;
  }
}

/**
 * Durasi satu substep simulasi, dalam detik. Satu-satunya sumber
 * kebenaran untuk grid waktu engine (dipakai replay + perekaman).
 */
export const LIVE_SUBSTEP_SECONDS = SUBSTEP;

/**
 * Majukan engine TEPAT n substep (1/60 dtk tiap substep), tanpa melalui
 * akumulator — mengembalikan jumlah substep yang benar-benar berjalan
 * (bisa kurang bila fase menjadi "ended" di tengah jalan).
 *
 * Dipakai replay deterministik (src/lib/analysis/replay.ts). Alasan:
 * liveStep mengonversi milidetik menjadi substep lewat akumulator float
 * — bila potongan chunk berakhir 1e-12 dtk di bawah kelipatan substep
 * (jam perintah tercatat memang begitu: 131.9999999999972, bukan 132),
 * chunk itu bisa berjalan 1 substep lebih sedikit dan potongan susulan
 * malah 1 substep lebih banyak, sehingga perintah adaptasi lawan
 * diterapkan 1 substep terlambat dan replay menyimpang dari laga asli
 * (seed 142, 30 Nov 2026: tembakan live 4–9 vs replay 3–11, skor tetap
 * sama). Dengan hitungan substep bilangan bulat, perintah diterapkan
 * pada substep yang sama persis seperti di laga live.
 *
 * TIDAK dipakai jalur live (match shell tetap memakai liveStep) —
 * perilaku gameplay tidak berubah.
 */
export function stepSubsteps(m: LiveMatch, n: number): number {
  if (m.phase === "paused") return 0;
  let run = 0;
  let guard = 0;
  while (run < n && guard < 200000 && m.phase !== "ended") {
    substep(m, SUBSTEP);
    run += 1;
    guard += 1;
  }
  return run;
}

function substep(m: LiveMatch, dt: number): void {
  // Laga sudah berakhir: TIDAK ADA lagi simulasi. Tanpa early-return ini,
  // loop halaman yang terus memanggil liveStep pasca-"ended" menjalankan
  // AI, fisika bola dan checkOutOfBounds -> onGoal(), sehingga gol susulan
  // (jam berhenti di 90:00 karena clock hanya naik saat playing /
  // extratime) merangkak masuk ke layar akhir sementara simpanan
  // (fulltime snapshot) tetap — skor live 1-4 vs tersimpan 1-3
  // (live 3 Des 2026). Guard ini juga menghentikan simTime.
  if (m.phase === "ended") return;
  m.simTime += dt;
  const rng = rngOf(m);

  // Timer fase (halftime / fulltime / jeda ET).
  if (m.phase === "halftime") {
    m.phaseTimer -= dt;
    if (m.phaseTimer <= 0) {
      m.phase = "playing";
      m.half = 2;
      swapEnds(m);
      setupKickoff(m, 1);
    }
    return;
  }
  if (m.phase === "fulltime") {
    m.phaseTimer -= dt;
    if (m.phaseTimer <= 0) m.phase = "ended";
    return;
  }
  if (m.phase === "prematch") {
    m.phase = "playing";
  }

  // Jam pertandingan berjalan saat playing / extratime.
  if (m.phase === "playing" || m.phase === "extratime") {
    m.clockSeconds += dt;
  }

  // Shout kedaluwarsa.
  if (m.activeShout && m.clockSeconds > m.activeShout.until) {
    m.activeShout = null;
  }

  // Direct mode: pemain yang dikontrol ditetapkan sekali per substep.
  if (m.config.mode === "direct") ensureControlledPlayer(m);

  // --- Adu penalti: alur khusus ---
  if (m.phase === "penalties" && m.shootout) {
    const so = m.shootout;
    if (so.stage === "setup") {
      so.timer -= dt;
      if (so.timer <= 0) executeShootoutKick(m);
    } else if (so.stage === "kick") {
      stepBall(m.ball, dt, {
        weather: m.config.weather,
        windSeedX: m.windX,
        windSeedY: m.windY,
      });
      updateGoalkeeperSave(m, dt);
      updateShootout(m, dt);
      // Kiper tetap bergerak saat dive; pemain lain diam di tengah.
      for (const p of m.players) {
        if (!p.onField || p.position !== "GK") continue;
        if (p.diveT > 0) {
          p.diveT -= dt;
          continue;
        }
        stepPlayerMovement(p, dt, m.config.weather);
      }
    }
    return;
  }

  // --- Advantage: tarik kembali bila tim korban kehilangan bola ---
  if (m.advantageTimer > 0) {
    m.advantageTimer -= dt;
    const owner = ownerOf(m);
    const lost = !owner || owner.team !== m.advantageFoul?.team;
    if (m.advantageTimer <= 0 || lost) {
      const f = m.advantageFoul;
      m.advantageTimer = 0;
      m.advantageFoul = null;
      if (f && lost) awardFreeKick(m, f.team, f.x, f.y);
    }
  }

  // --- Bola mati: hitung mundur setup, lalu eksekusi ---
  if (m.deadBall && !m.deadBall.executed) {
    m.deadBall.timer -= dt;
    // Pemain bergerak ke posisi set-piece.
    for (const p of m.players) {
      if (!p.onField) continue;
      if (p.id === m.controlledPlayerId && m.config.mode === "direct") continue;
      positionForDeadBall(m, p);
      stepPlayerMovement(p, dt, m.config.weather);
    }
    applyPendingDirect(m);
    if (m.deadBall.timer <= 0) executeDeadBall(m);
    return;
  }

  // --- Keputusan AI (staggered) ---
  const ctx = aiContext(m);
  for (const p of m.players) {
    if (!p.onField) continue;
    if (p.id === m.controlledPlayerId && m.config.mode === "direct") continue;
    // Target operan mengejar bola tiap substep (bukan hanya saat giliran
    // keputusan) agar tidak ketinggalan bola yang melaju.
    if (
      m.lastPass?.targetId === p.id &&
      m.ball.ownerId === null &&
      m.ball.z < 2
    ) {
      p.targetX = clamp(m.ball.x + m.ball.vx * 0.15, 1, FIELD_LENGTH - 1);
      p.targetY = clamp(m.ball.y + m.ball.vy * 0.15, 1, FIELD_WIDTH - 1);
      p.targetSprint = dist2d(p.x, p.y, m.ball.x, m.ball.y) > 4;
    }
    // Onside tiap substep: penyerang/gelandang dijaga 2 m di belakang
    // garis offside saat tim menguasai bola — garis bergerak saat bek
    // mundur, jadi clamp sekali per keputusan tidak cukup.
    // KECUALI penerima operan yang sedang berjalan (onside dihitung
    // saat operan dibuat; berlari melewati garis setelahnya sah).
    const carrier = ownerOf(m);
    if (
      carrier &&
      carrier.team === p.team &&
      m.ball.ownerId !== null &&
      m.lastPass?.targetId !== p.id &&
      (p.position === "FW" || p.position === "MF")
    ) {
      const dir = m.attackDir[p.team];
      const line = offsideLine(m.players, (1 - p.team) as TeamIndex, dir);
      if (line !== null) {
        const inOppHalf =
          dir > 0 ? p.targetX > FIELD_LENGTH / 2 : p.targetX < FIELD_LENGTH / 2;
        if (inOppHalf) {
          p.targetX =
            dir > 0
              ? Math.min(p.targetX, line - 10)
              : Math.max(p.targetX, line + 10);
        }
      }
    }
    // Pressing: 1-2 pemain terdekat mengejar pembawa bola tiap substep
    // (bukan hanya saat giliran keputusan) — pressing tinggi terasa.
    if (
      carrier &&
      carrier.team !== p.team &&
      m.ball.ownerId !== null &&
      p.position !== "GK"
    ) {
      const tac = m.tactics[p.team];
      const pressCount = tac.pressing > 0.75 ? 2 : 1;
      const myDist = dist2d(p.x, p.y, carrier.x, carrier.y);
      const closer = m.players.filter(
        (q) =>
          q.team === p.team &&
          q.onField &&
          q.position !== "GK" &&
          dist2d(q.x, q.y, carrier.x, carrier.y) < myDist,
      ).length;
      const pressRadius = 26 + tac.pressing * 14;
      if (closer < pressCount && myDist < pressRadius) {
        p.targetX = carrier.x + carrier.vx * 0.2;
        p.targetY = carrier.y + carrier.vy * 0.2;
        p.targetSprint = tac.pressing > 0.5;
      }
    }
    if (m.simTime >= p.nextDecisionAt) {
      updatePlayerDecision(m, p, ctx);
    }
  }

  // --- Input direct ---
  applyPendingDirect(m);

  // --- Pergerakan pemain ---
  for (const p of m.players) {
    if (!p.onField) continue;
    // Kiper yang diving bergerak lewat updateGoalkeeperSave (lebih cepat
    // dari lari biasa); di sini timer dive-nya dikurangi.
    if (p.diveT > 0) {
      p.diveT -= dt;
      continue;
    }
    stepPlayerMovement(p, dt, m.config.weather);
  }
  resolvePlayerCollisions(m.players);

  // --- Bola ---
  m.prevBallX = m.ball.x;
  m.prevBallY = m.ball.y;
  m.prevBallZ = m.ball.z;
  if (m.ball.ownerId !== null) {
    const owner = ownerOf(m);
    if (owner) {
      m.ball.x = owner.x + owner.facingX * 0.55;
      m.ball.y = owner.y + owner.facingY * 0.55;
      m.ball.z = 0;
      m.ball.vx = owner.vx;
      m.ball.vy = owner.vy;
      // Heavy touch saat sprint dengan dribbling rendah.
      if (owner.speed > 7.5 && owner.targetSprint) {
        const heavyP = dt * 0.25 * (1 - attr01(owner.attrs.dribbling, 50));
        if (rng.chance(heavyP)) {
          m.ball.vx = owner.vx * 1.4;
          m.ball.vy = owner.vy * 1.4;
          m.ball.ownerId = null;
          owner.hasBall = false;
        }
      }
      // Akumulasi possession.
      m.possessionSeconds[owner.team] += dt;
    } else {
      m.ball.ownerId = null;
    }
  } else {
    stepBall(m.ball, dt, {
      weather: m.config.weather,
      windSeedX: m.windX,
      windSeedY: m.windY,
    });
    handleLooseBall(m);
    updateGoalkeeperSave(m, dt);
  }

  // --- Bola keluar / gol ---
  checkOutOfBounds(m);

  // --- Akhir babak ---
  if (m.phase === "playing" || m.phase === "extratime") {
    const halfEnd =
      m.half === 1
        ? halfLengthSeconds(m)
        : m.half === 2
          ? halfLengthSeconds(m) * 2
          : m.half === 3
            ? halfLengthSeconds(m) * 2 + extraHalfLengthSeconds(m)
            : halfLengthSeconds(m) * 2 + extraHalfLengthSeconds(m) * 2;
    if (m.clockSeconds >= halfEnd) endHalf(m);
  }
}

// ---------------------------------------------------------------------------
// getState — snapshot untuk UI / jaringan (tanpa data internal)
// ---------------------------------------------------------------------------

export function getState(m: LiveMatch): MatchState {
  const totalPoss = m.possessionSeconds[0] + m.possessionSeconds[1];
  const possession: [number, number] =
    totalPoss > 0
      ? [
          Math.round((m.possessionSeconds[0] / totalPoss) * 100),
          Math.round((m.possessionSeconds[1] / totalPoss) * 100),
        ]
      : [50, 50];
  const passAccuracy: [number, number] = [
    m.passesAttempted[0] > 0
      ? Math.round((m.passesCompleted[0] / m.passesAttempted[0]) * 100)
      : 0,
    m.passesAttempted[1] > 0
      ? Math.round((m.passesCompleted[1] / m.passesAttempted[1]) * 100)
      : 0,
  ];
  const players: PlayerState[] = m.players
    .filter((p) => p.onField)
    .map((p) => ({
      id: p.id, team: p.team, name: p.name, position: p.position,
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      vx: Math.round(p.vx * 100) / 100,
      vy: Math.round(p.vy * 100) / 100,
      speed: Math.round(p.speed * 100) / 100,
      stamina: Math.round(p.stamina * 10) / 10,
      hasBall: p.hasBall,
    }));
  return {
    clockSeconds: Math.round(m.clockSeconds * 10) / 10,
    phase: m.phase,
    score: [m.score[0], m.score[1]],
    possession: ownerOf(m)?.team ?? null,
    ball: { ...m.ball },
    players,
    events: m.events.map((e) => ({ ...e })),
    // Adu penalti (Batch B4): ekspos shootout engine ke UI — skor
    // penalti, ronde, penendang aktif + daftar tendangan.
    shootout: m.shootout
      ? {
          score: [m.shootout.score[0], m.shootout.score[1]],
          round: m.shootout.round,
          currentTeam: m.shootout.currentTeam,
          currentShooterId: m.shootout.currentShooterId,
          currentShooterName:
            m.players.find((p) => p.id === m.shootout?.currentShooterId)?.name ?? null,
          stage: m.shootout.stage,
          kicks: m.shootout.kicks.map((k) => ({ ...k })),
        }
      : null,
    stats: {
      ...m.stats,
      possession,
      passAccuracy,
      xG: [m.stats.xG[0], m.stats.xG[1]],
    },
  };
}

// ---------------------------------------------------------------------------
// Debug / test-only — BUKAN bagian API gameplay. Dipakai unit test untuk
// menempatkan skenario deterministik (bukan untuk mengarang hasil: semua
// hasil tetap lewat fisika + aturan setelah penempatan).
// ---------------------------------------------------------------------------

export const __debug = {
  setBall(
    m: LiveMatch,
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    lastTouchTeam: TeamIndex | null = null,
  ): void {
    m.ball.x = x;
    m.ball.y = y;
    m.ball.z = z;
    m.ball.vx = vx;
    m.ball.vy = vy;
    m.ball.vz = vz;
    m.ball.ownerId = null;
    for (const p of m.players) p.hasBall = false;
    m.prevBallX = x;
    m.prevBallY = y;
    m.prevBallZ = z;
    m.lastTouchTeam = lastTouchTeam;
    m.lastPass = null;
    m.lastShot = null;
  },
  giveBall(m: LiveMatch, playerId: string): void {
    const p = playerById(m, playerId);
    if (!p) return;
    for (const q of m.players) q.hasBall = false;
    m.ball.ownerId = p.id;
    m.ball.x = p.x;
    m.ball.y = p.y;
    m.ball.z = 0;
    m.ball.vx = 0;
    m.ball.vy = 0;
    m.ball.vz = 0;
    p.hasBall = true;
    m.lastTouchId = p.id;
    m.lastTouchTeam = p.team;
    m.lastPass = null;
    m.lastShot = null;
  },
  teleport(m: LiveMatch, playerId: string, x: number, y: number): void {
    const p = playerById(m, playerId);
    if (!p) return;
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.targetX = x;
    p.targetY = y;
  },
  setScore(m: LiveMatch, home: number, away: number): void {
    m.score = [home, away];
  },
  setClock(m: LiveMatch, seconds: number): void {
    m.clockSeconds = seconds;
  },
  setHalf(m: LiveMatch, half: 1 | 2 | 3 | 4): void {
    m.half = half;
  },
  setStamina(m: LiveMatch, playerId: string, stamina: number): void {
    const p = playerById(m, playerId);
    if (p) p.stamina = stamina;
  },
  /** Paksa pemilik bola mengoper ke target (untuk uji offside / akurasi). */
  passTo(m: LiveMatch, targetId: string): void {
    const owner = ownerOf(m);
    const target = playerById(m, targetId);
    if (owner && target) executePass(m, owner, target, {});
  },
  /** Beri penalti ke tim (untuk uji eksekusi penalti — eksekusinya tetap fisik). */
  awardPenalty(m: LiveMatch, team: TeamIndex): void {
    awardPenalty(m, team);
  },
  /** Pasang catatan tembakan terakhir (untuk uji atribusi pencetak gol).
   *  Hanya menaruh state skenario — hasil gol tetap lewat fisika +
   *  aturan setelah penempatan. Sengaja TIDAK menyentuh lastTouchId /
   *  lastTouchTeam agar skenario "tembakan ditepis kiper masuk gawang"
   *  bisa dipasang (lastTouch = kiper, lastShot = penembak). */
  setShot(m: LiveMatch, shooterId: string, onTarget: boolean): void {
    const shooter = playerById(m, shooterId);
    if (!shooter) return;
    m.lastShot = {
      shooterId: shooter.id, team: shooter.team,
      xg: 0.5, onTarget, resolved: false, at: m.simTime, penalty: false,
    };
  },
  /** Ambil pemain internal (untuk assert test). */
  player(m: LiveMatch, id: string): SimPlayer | undefined {
    return playerById(m, id);
  },
  players(m: LiveMatch): SimPlayer[] {
    return m.players;
  },
};
