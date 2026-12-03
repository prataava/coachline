// COACHLINE — Foto asli pemain top (BAGIAN B).
//
// Peta pemain yang fotonya SUDAH terverifikasi berlisensi bebas dan tersimpan
// lokal di public/ (tanpa hotlink). Sumber riset:
// ~/workspace/coachline-photos-players-clubs-coach.md (Bagian 1).
//
// Aturan masuk peta (ketat):
// - Hanya pemain yang ada di database (src/lib/data/database.json) —
//   Mohamed Salah TIDAK masuk peta karena tidak ada di database.
// - Hanya foto yang lisensinya terverifikasi: badge CC tampil di halaman
//   Commons, atau bukti seri WikiPortraits (satu fotografer, satu lisensi
//   CC BY-SA 4.0, sudah jadi preseden di public/ATTRIBUTION.md).
// - MASUK peta 3 Des 2026 (integrasi, terverifikasi ulang agen unduh via
//   halaman file + API Commons): Alisson Becker & Martin Ødegaard (CC BY-SA
//   4.0, Bryan Berlin / WikiPortraits); Son Heung-min — file BFA 2023
//   DITOLAK (EXIF menyebut "Copyright holder Alex Morton/THFC"), diganti
//   file 2026 Bryan Berlin CC BY-SA 4.0; Cole Palmer — domain publik (foto
//   resmi Gedung Putih, API Commons), resolusi kecil 286x513 — cocok untuk
//   kartu kecil saja; Raphinha — CC BY-SA 4.0, Bryan Berlin / WikiPortraits.
// - TIDAK masuk peta: Mohamed Salah — tidak ada di database (hanya ada
//   "Mohamed Salah El Boukammiri", pemain lain).
// - JANGAN pakai foto aksi generik sebagai foto pemain tertentu.
// - Atribusi per file dicatat agen unduh di public/ATTRIBUTION.md
//   (bukan file ini — jangan edit ATTRIBUTION.md dari sini).
//
// Foto yang belum terunduh (public/players/ masih diisi agen unduh)
// tetap aman: PlayerAvatar jatuh kembali ke avatar prosedural + label
// bila <img> gagal muat.

export interface PlayerPhoto {
  /** ID pemain persis seperti di database (src/lib/data/database.json). */
  playerId: string;
  /** Nama pemain persis seperti di database. */
  name: string;
  /** Path lokal di public/ (tanpa hotlink). */
  src: string;
  /** Atribusi lisensi bebas — tampil sebagai kredit kecil di dekat foto. */
  credit: string;
  /** URL halaman Wikimedia Commons sumber foto. */
  sourceUrl: string;
}

/** Atribusi standar seri Bryan Berlin / WikiPortraits, Piala Dunia 2026. */
const WIKIPORTRAITS = "Bryan Berlin / WikiPortraits, CC BY-SA 4.0";

export const PLAYER_PHOTOS: PlayerPhoto[] = [
  {
    playerId: "la-liga:real-madrid:kylian-mbappe",
    name: "Kylian Mbappé",
    src: "/players/kylian-mbappe.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Kylian_Mbappe_France_v_Paraguay_4_July_2026-201.jpg",
  },
  {
    playerId: "premier-league:manchester-city:erling-haaland",
    name: "Erling Haaland",
    src: "/players/erling-haaland.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Erling_Haaland_France_v_Norway_26_June_26-008.jpg",
  },
  {
    playerId: "la-liga:real-madrid:vinicius-junior",
    name: "Vinícius Júnior",
    src: "/players/vinicius-junior.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Vin%C3%ADcius_J%C3%BAnior_Brazil_V_Morocco_13_June_2026-207.jpg",
  },
  {
    playerId: "la-liga:real-madrid:jude-bellingham",
    name: "Jude Bellingham",
    src: "/players/jude-bellingham.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Jude_Bellingham_England_v_Ghana_23_June_2026-061_(second_cropped).jpg",
  },
  {
    playerId: "bundesliga:bayern-munchen:harry-kane",
    name: "Harry Kane",
    src: "/players/harry-kane.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Harry_Kane_England_v_Ghana_23_June_2026-024_(cropped).jpg",
  },
  {
    playerId: "serie-a:napoli:kevin-de-bruyne",
    name: "Kevin De Bruyne",
    src: "/players/kevin-de-bruyne.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Kevin_De_Bruyne_Belgium_v_USA_6_July_2026-034.jpg",
  },
  {
    playerId: "mls:inter-miami-cf:lionel-messi",
    name: "Lionel Messi",
    src: "/players/lionel-messi.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Lionel_Messi_Argentina_v_Egypt_7_July_2026-130_(cropped).jpg",
  },
  {
    playerId: "campeonato-brasileiro-serie-a:santos:neymar",
    name: "Neymar",
    src: "/players/neymar.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Neymar_Junior_Brazil_V_Morocco_13_June_2026-145.jpg",
  },
  {
    playerId: "mls:chicago-fire-fc:robert-lewandowski",
    name: "Robert Lewandowski",
    src: "/players/robert-lewandowski.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Robert_Lewandowski_NYCFC_v_Chicago_25_July_2026-383.jpg",
  },
  {
    playerId: "la-liga:real-madrid:thibaut-courtois",
    name: "Thibaut Courtois",
    src: "/players/thibaut-courtois.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Thibaut_Courtois_Belgium_v_USA_6_July_2026-076_(cropped).jpg",
  },
  {
    playerId: "premier-league:liverpool:virgil-van-dijk",
    name: "Virgil van Dijk",
    src: "/players/virgil-van-dijk.jpg",
    credit: "Timmy96, CC0 1.0 (domain publik)",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Virgil_van_Dijk_06042025_(2).jpg",
  },
  {
    playerId: "la-liga:barcelona:rodri",
    name: "Rodri",
    src: "/players/rodri.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Rodri_Argentina_v_Spain_19_July_2026-297.jpg",
  },
  {
    playerId: "la-liga:barcelona:lamine-yamal",
    name: "Lamine Yamal",
    src: "/players/lamine-yamal.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Lamine_Yamal_Argentina_v_Spain_19_July_2026-144_(cropped).jpg",
  },
  {
    playerId: "premier-league:arsenal:bukayo-saka",
    name: "Bukayo Saka",
    src: "/players/bukayo-saka.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Bukayo_Saka_England_v_Ghana_23_June_2026-057_(cropped).jpg",
  },
  {
    playerId: "serie-a:inter:lautaro-martinez",
    name: "Lautaro Martínez",
    src: "/players/lautaro-martinez.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Lautaro_Martinez_Argentina_v_Spain_19_July_2026-049_(cropped).jpg",
  },
  {
    playerId: "premier-league:liverpool:alisson-becker",
    name: "Alisson Becker",
    src: "/players/alisson-becker.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Alisson_Becker_Brazil_V_Morocco_13_June_2026-65.jpg",
  },
  {
    playerId: "premier-league:arsenal:martin-degaard",
    name: "Martin Ødegaard",
    src: "/players/martin-odegaard.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Martin_Odegaard_France_v_Norway_26_June_26-014.jpg",
  },
  {
    playerId: "premier-league:chelsea:cole-palmer",
    name: "Cole Palmer",
    // Foto asli kecil (286x513) — tampil di ukuran kecil masih layak;
    // PlayerAvatar memotong (object-fit cover) jadi tidak pecah parah.
    src: "/players/cole-palmer.jpg",
    credit: "The White House, domain publik",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Cole_Palmer_2025_FIFA_Club_World_Cup_Final.jpg",
  },
  {
    playerId: "mls:los-angeles-fc:son-heung-min",
    name: "Son Heung-min",
    src: "/players/son-heung-min.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Son_Heung-min_NYCFC_v_LAFC_17_October_2026-057.jpg",
  },
  {
    playerId: "la-liga:barcelona:raphinha",
    name: "Raphinha",
    src: "/players/raphinha.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Raphinha_Brazil_V_Morocco_13_June_2026-133_(cropped).jpg",
  },
  {
    playerId: "saudi-pro-league:al-nassr:cristiano-ronaldo",
    name: "Cristiano Ronaldo",
    // Sudah ada di repo (dipakai kartu Legenda) — dipakai ulang, tanpa duplikat.
    src: "/legends/ronaldo.jpg",
    credit: WIKIPORTRAITS,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Cristiano_Ronaldo_Croatia_v_Portugal_2_July_2026-075_(cropped).jpg",
  },
];

const BY_ID = new Map(PLAYER_PHOTOS.map((p) => [p.playerId, p]));
const BY_NAME = new Map(PLAYER_PHOTOS.map((p) => [p.name, p]));

/**
 * Cari foto asli pemain. Cocokkan dulu lewat ID database (paling tepat),
 * lalu lewat nama persis seperti di database (untuk pemakaian yang hanya
 * membawa nama, mis. avatar karier pemain). Kembalikan undefined bila
 * pemain tidak punya foto terverifikasi — pemanggil wajib memakai avatar
 * prosedural + label "Foto belum tersedia — avatar pengganti".
 */
export function getPlayerPhoto(
  playerId?: string | null,
  name?: string,
): PlayerPhoto | undefined {
  if (playerId) {
    const byId = BY_ID.get(playerId);
    if (byId) return byId;
  }
  if (name) return BY_NAME.get(name);
  return undefined;
}
