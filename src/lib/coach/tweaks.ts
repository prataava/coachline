// COACHLINE — Coach Mode: definisi Tactical Tweaks, Shouts, Team Talk.
//
// Sumber: spec §2A/§7 + riset FM27 (03-taktik.md §17–18, 06-matchday.md
// §15). Semua entri memetakan ke CoachCommand engine live
// (src/lib/engine/live, applyCoachCommand) — BUKAN label: tweak/shout/
// team talk yang didukung engine mengubah simulasi secara nyata.
//
// BATAS JUJUR (engine v1, 30 Nov 2026):
// - "Swap wingers" TIDAK didukung engine: tidak ada CoachCommand yang
//   menukar dua pemain lapangan. Entri ini ditandai supported: false dan
//   UI menonaktifkannya dengan penjelasan (bukan pura-pura berfungsi).
// - Engine tidak punya instruksi per pemain; instruksi individu di
//   LineupPanel memetakan ke perintah tim terdekat dan UI memberi label
//   cakupannya ("Tim" / "Kiper").

import type { CoachCommand, Tactics } from "@/lib/engine/live/types";

export type TweakId =
  | "urgency-up"
  | "urgency-down"
  | "wider"
  | "narrower"
  | "direct"
  | "shorter"
  | "pressing-up"
  | "pressing-down"
  | "swap-wingers"
  | "line-push"
  | "line-drop"
  | "gk-join-attack";

export interface TweakDef {
  id: TweakId;
  /** Label tombol (Bahasa Indonesia, istilah FM27 di deskripsi). */
  label: string;
  description: string;
  /** Perintah engine saat tweak DINYALAKAN (undefined = tidak didukung). */
  onCommand?: CoachCommand;
  /** Perintah engine saat tweak DIMATIKAN (mengembalikan efeknya). */
  offCommand?: CoachCommand;
  /** false = engine v1 tidak mendukung; UI harus menonaktifkan. */
  supported: boolean;
  /** Alasan bila tidak didukung. */
  unsupportedReason?: string;
}

/**
 * 12 Tactical Tweaks dari spec §7. Aturan FM27 yang diikuti: tweak tetap
 * aktif sampai dimatikan, tanpa batas jumlah tweak aktif bersamaan.
 */
export const TACTICAL_TWEAKS: TweakDef[] = [
  {
    id: "urgency-up",
    label: "Naikkan urgensi",
    description: "Tim bermain lebih mendesak (tempo + pressing naik sementara).",
    onCommand: { type: "tweak", payload: { urgency: "increase" } },
    offCommand: { type: "tweak", payload: { urgency: "decrease" } },
    supported: true,
  },
  {
    id: "urgency-down",
    label: "Turunkan urgensi",
    description: "Tim bermain lebih tenang, jaga penguasaan bola.",
    onCommand: { type: "tweak", payload: { urgency: "decrease" } },
    offCommand: { type: "tweak", payload: { urgency: "increase" } },
    supported: true,
  },
  {
    id: "wider",
    label: "Bermain lebih lebar",
    description: "Eksploitasi lebar lapangan; winger membuka ruang.",
    onCommand: { type: "tweak", payload: { width: "wider" } },
    offCommand: { type: "tweak", payload: { width: "narrower" } },
    supported: true,
  },
  {
    id: "narrower",
    label: "Bermain lebih sempit",
    description: "Tim merapat ke tengah, tutup ruang antar lini.",
    onCommand: { type: "tweak", payload: { width: "narrower" } },
    offCommand: { type: "tweak", payload: { width: "wider" } },
    supported: true,
  },
  {
    id: "direct",
    label: "Umpan lebih langsung",
    description: "Umpan panjang/direct ke depan (go longer).",
    onCommand: { type: "tweak", payload: { passingDirectness: "direct" } },
    offCommand: { type: "tweak", payload: { passingDirectness: "shorter" } },
    supported: true,
  },
  {
    id: "shorter",
    label: "Umpan lebih pendek",
    description: "Build-up pendek, sabar dari belakang.",
    onCommand: { type: "tweak", payload: { passingDirectness: "shorter" } },
    offCommand: { type: "tweak", payload: { passingDirectness: "direct" } },
    supported: true,
  },
  {
    id: "pressing-up",
    label: "Naikkan pressing",
    description: "Lebih banyak pemain menekan, radius pressing lebih besar.",
    onCommand: { type: "tweak", payload: { pressing: "increase" } },
    offCommand: { type: "tweak", payload: { pressing: "decrease" } },
    supported: true,
  },
  {
    id: "pressing-down",
    label: "Kurangi pressing",
    description: "Turunkan intensitas pressing, hemat stamina.",
    onCommand: { type: "tweak", payload: { pressing: "decrease" } },
    offCommand: { type: "tweak", payload: { pressing: "increase" } },
    supported: true,
  },
  {
    id: "swap-wingers",
    label: "Tukar winger",
    description: "Winger kiri dan kanan bertukar sisi.",
    supported: false,
    unsupportedReason:
      "Belum didukung engine v1: tidak ada perintah untuk menukar dua pemain yang sedang di lapangan.",
  },
  {
    id: "line-push",
    label: "Naikkan garis bertahan",
    description: "Garis bertahan maju, jebak lawan di area mereka.",
    onCommand: { type: "tweak", payload: { defensiveLine: "push" } },
    offCommand: { type: "tweak", payload: { defensiveLine: "drop" } },
    supported: true,
  },
  {
    id: "line-drop",
    label: "Turunkan garis bertahan",
    description: "Garis bertahan mundur, jaga ruang di belakang.",
    onCommand: { type: "tweak", payload: { defensiveLine: "drop" } },
    offCommand: { type: "tweak", payload: { defensiveLine: "push" } },
    supported: true,
  },
  {
    id: "gk-join-attack",
    label: "Kiper ikut menyerang",
    description: "Kiper maju saat tim menguasai bola di sepertiga akhir.",
    onCommand: { type: "tweak", payload: { gkJoinAttack: true } },
    offCommand: { type: "tweak", payload: { gkJoinAttack: false } },
    supported: true,
  },
];

// ---------------------------------------------------------------------------
// Shouts — arahan emosional (FM27: memengaruhi mental state, bukan formasi).
// Engine: efek 5 menit sim (300 detik).
// ---------------------------------------------------------------------------

export type ShoutKind =
  | "get-stuck-in"
  | "calm-down"
  | "push-up"
  | "focus"
  | "demand-more";

export interface ShoutDef {
  kind: ShoutKind;
  label: string;
  description: string;
  /** Efek engine (dari README engine live). */
  effect: string;
}

export const SHOUTS: ShoutDef[] = [
  {
    kind: "get-stuck-in",
    label: "Get Stuck In",
    description: "Tegas dalam duel — masuk ke tekel.",
    effect: "Tekel lebih agresif selama 5 menit.",
  },
  {
    kind: "calm-down",
    label: "Calm Down",
    description: "Tenangkan tim, kurangi keputusan terburu-buru.",
    effect: "Peluang pelanggaran berkurang selama 5 menit.",
  },
  {
    kind: "push-up",
    label: "Push Up",
    description: "Dorong tim naik, tekan lawan di area mereka.",
    effect: "Garis tim naik selama 5 menit.",
  },
  {
    kind: "focus",
    label: "Focus",
    description: "Fokus kembali — jaga konsentrasi.",
    effect: "Pressing naik selama 5 menit.",
  },
  {
    kind: "demand-more",
    label: "Demand More",
    description: "Tuntut lebih dari semua pemain.",
    effect: "Pressing + urgensi naik selama 5 menit.",
  },
];

/** Durasi efek shout di engine (detik sim). */
export const SHOUT_DURATION_SECONDS = 300;

export function shoutCommand(kind: ShoutKind): CoachCommand {
  return { type: "shout", payload: { kind } };
}

// ---------------------------------------------------------------------------
// Team Talk — pre-match, half-time, (post-match ditangani halaman hasil).
// Engine: calm = +3 stamina semua pemain home; passionate = shout
// demand-more 10 menit; demanding = pressing +0.1.
// ---------------------------------------------------------------------------

export type TeamTalkKind = "calm" | "passionate" | "demanding";

export interface TeamTalkDef {
  kind: TeamTalkKind;
  label: string;
  description: string;
  engineEffect: string;
}

export const TEAM_TALKS: TeamTalkDef[] = [
  {
    kind: "calm",
    label: "Tenang & Percaya Diri",
    description: "Tenangkan tim, jaga emosi tetap stabil.",
    engineEffect: "+3 stamina semua pemain.",
  },
  {
    kind: "passionate",
    label: "Semangat Membara",
    description: "Bakar semangat tim sebelum/sesudah turun minum.",
    engineEffect: "Efek 'Demand More' selama 10 menit.",
  },
  {
    kind: "demanding",
    label: "Tuntut Lebih",
    description: "Tekan tim untuk bekerja lebih keras.",
    engineEffect: "Pressing tim naik +0,1.",
  },
];

export function teamTalkCommand(kind: TeamTalkKind): CoachCommand {
  return { type: "teamtalk", payload: { kind } };
}

/**
 * Rekomendasi asisten untuk half-time berdasarkan skor (bukan perintah).
 * Parameter SELALU dari sisi tim pengguna: skor tim pengguna dulu, lalu
 * skor lawan. Pemanggil WAJIB mengorientasikan skor bila tim pengguna
 * adalah tim tandang — kalau tidak, saran terbalik saat pengguna tandang
 * (bug Des 2026: Madrid tandang unggul 2–4 disarankan "Tuntut Lebih —
 * tim tertinggal" karena fungsi dipanggil dengan skor kandang dulu).
 */
export function recommendTeamTalk(
  userScore: number,
  opponentScore: number,
): TeamTalkKind {
  if (userScore < opponentScore) return "demanding";
  if (userScore - opponentScore >= 2) return "calm";
  return "passionate";
}

// ---------------------------------------------------------------------------
// Panel taktik — kontrol yang memetakan langsung ke CoachCommand.
// ---------------------------------------------------------------------------

export const MENTALITIES: {
  value: Tactics["mentality"];
  label: string;
}[] = [
  { value: "defensive", label: "Bertahan" },
  { value: "balanced", label: "Seimbang" },
  { value: "attacking", label: "Menyerang" },
  { value: "very-attacking", label: "Sangat Menyerang" },
];

export function mentalityCommand(
  value: Tactics["mentality"],
): CoachCommand {
  return { type: "mentality", payload: { value } };
}

export function tempoCommand(value: number): CoachCommand {
  return { type: "tempo", payload: { value } };
}

export function pressingCommand(value: number): CoachCommand {
  return { type: "pressing", payload: { value } };
}

export function formationCommand(formation: string): CoachCommand {
  return { type: "formation", payload: { formation } };
}
