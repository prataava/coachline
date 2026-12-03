// COACHLINE — Kurasi override rating bintang (ESTIMASI GAME, bukan rating resmi).
//
// Latar: `overall` di database.json berasal dari estimator hash
// (`estimateAttributes`, src/lib/data/attributes.ts): overall = 54 +
// hash01(id) * 18 + dorongan liga + penyesuaian umur, dengan langit-langit
// teoretis ~81 dan 0 pemain >= 85. Akibatnya bintang kelas dunia mendapat
// nilai yang jelas absurd — mis. Thibaut Courtois 58, Luka Modrić 57,
// Christian Pulisic 62, Erling Haaland 64, Son Heung-min 52.
//
// Tabel ini mengoreksi overall (dan potential, bila potential lama di bawah
// overall baru) untuk pemain yang levelnya tidak terbantahkan. Nilai di sini
// adalah PERKIRAAN LEVEL YANG WAJAR SEBAGAI ESTIMASI GAME — BUKAN rating
// resmi (EA FC / Football Manager / sumber lain), dan profil pemain sudah
// menulis "(estimasi game)". Jangan klaim nilai ini sebagai rating resmi.
//
// Aturan tabel:
// - Hanya pemain yang BENAR-BENAR ADA di src/lib/data/database.json
//   (tiap id diverifikasi dengan grep sebelum dimasukkan; bintang yang
//   tidak ada di DB — mis. Mohamed Salah (Liverpool) — TIDAK masuk).
//   Perhatian: ejaan id bisa menghilangkan huruf beraksen (Ødegaard
//   tersimpan sebagai "martin-degaard"), jadi verifikasi id harus
//   dilakukan pada id persisnya, bukan pada ejaan nama.
// - Rentang 82–91; tidak ada yang melebihi 91 (batas atas baru untuk data
//   kurasi; estimator hash sendiri tetap dijepit maks. 90 di attributes.ts).
// - Potential: pemain muda (<=24 thn) diberi potential di atas overall;
//   veteran (28+ thn) potential = overall. Maks. potential 93 (<= 94).
// - Script sekali-pakai scripts/apply-rating-overrides.mjs menerapkan
//   tabel ini ke database.json (hanya overall + potential; nama, posisi,
//   klub, dan id TIDAK diubah). Menjalankan ulang script bersifat idempotent.
// - Bila database.json di-merge ulang dari riset (scripts/merge-research-data.ts),
//   jalankan ulang script ini — merge menimpa overall kembali ke estimator.
// - Atribut per-skill, market value, dan gaji TIDAK diubah di sini: ketiganya
//   masih turunan estimator lama, jadi untuk pemain override ketiganya bisa
//   terlihat lebih rendah daripada overall barunya. Itu keterbatasan yang
//   diketahui, bukan data baru — lihat DATA-COVERAGE.md §5.

export interface RatingOverride {
  /** ID pemain persis seperti di database.json (`liga:klub:nama`). */
  id: string;
  /** Nama tampilan (hanya dokumentasi; script mencocokkan berdasarkan id). */
  name: string;
  /** Overall koreksi (estimasi game, 82–91). */
  overall: number;
  /** Potential koreksi (estimasi game, >= overall, <= 94). */
  potential: number;
}

/** Batas atas overall di seluruh database setelah override diterapkan. */
export const MAX_OVERRIDDEN_OVERALL = 91;

/**
 * Koreksi estimasi game untuk bintang kelas dunia.
 * Diurutkan menurun berdasarkan overall koreksi.
 */
export const RATING_OVERRIDES: RatingOverride[] = [
  // -- 91: penyerang terbaik dunia saat ini --
  { id: "la-liga:real-madrid:kylian-mbappe", name: "Kylian Mbappé", overall: 91, potential: 92 },
  { id: "premier-league:manchester-city:erling-haaland", name: "Erling Haaland", overall: 91, potential: 92 },
  // -- 90 --
  { id: "la-liga:barcelona:lamine-yamal", name: "Lamine Yamal", overall: 90, potential: 93 },
  { id: "la-liga:real-madrid:jude-bellingham", name: "Jude Bellingham", overall: 90, potential: 92 },
  { id: "la-liga:real-madrid:thibaut-courtois", name: "Thibaut Courtois", overall: 90, potential: 90 },
  // -- 89 --
  { id: "bundesliga:bayern-munchen:harry-kane", name: "Harry Kane", overall: 89, potential: 89 },
  { id: "la-liga:real-madrid:vinicius-junior", name: "Vinícius Júnior", overall: 89, potential: 91 },
  { id: "la-liga:barcelona:rodri", name: "Rodri", overall: 89, potential: 89 },
  { id: "premier-league:liverpool:alisson-becker", name: "Alisson Becker", overall: 89, potential: 89 },
  // -- 88 --
  { id: "mls:chicago-fire-fc:robert-lewandowski", name: "Robert Lewandowski", overall: 88, potential: 88 },
  { id: "serie-a:napoli:kevin-de-bruyne", name: "Kevin De Bruyne", overall: 88, potential: 88 },
  { id: "premier-league:liverpool:virgil-van-dijk", name: "Virgil van Dijk", overall: 88, potential: 88 },
  { id: "premier-league:manchester-city:gianluigi-donnarumma", name: "Gianluigi Donnarumma", overall: 88, potential: 89 },
  { id: "premier-league:arsenal:bukayo-saka", name: "Bukayo Saka", overall: 88, potential: 90 },
  { id: "bundesliga:bayern-munchen:jamal-musiala", name: "Jamal Musiala", overall: 88, potential: 91 },
  { id: "premier-league:liverpool:florian-wirtz", name: "Florian Wirtz", overall: 88, potential: 91 },
  { id: "serie-a:inter:lautaro-martinez", name: "Lautaro Martínez", overall: 88, potential: 88 },
  // -- 87 --
  { id: "la-liga:barcelona:pedri", name: "Pedri", overall: 87, potential: 90 },
  { id: "la-liga:barcelona:raphinha", name: "Raphinha", overall: 87, potential: 88 },
  { id: "ligue-1:paris-saint-germain:ousmane-dembele", name: "Ousmane Dembélé", overall: 87, potential: 87 },
  { id: "ligue-1:paris-saint-germain:achraf-hakimi", name: "Achraf Hakimi", overall: 87, potential: 87 },
  { id: "premier-league:manchester-city:ruben-dias", name: "Rúben Dias", overall: 87, potential: 87 },
  { id: "bundesliga:bayern-munchen:joshua-kimmich", name: "Joshua Kimmich", overall: 87, potential: 87 },
  { id: "la-liga:real-madrid:federico-valverde", name: "Federico Valverde", overall: 87, potential: 88 },
  { id: "premier-league:manchester-city:phil-foden", name: "Phil Foden", overall: 87, potential: 89 },
  { id: "premier-league:arsenal:martin-degaard", name: "Martin Ødegaard", overall: 87, potential: 88 },
  { id: "premier-league:arsenal:declan-rice", name: "Declan Rice", overall: 87, potential: 88 },
  { id: "premier-league:chelsea:cole-palmer", name: "Cole Palmer", overall: 87, potential: 90 },
  { id: "premier-league:liverpool:alexander-isak", name: "Alexander Isak", overall: 87, potential: 89 },
  { id: "la-liga:atletico-madrid:jan-oblak", name: "Jan Oblak", overall: 87, potential: 87 },
  // -- 86 --
  { id: "mls:orlando-city-sc:antoine-griezmann", name: "Antoine Griezmann", overall: 86, potential: 86 },
  { id: "ligue-1:paris-saint-germain:khvicha-kvaratskhelia", name: "Khvicha Kvaratskhelia", overall: 86, potential: 87 },
  { id: "premier-league:manchester-city:josko-gvardiol", name: "Joško Gvardiol", overall: 86, potential: 88 },
  { id: "premier-league:manchester-united:bruno-fernandes", name: "Bruno Fernandes", overall: 86, potential: 86 },
  { id: "la-liga:atletico-madrid:julian-alvarez", name: "Julián Alvarez", overall: 86, potential: 87 },
  { id: "eredivisie:ajax:marc-andre-ter-stegen", name: "Marc-André ter Stegen", overall: 86, potential: 86 },
  { id: "premier-league:chelsea:emiliano-martinez", name: "Emiliano Martínez", overall: 86, potential: 86 },
  { id: "la-liga:barcelona:frenkie-de-jong", name: "Frenkie de Jong", overall: 86, potential: 86 },
  { id: "premier-league:arsenal:david-raya", name: "David Raya", overall: 86, potential: 86 },
  // -- 85 --
  { id: "mls:los-angeles-fc:son-heung-min", name: "Son Heung-min", overall: 85, potential: 85 },
  { id: "premier-league:arsenal:gabriel-magalhaes", name: "Gabriel Magalhães", overall: 85, potential: 85 },
  { id: "la-liga:real-madrid:antonio-rudiger", name: "Antonio Rüdiger", overall: 85, potential: 85 },
  { id: "la-liga:real-madrid:eder-militao", name: "Éder Militão", overall: 85, potential: 85 },
  { id: "la-liga:real-madrid:aurelien-tchouameni", name: "Aurélien Tchouaméni", overall: 85, potential: 87 },
  { id: "la-liga:real-madrid:bernardo-silva", name: "Bernardo Silva", overall: 85, potential: 85 },
  { id: "premier-league:liverpool:alexis-mac-allister", name: "Alexis Mac Allister", overall: 85, potential: 86 },
  { id: "la-liga:athletic-club:nico-williams", name: "Nico Williams", overall: 85, potential: 87 },
  { id: "la-liga:barcelona:jules-kounde", name: "Jules Koundé", overall: 85, potential: 85 },
  { id: "premier-league:chelsea:moises-caicedo", name: "Moisés Caicedo", overall: 85, potential: 87 },
  { id: "ligue-1:paris-saint-germain:desire-doue", name: "Désiré Doué", overall: 85, potential: 88 },
  { id: "premier-league:arsenal:viktor-gyokeres", name: "Viktor Gyökeres", overall: 85, potential: 86 },
  // -- 84 --
  { id: "serie-a:ac-milan:luka-modric", name: "Luka Modrić", overall: 84, potential: 84 },
  { id: "serie-a:ac-milan:christian-pulisic", name: "Christian Pulisic", overall: 84, potential: 84 },
  { id: "la-liga:real-madrid:eduardo-camavinga", name: "Eduardo Camavinga", overall: 84, potential: 87 },
  { id: "la-liga:barcelona:gavi", name: "Gavi", overall: 84, potential: 87 },
  { id: "la-liga:barcelona:pau-cubarsi", name: "Pau Cubarsí", overall: 84, potential: 88 },
  { id: "premier-league:arsenal:piero-hincapie", name: "Piero Hincapié", overall: 84, potential: 86 },
  { id: "premier-league:liverpool:ronald-araujo", name: "Ronald Araújo", overall: 84, potential: 86 },
  { id: "premier-league:liverpool:ryan-gravenberch", name: "Ryan Gravenberch", overall: 84, potential: 86 },
  { id: "ligue-1:paris-saint-germain:joao-neves", name: "João Neves", overall: 84, potential: 87 },
  { id: "premier-league:manchester-city:enzo-fernandez", name: "Enzo Fernández", overall: 84, potential: 86 },
];
