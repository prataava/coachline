// COACHLINE — AI Opponent: adaptasi in-match (spec §3).
//
// Fungsi MURNI (tanpa I/O, tanpa Math.random): diberi MatchState engine
// + filosofi + kesulitan + konteks, mengembalikan CoachCommand[] yang
// VALID untuk engine (tipe dari src/lib/engine/live/types.ts).
//
// Yang dideteksi:
// - Skor: tertinggal -> menyerang (urgensi, garis naik, formasi menyerang,
//   kiper maju di menit akhir); unggul -> bertahan (tempo turun, garis
//   turun, pressing turun, shout calm-down).
// - Kelemahan formasi kita (detectWeakness): full-back tinggi, sayap
//   terbuka, kalah jumlah di tengah, tanpa gelandang bertahan, pemain
//   kelelahan, bermain dengan 10 orang.
// - Kartu: pemain kita yang sudah kuning jadi target (shout get-stuck-in);
//   tim yang bermain dengan 10 orang mengubah rencana.
// - Pergantian: pemain lawan yang kelelahan diganti dari bangku cadangan
//   (butuh MatchContext.opponentBench — tanpa itu tidak ada perintah sub).
//
// Rate-limit: adaptasi "interval" hanya boleh tiap
// difficultyModifiers().adaptationIntervalMinutes menit; pemicu
// "goal" / "red-card" / "halftime" selalu lolos. Ini mencegah spam
// perintah tiap evaluasi.
//
// BATAS JUJUR (lihat README.md): engine hari ini TIDAK punya perintah
// "serang sayap kiri" atau "target pemain X" per individu — jadi
// eksploitasi sisi/individu diterjemahkan ke perintah terdekat yang
// VALID (width/passingDirectness/pressing/shout). Perintah yang
// dikeluarkan di sini selalu valid; yang belum bisa diekspresikan
// dicatat sebagai celah integrasi, bukan dipalsukan.

import { getFormation } from "../tactical-engine";
import type {
  CoachCommand,
  Difficulty,
  MatchState,
  PlayerState,
  TeamIndex,
} from "../live/types";
import { difficultyModifiers } from "./difficulty";
import type { Philosophy } from "./types";
import type { MatchContext, Weakness, WeaknessKind } from "./types";

export type { MatchContext, Weakness, WeaknessKind };

const FIELD_LENGTH = 105;
const FIELD_WIDTH = 68;
const FIELD_CENTER_X = FIELD_LENGTH / 2;
const FIELD_CENTER_Y = FIELD_WIDTH / 2;

/** Menit pertandingan dari MatchState (clockSeconds). */
export function minuteOf(state: MatchState): number {
  return Math.floor(state.clockSeconds / 60);
}

/**
 * Arah serangan tim pada menit tertentu. Engine: home menyerang +x di
 * babak pertama, bertukar di babak kedua. Perkiraan babak dari menit
 * (<=45 = babak 1) — cukup untuk deteksi sisi; extra time diabaikan.
 */
export function attackDirFor(team: TeamIndex, minute: number): 1 | -1 {
  const homeDir: 1 | -1 = minute <= 45 ? 1 : -1;
  return team === 0 ? homeDir : homeDir === 1 ? -1 : 1;
}

type Flank = "left" | "right" | "centre" | "both";

function flankOf(y: number): "left" | "right" | "centre" {
  if (y < FIELD_CENTER_Y - 12) return "left";
  if (y > FIELD_CENTER_Y + 12) return "right";
  return "centre";
}

function pushWeakness(
  list: Weakness[],
  kind: WeaknessKind,
  severity: 1 | 2 | 3,
  zone: Flank,
  description: string,
  counter: string,
): void {
  list.push({
    id: `${kind}-${zone}-${list.length + 1}`,
    kind,
    severity,
    zone,
    description,
    counter,
  });
}

/**
 * Deteksi kelemahan tim kita dari formasi + posisi live pemain.
 *
 * - Struktural (dari slot formasi): tanpa gelandang bertahan (CDM),
 *   tiga bek tanpa wing-back (sayap belakang terbuka).
 * - Live (dari PlayerState): full-back yang terlalu tinggi, sisi yang
 *   pemainnya kelelahan (stamina < 35), kalah jumlah di tengah (bila
 *   `opponentPlayers` disertakan), bermain dengan 10 orang.
 *
 * `ourAttackDir` = arah serangan kita (1 = menyerang +x). Bila tidak
 * diisi, diasumsikan +x (babak pertama, tim home).
 */
export function detectWeakness(
  ourFormationId: string,
  ourPlayers: PlayerState[],
  options: {
    opponentPlayers?: PlayerState[];
    ourAttackDir?: 1 | -1;
  } = {},
): Weakness[] {
  const weaknesses: Weakness[] = [];
  const dir = options.ourAttackDir ?? 1;
  // PlayerState dari getState() hanya berisi pemain on-field.
  const onField = ourPlayers;
  const outfield = ourPlayers.filter((p) => p.position !== "GK");

  // --- Struktural dari formasi ---
  const formation = getFormation(ourFormationId);
  if (formation) {
    const details = formation.slots.map((s) => s.detail);
    const dmCount = details.filter((d) => d === "CDM").length;
    if (dmCount === 0) {
      pushWeakness(
        weaknesses,
        "no-defensive-midfielder",
        2,
        "centre",
        `Formasi ${ourFormationId} tidak punya gelandang bertahan (CDM) — ruang di depan bek tengah terbuka untuk umpan terobosan.`,
        "Serang lewat tengah dengan operan langsung / through pass ke penyerang.",
      );
    }
    const dfCount = formation.slots.filter((s) => s.position === "DF").length;
    const hasWingBack = details.some((d) => d === "LWB" || d === "RWB");
    if (dfCount === 3 && !hasWingBack) {
      pushWeakness(
        weaknesses,
        "exposed-flank",
        2,
        "both",
        `Formasi ${ourFormationId} memakai tiga bek tanpa wing-back — gelandang sayap harus turun jauh, ruang di belakang mereka terbuka.`,
        "Serang lewat sayap dengan bola panjang diagonal dan winger yang menusuk.",
      );
    }
  }

  // --- Kalah jumlah di tengah ---
  if (options.opponentPlayers) {
    const ourMF = ourPlayers.filter((p) => p.position === "MF").length;
    const oppMF = options.opponentPlayers.filter(
      (p) => p.position === "MF",
    ).length;
    if (oppMF - ourMF >= 2) {
      pushWeakness(
        weaknesses,
        "midfield-outnumbered",
        3,
        "centre",
        `Lini tengah kita kalah jumlah (${ourMF} vs ${oppMF} gelandang) — lawan mengontrol tengah dan sirkulasi bola.`,
        "Overload tengah: tambah gelandang (ganti ke 3-5-2 / 4-3-3) atau naikkan pressing di tengah.",
      );
    } else if (oppMF - ourMF === 1) {
      pushWeakness(
        weaknesses,
        "midfield-outnumbered",
        1,
        "centre",
        `Lini tengah kita kalah satu pemain (${ourMF} vs ${oppMF}) — lawan sedikit lebih leluasa mengatur tempo.`,
        "Rapatkan jarak antar lini dan naikkan pressing gelandang.",
      );
    }
  }

  // --- Full-back terlalu tinggi (DF yang posisinya sudah di sepertiga serang) ---
  const advancedByFlank: Record<"left" | "right", number> = {
    left: 0,
    right: 0,
  };
  for (const p of ourPlayers) {
    if (p.position !== "DF") continue;
    const progress = (p.x - FIELD_CENTER_X) * dir;
    if (progress > 22) {
      const flank = flankOf(p.y);
      if (flank === "left" || flank === "right") {
        advancedByFlank[flank] += 1;
      }
    }
  }
  (["left", "right"] as const).forEach((flank) => {
    if (advancedByFlank[flank] >= 1) {
      pushWeakness(
        weaknesses,
        "high-fullbacks",
        advancedByFlank[flank] >= 2 ? 3 : 2,
        flank,
        `Bek sayap ${flank === "left" ? "kiri" : "kanan"} kita terlalu tinggi — ruang di belakangnya terbuka untuk serangan balik.`,
        `Serang sayap ${flank === "left" ? "kiri" : "kanan"} dengan bola panjang ke belakang bek sayap.`,
      );
    }
  });

  // --- Sisi yang pemainnya kelelahan (stamina < 35) ---
  const tiredByFlank: Record<"left" | "right" | "centre", number> = {
    left: 0,
    right: 0,
    centre: 0,
  };
  for (const p of outfield) {
    if (p.stamina < 35) tiredByFlank[flankOf(p.y)] += 1;
  }
  (["left", "right", "centre"] as const).forEach((flank) => {
    if (tiredByFlank[flank] >= 2) {
      pushWeakness(
        weaknesses,
        "tired-flank",
        2,
        flank,
        `${tiredByFlank[flank]} pemain di sisi ${flank} kelelahan (stamina < 35) — duel dan lari balik melemah.`,
        `Target sisi ${flank}: naikkan tempo dan pressing ke arah pemain yang kelelahan.`,
      );
    } else if (tiredByFlank[flank] === 1 && flank !== "centre") {
      pushWeakness(
        weaknesses,
        "tired-flank",
        1,
        flank,
        `Satu pemain di sisi ${flank} mulai kelelahan (stamina < 35).`,
        `Arahkan serangan sesekali ke sisi ${flank}.`,
      );
    }
  });

  // --- Bermain dengan 10 orang (getState hanya berisi pemain on-field) ---
  if (onField.length < 11) {
    pushWeakness(
      weaknesses,
      "man-down",
      3,
      "both",
      `Kita bermain dengan ${onField.length} orang — satu sisi lapangan pasti kosong.`,
      "Lebarkan permainan dan eksploitasi keunggulan jumlah di semua sisi.",
    );
  }

  return weaknesses;
}

// ---------------------------------------------------------------------------
// adaptTactics
// ---------------------------------------------------------------------------

type TweakPayload = Partial<{
  urgency: number | "increase" | "decrease";
  width: number | "wider" | "narrower";
  passingDirectness: number | "direct" | "shorter";
  pressing: number | "increase" | "decrease";
  defensiveLine: number | "push" | "drop";
  gkJoinAttack: boolean;
}>;

const ATTACKING_FORMATION = "3-4-3";
const MIDFIELD_OVERLOAD_FORMATION = "3-5-2";
const PROTECT_LEAD_FORMATION = "5-4-1";

/**
 * Otak adaptasi lawan. Murni + deterministik: input sama -> perintah sama.
 *
 * Urutan keputusan:
 *  1. Rate-limit interval (kecuali goal/red-card/halftime).
 *  2. Skor + menit (mesin utama: kejar gol / pertahankan keunggulan).
 *  3. Keunggulan jumlah (kartu merah di salah satu tim).
 *  4. Kelemahan formasi kita (detectWeakness).
 *  5. Kartu kuning kita (target pemain yang sudah dikartu).
 *  6. Pergantian pemain lawan yang kelelahan (bila bench tersedia).
 *  7. Team talk saat jeda.
 */
export function adaptTactics(
  state: MatchState,
  philosophy: Philosophy,
  difficulty: Difficulty,
  context: MatchContext,
): CoachCommand[] {
  const minute = minuteOf(state);
  const opponentTeam = context.opponentTeam ?? 1;
  const ourTeam = context.ourTeam ?? 0;
  const modifiers = difficultyModifiers(difficulty);

  // 0. Belum kickoff / sudah selesai: tidak ada adaptasi.
  if (state.phase !== "playing" && context.trigger !== "halftime") {
    return [];
  }

  // 1. Rate-limit untuk pemicu interval.
  if (
    context.trigger === "interval" &&
    context.lastAdaptationMinute !== null &&
    minute - context.lastAdaptationMinute < modifiers.adaptationIntervalMinutes
  ) {
    return [];
  }

  // 7. Team talk jeda (tanpa perintah taktik lain).
  if (context.trigger === "halftime") {
    const goalDiff = state.score[opponentTeam] - state.score[ourTeam];
    const kind =
      goalDiff < 0 ? "passionate" : goalDiff > 0 ? "calm" : "demanding";
    return [{ type: "teamtalk", payload: { kind } }];
  }

  const goalDiff = state.score[opponentTeam] - state.score[ourTeam];
  const ourPlayers = state.players.filter((p) => p.team === ourTeam);
  const oppPlayers = state.players.filter((p) => p.team === opponentTeam);
  const tweak: TweakPayload = {};
  let mentality: CoachCommand["payload"] | null = null;
  let formation: string | null = null;
  let tempo: number | "increase" | "decrease" | null = null;
  let shout: string | null = null;

  // 2. Skor + menit.
  if (goalDiff < 0) {
    // TERTINGGAL — kejar gol.
    if (minute >= 75) {
      mentality = { value: "very-attacking" };
      tweak.urgency = "increase";
      tweak.defensiveLine = "push";
      tempo = "increase";
      formation = ATTACKING_FORMATION;
      shout = "demand-more";
      if (minute >= 80) tweak.gkJoinAttack = true;
    } else if (minute >= 60) {
      mentality = { value: "attacking" };
      tweak.urgency = "increase";
      tweak.defensiveLine = "push";
      shout = "demand-more";
    } else if (minute >= 45) {
      mentality = { value: "attacking" };
      tweak.urgency = "increase";
    } else {
      tweak.urgency = "increase";
    }
  } else if (goalDiff > 0) {
    // UNGGUL — pertahankan.
    if (minute >= 75) {
      mentality = { value: "defensive" };
      tempo = "decrease";
      tweak.pressing = "decrease";
      tweak.defensiveLine = "drop";
      shout = "calm-down";
    } else if (minute >= 60) {
      tempo = "decrease";
      tweak.defensiveLine = "drop";
    } else {
      tweak.pressing = "decrease";
    }
  } else {
    // IMBANG — makin agresif di akhir laga.
    if (minute >= 80) {
      mentality = { value: "attacking" };
      tweak.urgency = "increase";
    } else if (minute >= 70) {
      tweak.urgency = "increase";
    }
  }

  // 3. Keunggulan jumlah (kartu merah).
  const oppCount = oppPlayers.length;
  const ourCount = ourPlayers.length;
  if (oppCount < 11 && goalDiff >= 0) {
    // Lawan (AI) bermain dengan 10 orang dan tidak tertinggal: bertahan.
    mentality = { value: "defensive" };
    formation = PROTECT_LEAD_FORMATION;
    tweak.defensiveLine = "drop";
  } else if (ourCount < 11 && goalDiff <= 0) {
    // Kita bermain dengan 10 orang: AI mengeksploitasi.
    if (!mentality) mentality = { value: "attacking" };
    tweak.width = "wider";
    tweak.pressing = "increase";
  }

  // 4. Kelemahan formasi kita.
  const weaknesses = detectWeakness(context.ourFormation, ourPlayers, {
    opponentPlayers: oppPlayers,
    ourAttackDir: attackDirFor(ourTeam, minute),
  });
  const severe = weaknesses.filter((w) => w.severity >= 2);
  for (const w of severe) {
    if (goalDiff > 0 && minute >= 60) continue; // unggul di akhir: jangan ambil risiko
    switch (w.kind) {
      case "high-fullbacks":
      case "exposed-flank":
        tweak.width = "wider";
        tweak.passingDirectness = "direct";
        break;
      case "midfield-outnumbered":
        if (!formation && philosophy.tactics.formation !== MIDFIELD_OVERLOAD_FORMATION) {
          formation = MIDFIELD_OVERLOAD_FORMATION;
        }
        break;
      case "tired-flank":
        tweak.pressing = "increase";
        if (!tempo) tempo = "increase";
        break;
      case "no-defensive-midfielder":
        tweak.passingDirectness = "direct";
        break;
      case "man-down":
        tweak.width = "wider";
        break;
      default:
        break;
    }
  }

  // 5. Kartu kuning kita: target pemain yang sudah dikartu (shout agresif).
  if (!shout && goalDiff <= 0) {
    const ourYellows = state.events.filter(
      (e) => e.type === "yellow" && e.team === ourTeam,
    ).length;
    if (ourYellows >= 1) shout = "get-stuck-in";
  }

  // Susun perintah (maks 5, urutan: mentality, formation, tweak, tempo, shout).
  const commands: CoachCommand[] = [];
  if (mentality) {
    commands.push({ type: "mentality", payload: mentality });
  }
  if (formation && formation !== philosophy.tactics.formation) {
    commands.push({ type: "formation", payload: { formation } });
  }
  if (Object.keys(tweak).length > 0) {
    commands.push({ type: "tweak", payload: tweak });
  }
  if (tempo) {
    commands.push({ type: "tempo", payload: { value: tempo } });
  }
  if (shout) {
    commands.push({ type: "shout", payload: { kind: shout } });
  }

  // 6. Pergantian: pemain lawan paling lelah diganti (bila bench tersedia).
  const sub = pickSubstitution(state, opponentTeam, context, modifiers);
  if (sub) commands.push(sub);

  return commands.slice(0, 5);
}

/**
 * Pilih pergantian lawan: pemain on-field paling lelah (bukan GK)
 * diganti pemain bench seposisi dengan stamina layak. Gate menit +
 * ambang stamina diskalakan substitutionAggression (makin sulit makin
 * cepat mengganti). Mengembalikan null bila tidak ada kandidat.
 */
function pickSubstitution(
  state: MatchState,
  opponentTeam: TeamIndex,
  context: MatchContext,
  modifiers: ReturnType<typeof difficultyModifiers>,
): CoachCommand | null {
  const bench = context.opponentBench;
  if (!bench || bench.length === 0) return null;
  const minute = minuteOf(state);
  const minuteGate = Math.round(70 - modifiers.substitutionAggression * 15);
  const staminaThreshold = Math.round(
    25 + modifiers.substitutionAggression * 15,
  );
  const oppPlayers = state.players.filter(
    (p) => p.team === opponentTeam && p.position !== "GK",
  );
  const tired = oppPlayers
    .filter((p) => p.stamina < staminaThreshold || p.stamina < 25)
    .sort((a, b) => a.stamina - b.stamina)[0];
  if (!tired) return null;
  if (minute < minuteGate && tired.stamina >= 25) return null;
  const replacement = bench
    .filter((b) => b.position === tired.position && b.stamina >= 70)
    .sort((a, b) => b.overall - a.overall)[0];
  if (!replacement) return null;
  return {
    type: "substitution",
    payload: { outId: tired.id, inId: replacement.id },
  };
}
