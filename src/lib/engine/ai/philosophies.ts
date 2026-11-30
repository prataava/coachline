// COACHLINE — AI Opponent: 7 filosofi lawan (spec §3).
//
// Setiap filosofi = parameter taktik KONKRET (Tactics kanonis engine,
// src/lib/engine/live/types.ts) + narasi In/Out of Possession ala riset
// FM27 (03-taktik.md: dua formasi, tactical tweaks, shouts).
//
// Nilai 0..1 mengikuti skala Tactics engine. Ketujuh filosofi DIBUAT
// berbeda satu sama lain di banyak sumbu sekaligus (bukan satu angka) —
// diuji di tests/unit/ai-opponent.test.ts (pairwise distinct).

import type { Tactics } from "../live/types";
import type { Philosophy, PhilosophyId } from "./types";

function tactics(partial: Tactics): Tactics {
  return partial;
}

export const PHILOSOPHIES: Record<PhilosophyId, Philosophy> = {
  possession: {
    id: "possession",
    name: "Possession-Oriented",
    nameEn: "Possession-oriented",
    shortDescription:
      "Menguasai bola lewat operan pendek sabar, membangun dari belakang, dan menekan lawan dengan sirkulasi bola.",
    tactics: tactics({
      formation: "4-3-3",
      mentality: "balanced",
      tempo: 0.45,
      width: 0.65,
      passingDirectness: 0.2,
      pressing: 0.55,
      defensiveLine: 0.6,
      lineOfEngagement: 0.55,
      tackling: "normal",
      offsideTrap: false,
      counterPress: true,
      counterAttack: false,
      gkJoinAttack: false,
      urgency: 0.5,
    }),
    buildUp: "short",
    gkDistribution: "short",
    traits: [
      "Build-up pendek dari kiper",
      "Operan pendek berisiko rendah",
      "Counter-press saat kehilangan bola",
      "Full-back naik membantu sirkulasi",
    ],
    strengths: [
      "Sulit direbut — lawan jarang memegang bola",
      "Mengontrol tempo pertandingan",
      "Menciptakan keunggulan jumlah di tengah",
    ],
    weaknesses: [
      "Rentan serangan balik saat kehilangan bola di tengah",
      "Lambat menembus blok rendah yang disiplin",
      "Garis bertahan menengah bisa dieksploitasi umpan terobosan",
    ],
    inPossession:
      "4-3-3 melebar; gelandang turun menjemput bola, sayap melebar, operan pendek sabar sampai celah terbuka.",
    outOfPossession:
      "Counter-press 5 detik pertama; bila gagal, mundur ke blok menengah 4-1-4-1.",
  },

  "high-pressing": {
    id: "high-pressing",
    name: "High Pressing",
    nameEn: "High pressing",
    shortDescription:
      "Menekan agresif sejak di sepertiga akhir lawan, memaksa kesalahan build-up dan merebut bola sedekat mungkin dengan gawang.",
    tactics: tactics({
      formation: "4-2-3-1",
      mentality: "attacking",
      tempo: 0.7,
      width: 0.6,
      passingDirectness: 0.45,
      pressing: 0.95,
      defensiveLine: 0.75,
      lineOfEngagement: 0.9,
      tackling: "aggressive",
      offsideTrap: false,
      counterPress: true,
      counterAttack: true,
      gkJoinAttack: false,
      urgency: 0.65,
    }),
    buildUp: "mixed",
    gkDistribution: "mixed",
    traits: [
      "Pressing 2 pemain ke pembawa bola",
      "Garis engagement sangat tinggi",
      "Tekel agresif di area lawan",
      "Transisi cepat setelah merebut bola",
    ],
    strengths: [
      "Menciptakan peluang dari kesalahan lawan",
      "Lawan sulit keluar dari tekanan",
      "Intensitas tinggi mematahkan ritme",
    ],
    weaknesses: [
      "Ruang besar di belakang garis tinggi — umpan panjang mematikan",
      "Stamina terkuras; pressing melemah di babak kedua",
      "Rawan kartu karena tekel agresif",
    ],
    inPossession:
      "Tempo cepat, operan vertikal setelah merebut bola; sayap menusuk ke dalam.",
    outOfPossession:
      "Pressing tinggi terkoordinasi; garis bertahan naik mengikuti bola.",
  },

  "counter-attack": {
    id: "counter-attack",
    name: "Counter Attacking",
    nameEn: "Counter attacking",
    shortDescription:
      "Bertahan kompak di blok menengah, lalu menyerang dengan kecepatan kilat begitu merebut bola — operan langsung ke penyerang cepat.",
    tactics: tactics({
      formation: "4-4-2",
      mentality: "balanced",
      tempo: 0.75,
      width: 0.5,
      passingDirectness: 0.85,
      pressing: 0.35,
      defensiveLine: 0.3,
      lineOfEngagement: 0.3,
      tackling: "normal",
      offsideTrap: false,
      counterPress: false,
      counterAttack: true,
      gkJoinAttack: false,
      urgency: 0.5,
    }),
    buildUp: "long",
    gkDistribution: "long",
    traits: [
      "Blok menengah kompak tanpa bola",
      "Operan langsung ke depan saat transisi",
      "Penyerang cepat berlari ke ruang kosong",
      "Tidak memaksakan penguasaan bola",
    ],
    strengths: [
      "Mematikan saat lawan terlalu banyak pemain maju",
      "Efisien: sedikit peluang, konversi tinggi",
      "Sulit ditembus karena dua lapis pertahanan",
    ],
    weaknesses: [
      "Kesulitan bila harus membongkar lawan yang bertahan",
      "Penguasaan bola rendah — lawan mengontrol laga",
      "Bergantung pada kecepatan penyerang; bila dikunci, buntu",
    ],
    inPossession:
      "Transisi kilat: 2–3 operan langsung ke penyerang; sayap berlari ke ruang di belakang full-back lawan.",
    outOfPossession:
      "Blok 4-4-2 rapat di tengah; memancing lawan maju lalu menyerang ruang yang ditinggalkan.",
  },

  "low-block": {
    id: "low-block",
    name: "Low Block",
    nameEn: "Low block",
    shortDescription:
      "Parkir bus: dua lapis pertahanan dalam di depan kotak sendiri, menutup ruang tengah, dan hanya menyerang dari bola mati atau serangan balik sesekali.",
    tactics: tactics({
      formation: "5-4-1",
      mentality: "defensive",
      tempo: 0.35,
      width: 0.4,
      passingDirectness: 0.6,
      pressing: 0.2,
      defensiveLine: 0.15,
      lineOfEngagement: 0.15,
      tackling: "normal",
      offsideTrap: false,
      counterPress: false,
      counterAttack: true,
      gkJoinAttack: false,
      urgency: 0.35,
    }),
    buildUp: "long",
    gkDistribution: "long",
    traits: [
      "Garis bertahan sangat rendah (5 bek)",
      "Pressing minimal — hanya di sepertiga sendiri",
      "Menutup jalur tengah, memaksa lawan ke sayap",
      "Tempo lambat saat memegang bola",
    ],
    strengths: [
      "Sangat sulit ditembus lewat tengah",
      "Membuat frustrasi tim yang mengandalkan kombinasi pendek",
      "Bola mati dan serangan balik tetap berbahaya",
    ],
    weaknesses: [
      "Memberi lawan penguasaan dan tembakan jarak jauh",
      "Sayap terbuka untuk crossing berulang",
      "Sulit mengejar ketertinggalan — butuh keluar dari blok",
    ],
    inPossession:
      "Sabar dan langsung: bola panjang ke striker tunggal, dukung dari gelandang.",
    outOfPossession:
      "Blok 5-4-1 dalam; dua gelandang sayap turun sejajar bek, striker sendirian menekan kiper.",
  },

  direct: {
    id: "direct",
    name: "Direct Football",
    nameEn: "Direct football",
    shortDescription:
      "Bola panjang dan cepat ke depan — menargetkan striker target-man atau sayap cepat, duel udara, dan bola kedua.",
    tactics: tactics({
      formation: "4-4-2",
      mentality: "balanced",
      tempo: 0.65,
      width: 0.55,
      passingDirectness: 0.95,
      pressing: 0.5,
      defensiveLine: 0.45,
      lineOfEngagement: 0.45,
      tackling: "normal",
      offsideTrap: false,
      counterPress: false,
      counterAttack: true,
      gkJoinAttack: false,
      urgency: 0.55,
    }),
    buildUp: "long",
    gkDistribution: "long",
    traits: [
      "Operan panjang dari kiper dan bek",
      "Target-man menahan bola untuk pelari kedua",
      "Crossing awal dari sayap",
      "Berburu bola kedua di area lawan",
    ],
    strengths: [
      "Melewati pressing lawan dengan satu operan",
      "Efektif melawan garis bertahan tinggi",
      "Duel udara dan bola mati berbahaya",
    ],
    weaknesses: [
      "Kehilangan bola sering — penguasaan rendah",
      "Mudah ditebak bila target-man dikunci",
      "Kualitas operan pendek di bawah tekanan buruk",
    ],
    inPossession:
      "Bola panjang ke target-man; gelandang dan sayap berlari menyambut bola kedua.",
    outOfPossession:
      "Blok 4-4-2 menengah; pressing secukupnya, fokus memenangkan duel udara.",
  },

  "positional-play": {
    id: "positional-play",
    name: "Positional Play",
    nameEn: "Positional play",
    shortDescription:
      "Penguasaan posisi yang ketat: tiap pemain menempati zona, menciptakan keunggulan jumlah lokal, dan membongkar lawan lewat rotasi dan operan segitiga.",
    tactics: tactics({
      formation: "4-3-3",
      mentality: "balanced",
      tempo: 0.5,
      width: 0.75,
      passingDirectness: 0.15,
      pressing: 0.6,
      defensiveLine: 0.7,
      lineOfEngagement: 0.6,
      tackling: "normal",
      offsideTrap: true,
      counterPress: true,
      counterAttack: false,
      gkJoinAttack: false,
      urgency: 0.5,
    }),
    buildUp: "short",
    gkDistribution: "short",
    traits: [
      "Lebar maksimal — sayap menempel garis",
      "Operan segitiga di setiap zona",
      "Offside trap dengan garis tinggi",
      "Rotasi posisi gelandang dan sayap",
    ],
    strengths: [
      "Membuka pertahanan rapat lewat lebar lapangan",
      "Struktur rapi — sulit diserang balik",
      "Kontrol ruang penuh saat menguasai bola",
    ],
    weaknesses: [
      "Offside trap berisiko — satu umpan lolos = peluang emas",
      "Butuh pemain teknis tinggi di semua lini",
      "Lambat bila lawan bertahan sangat dalam dan sabar",
    ],
    inPossession:
      "4-3-3 melebar penuh; gelandang membentuk segitiga, full-back naik ke half-space.",
    outOfPossession:
      "Garis tinggi + offside trap; counter-press terstruktur untuk merebut kembali dalam 5 detik.",
  },

  "high-line": {
    id: "high-line",
    name: "High Defensive Line",
    nameEn: "High defensive line",
    shortDescription:
      "Garis bertahan sangat tinggi untuk memampatkan lapangan, menjebak offside, dan menekan lawan di wilayahnya sendiri.",
    tactics: tactics({
      formation: "4-3-3",
      mentality: "attacking",
      tempo: 0.6,
      width: 0.65,
      passingDirectness: 0.5,
      pressing: 0.7,
      defensiveLine: 0.95,
      lineOfEngagement: 0.8,
      tackling: "normal",
      offsideTrap: true,
      counterPress: true,
      counterAttack: false,
      gkJoinAttack: false,
      urgency: 0.6,
    }),
    buildUp: "mixed",
    gkDistribution: "mixed",
    traits: [
      "Garis bertahan hampir di garis tengah",
      "Offside trap aktif",
      "Kiper sweeper-keeper ringan",
      "Lapangan dipampatkan — jarak antar lini pendek",
    ],
    strengths: [
      "Lawan tidak punya ruang membangun serangan",
      "Memudahkan pressing dan merebut bola tinggi",
      "Mendominasi wilayah permainan",
    ],
    weaknesses: [
      "Ruang besar di belakang — umpan terobosan dan pelari cepat mematikan",
      "Satu kesalahan jebakan offside = peluang 1 lawan 1",
      "Bek lambat sangat terekspos",
    ],
    inPossession:
      "Garis naik penuh; bek tengah ikut sirkulasi di tengah lapangan.",
    outOfPossession:
      "Garis tinggi + offside trap; kiper siap menyapu bola di belakang bek.",
  },
};

/** Daftar ketujuh filosofi (urutan tetap, untuk UI). */
export function listPhilosophies(): Philosophy[] {
  return [
    PHILOSOPHIES["possession"],
    PHILOSOPHIES["high-pressing"],
    PHILOSOPHIES["counter-attack"],
    PHILOSOPHIES["low-block"],
    PHILOSOPHIES["direct"],
    PHILOSOPHIES["positional-play"],
    PHILOSOPHIES["high-line"],
  ];
}

/** Parameter taktik engine untuk sebuah filosofi (salinan baru tiap panggil). */
export function philosophyTactics(id: PhilosophyId): Tactics {
  return { ...PHILOSOPHIES[id].tactics };
}

/** Apakah dua taktik berbeda di minimal satu parameter (untuk test). */
export function tacticsSignature(t: Tactics): string {
  return [
    t.formation,
    t.mentality,
    t.tempo,
    t.width,
    t.passingDirectness,
    t.pressing,
    t.defensiveLine,
    t.lineOfEngagement,
    t.tackling,
    t.offsideTrap,
    t.counterPress,
    t.counterAttack,
    t.gkJoinAttack,
    t.urgency,
  ].join("|");
}
