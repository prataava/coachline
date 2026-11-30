// COACHLINE — AI Opponent: pre-match scouting (spec §3 + riset FM27 area 14).
//
// scoutReport() MURNI: diberi data klub + skuad ASLI dari DB, menghitung
// laporan dari angka nyata (overall/atribut estimasi game) + filosofi
// lawan. Tidak ada pemain/klub karangan.
// buildScoutReport() async: memuat klub + skuad lewat loader resmi
// (src/lib/data/loader.ts) lalu memanggil scoutReport().
//
// Yang DIHITUNG dari data (bukan karangan):
// - Pemain kunci: overall tertinggi + catatan dari atribut estimasi.
// - Kekuatan/kelemahan: rata-rata overall per lini, kiper, stamina,
//   kecepatan penyerang, kedalaman skuad.
// - Pola: sayap terkuat (rata-rata overall pemain sisi kiri vs kanan),
//   ancaman bola mati (heading + setPieces).
// Yang ESTIMASI GAME (dilabel di UI):
// - Filosofi lawan (lihat clubs.ts), formasi perkiraan lawan, dan pola
//   yang diturunkan dari filosofi (mis. "menekan tinggi sejak awal").

import { getClub, getPlayersByClub } from "../../data/loader";
import type { Club, Player } from "../../data/types";
import { getPhilosophy } from "./clubs";
import type {
  Philosophy,
  ScoutKeyPlayer,
  ScoutReport,
  SquadComparison,
} from "./types";

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function playerNote(p: Player): string {
  const a = p.attributes;
  const notes: string[] = [];
  if (p.position === "GK") {
    if ((a.reflexes ?? 0) >= 85) notes.push("refleks kelas atas");
    if ((a.distribution ?? 0) >= 80) notes.push("distribusi bola bagus");
  } else {
    if (a.pace >= 85) notes.push("sangat cepat — bahaya di ruang kosong");
    if (a.finishing >= 85) notes.push("penyelesaian akhir tajam");
    if (a.vision >= 85) notes.push("pengatur serangan utama");
    if (a.dribbling >= 85) notes.push("dribel melewati lawan");
    if (a.tackling >= 85) notes.push("tekel keras, sulit dilewati");
    if (a.heading >= 85) notes.push("kuat di duel udara");
    if (a.stamina >= 85) notes.push("stamina tinggi, aktif 90 menit");
    if (a.setPieces >= 85) notes.push("eksekutor bola mati");
  }
  return notes.length > 0 ? notes.join("; ") : "pemain kunci tim";
}

function flankAverages(players: Player[]): {
  left: number;
  right: number;
} {
  const leftDetails = new Set(["LW", "LB", "LM", "LWB", "LAM", "LCM"]);
  const rightDetails = new Set(["RW", "RB", "RM", "RWB", "RAM", "RCM"]);
  const left = players.filter((p) => leftDetails.has(p.detail));
  const right = players.filter((p) => rightDetails.has(p.detail));
  return { left: avg(left.map((p) => p.overall)), right: avg(right.map((p) => p.overall)) };
}

/** Saran counter-taktik berdasarkan filosofi lawan (ala FM27 Match Prep). */
export function counterTacticsFor(philosophy: Philosophy): string[] {
  switch (philosophy.id) {
    case "possession":
      return [
        "Pressing terstruktur di tengah — potong jalur umpan ke playmaker mereka.",
        "Manfaatkan transisi: begitu merebut bola, serang cepat sebelum mereka kembali ke bentuk.",
        "Jaga disiplin posisi; jangan terpancing keluar dan membuka ruang.",
      ];
    case "high-pressing":
      return [
        "Jangan build-up pendek berisiko — lewati pressing dengan bola panjang ke striker.",
        "Umpan satu-dua cepat di sepertiga sendiri untuk keluar dari jebakan pressing.",
        "Manfaatkan ruang di belakang garis tinggi mereka dengan through pass.",
      ];
    case "counter-attack":
      return [
        "Jangan terlalu banyak pemain maju — selalu sisakan pengaman di belakang.",
        "Bongkar dengan sabar lewat sayap; jangan kehilangan bola di tengah.",
        "Kuasai bola kedua setelah duel di tengah lapangan.",
      ];
    case "low-block":
      return [
        "Lebarkan permainan dan crossing awal — paksa blok mereka bergeser.",
        "Tembakan jarak jauh dan bola mati jadi senjata saat ruang tengah tertutup.",
        "Sabar: jangan memaksakan terobosan tengah yang sudah dijaga dua lapis.",
      ];
    case "direct":
      return [
        "Menangkan duel udara kedua — bola panjang mereka selalu ada lanjutannya.",
        "Tekan pembawa bola agar umpan panjangnya tidak akurat.",
        "Jaga garis bertahan rapat; jangan beri ruang di belakang bek.",
      ];
    case "positional-play":
      return [
        "Jaga jarak antar lini tetap rapat — jangan terpancing keluar posisi.",
        "Tutup half-space: di sanalah rotasi mereka paling berbahaya.",
        "Serang balik cepat saat mereka kehilangan bola di area tinggi.",
      ];
    case "high-line":
      return [
        "Umpan terobosan di belakang garis bertahan tinggi — pelari cepat jadi kunci.",
        "Striker harus pintar menjaga posisi onside; jebakan offside mereka agresif.",
        "Bola panjang diagonal ke sayap memaksa bek mereka berbalik badan.",
      ];
  }
}

/** Pola permainan lawan yang diturunkan dari filosofi + data skuad. */
function patternsFor(
  philosophy: Philosophy,
  comparison: SquadComparison,
): string[] {
  const patterns: string[] = [];
  switch (philosophy.id) {
    case "possession":
      patterns.push("Membangun serangan sabar dari belakang dengan operan pendek.");
      patterns.push("Counter-press begitu kehilangan bola — 5 detik pertama paling berbahaya.");
      break;
    case "high-pressing":
      patterns.push("Menekan tinggi sejak awal — build-up dari belakang berisiko besar.");
      patterns.push("Merebut bola di sepertiga akhir lalu langsung menyerang gawang.");
      break;
    case "counter-attack":
      patterns.push("Bertahan kompak lalu menyerang kilat saat merebut bola.");
      patterns.push("Sering menyerang lewat transisi — bukan lewat penguasaan lama.");
      break;
    case "low-block":
      patterns.push("Bertahan dalam dengan dua lapis — menunggu lawan membuat kesalahan.");
      patterns.push("Serangan balik sesekali dan bola mati jadi sumber gol utama.");
      break;
    case "direct":
      patterns.push("Bola panjang langsung ke depan — duel udara lalu bola kedua.");
      patterns.push("Crossing awal dari sayap begitu bola sampai di sepertiga akhir.");
      break;
    case "positional-play":
      patterns.push("Menguasai lebar lapangan penuh — sayap menempel garis.");
      patterns.push("Rotasi posisi gelandang dan operan segitiga untuk membongkar blok.");
      break;
    case "high-line":
      patterns.push("Garis bertahan sangat tinggi + jebakan offside aktif.");
      patterns.push("Memampatkan lapangan — lawan sulit membangun serangan dari belakang.");
      break;
  }
  if (comparison.strongestFlank === "left") {
    patterns.push("Serangan lebih sering lewat kiri (sayap kiri lebih kuat — estimasi game).");
  } else if (comparison.strongestFlank === "right") {
    patterns.push("Serangan lebih sering lewat kanan (sayap kanan lebih kuat — estimasi game).");
  }
  if (comparison.setPieceThreat >= 75) {
    patterns.push("Ancaman bola mati tinggi — hati-hati memberi tendangan sudut / bebas di dekat kotak.");
  }
  return patterns;
}

export function scoutReport(
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[],
): ScoutReport {
  const opp = getPhilosophy(awayClub.id, awayClub);
  const philosophy = opp.philosophy;

  const squad = awayPlayers;
  const fw = squad.filter((p) => p.position === "FW");
  const mf = squad.filter((p) => p.position === "MF");
  const df = squad.filter((p) => p.position === "DF");
  const gk = squad.filter((p) => p.position === "GK");
  const bestGk = [...gk].sort((a, b) => b.overall - a.overall)[0];

  const flanks = flankAverages(squad);
  const strongestFlank =
    flanks.left - flanks.right >= 2
      ? "left"
      : flanks.right - flanks.left >= 2
        ? "right"
        : "balanced";
  const setPieceThreat = Math.round(
    Math.min(
      100,
      avg([...fw, ...df].map((p) => p.attributes.heading)) * 0.6 +
        Math.max(0, ...squad.map((p) => p.attributes.setPieces)) * 0.4,
    ),
  );

  const comparison: SquadComparison = {
    avgOverall: round1(avg(squad.map((p) => p.overall))),
    attackAvg: round1(avg(fw.map((p) => p.overall))),
    midfieldAvg: round1(avg(mf.map((p) => p.overall))),
    defenseAvg: round1(avg(df.map((p) => p.overall))),
    gkOverall: bestGk?.overall ?? 0,
    strongestFlank,
    setPieceThreat,
  };

  // Pemain kunci: 3 overall tertinggi + penyerang terbaik (bila belum masuk).
  const byOverall = [...squad].sort((a, b) => b.overall - a.overall);
  const keySet = new Map<string, Player>();
  for (const p of byOverall.slice(0, 3)) keySet.set(p.id, p);
  const bestFw = [...fw].sort((a, b) => b.overall - a.overall)[0];
  if (bestFw) keySet.set(bestFw.id, bestFw);
  const keyPlayers: ScoutKeyPlayer[] = [...keySet.values()]
    .sort((a, b) => b.overall - a.overall)
    .map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      detail: p.detail,
      overall: p.overall,
      note: playerNote(p),
    }));

  // Kekuatan / kelemahan dari angka nyata skuad.
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (comparison.avgOverall >= 78) {
    strengths.push(`Skuad bertabur bintang — rata-rata overall ${comparison.avgOverall} (estimasi game).`);
  } else if (comparison.avgOverall >= 74) {
    strengths.push(`Skuad solid — rata-rata overall ${comparison.avgOverall} (estimasi game).`);
  }
  if (comparison.attackAvg - comparison.defenseAvg >= 3) {
    strengths.push("Lini serang lebih kuat dari pertahanan — mereka mencetak gol lebih mudah daripada bertahan.");
  }
  if (comparison.gkOverall >= 82) {
    strengths.push(`Kiper tangguh (overall ${comparison.gkOverall}) — peluang harus benar-benar bersih.`);
  }
  if (avg(fw.map((p) => p.attributes.pace)) >= 80) {
    strengths.push("Penyerang cepat (rata-rata pace tinggi) — bahaya besar di serangan balik.");
  }
  if (avg(mf.map((p) => p.attributes.stamina)) >= 80) {
    strengths.push("Gelandang punya stamina tinggi — pressing mereka tidak mengendur 90 menit.");
  }
  if (comparison.defenseAvg < 72) {
    weaknesses.push(`Pertahanan rapuh — rata-rata overall bek ${comparison.defenseAvg}.`);
  }
  if (comparison.gkOverall > 0 && comparison.gkOverall < 72) {
    weaknesses.push(`Kiper titik lemah (overall ${comparison.gkOverall}) — tembakan tepat sasaran berharga.`);
  }
  if (avg(mf.map((p) => p.attributes.stamina)) < 70) {
    weaknesses.push("Gelandang cepat kelelahan — tekan tempo di babak kedua.");
  }
  if (squad.length < 25) {
    weaknesses.push(`Skuad tipis (${squad.length} pemain) — bangku cadangan mereka terbatas.`);
  }
  if (comparison.attackAvg < 70) {
    weaknesses.push("Lini serang tumpul — mereka kesulitan menciptakan peluang dari open play.");
  }
  if (strengths.length === 0) {
    strengths.push("Tim terorganisir — tidak ada satu lini yang menonjol, tapi tidak ada yang rapuh.");
  }
  if (weaknesses.length === 0) {
    weaknesses.push("Tidak ada kelemahan mencolok dari data skuad — kalahkan mereka lewat taktik, bukan individu.");
  }

  return {
    homeClubId: homeClub.id,
    homeClubName: homeClub.name,
    awayClubId: awayClub.id,
    awayClubName: awayClub.name,
    opponentClubId: awayClub.id,
    opponentClubName: awayClub.name,
    opponentPhilosophy: philosophy,
    opponentPhilosophySource: opp.source,
    opponentFormation: philosophy.tactics.formation,
    keyPlayers,
    strengths,
    weaknesses,
    patterns: patternsFor(philosophy, comparison),
    counterTactics: counterTacticsFor(philosophy),
    squadComparison: comparison,
    estimated: true,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Bangun laporan scouting dari ID klub (memuat data lewat loader).
 * Melempar Error bila salah satu klub tidak ditemukan / skuad kosong.
 */
export async function buildScoutReport(
  homeClubId: string,
  awayClubId: string,
): Promise<ScoutReport> {
  const [homeClub, awayClub] = await Promise.all([
    getClub(homeClubId),
    getClub(awayClubId),
  ]);
  if (!homeClub) throw new Error(`Klub kandang tidak ditemukan: ${homeClubId}`);
  if (!awayClub) throw new Error(`Klub tandang tidak ditemukan: ${awayClubId}`);
  if (homeClubId === awayClubId) {
    throw new Error("Tim kandang dan tim tandang tidak boleh sama.");
  }
  const [homePlayers, awayPlayers] = await Promise.all([
    getPlayersByClub(homeClubId),
    getPlayersByClub(awayClubId),
  ]);
  if (awayPlayers.length === 0) {
    throw new Error(`Skuad ${awayClub.name} kosong di database.`);
  }
  return scoutReport(homeClub, awayClub, homePlayers, awayPlayers);
}
