// COACHLINE — Player query helpers (Impl-3).
//
// Fungsi murni untuk Database Pemain & Skuad: filter, sort, atribut
// efektif (base + gains dari latihan), label atribut Bahasa Indonesia,
// dan rekomendasi drill dari posisi + atribut terlemah.
// Semua angka rating/atribut adalah ESTIMASI GAME, bukan data resmi.

import type {
  Player,
  PlayerAttributes,
  PlayerDevelopmentState,
  PlayerSummary,
  PositionCode,
} from "./types";

// ---------------------------------------------------------------------------
// Filter & sort
// ---------------------------------------------------------------------------

export interface PlayerFilters {
  /** Substring nama (tanpa huruf besar/kecil & diakritik). */
  query?: string;
  leagueId?: string;
  clubId?: string;
  position?: PositionCode;
  minOverall?: number;
  maxOverall?: number;
  minAge?: number;
  maxAge?: number;
  minPotential?: number;
  /** Nilai pasar minimum (EUR). */
  minValue?: number;
}

export type SortKey =
  | "nama"
  | "overall"
  | "potensi"
  | "umur"
  | "nilai"
  | "gaji";

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "overall", label: "Rating tertinggi" },
  { value: "potensi", label: "Potensi tertinggi" },
  { value: "nilai", label: "Nilai pasar tertinggi" },
  { value: "gaji", label: "Gaji tertinggi" },
  { value: "umur", label: "Termuda" },
  { value: "nama", label: "Nama (A–Z)" },
];

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Saring pemain. Semua filter bersifat AND. Pemain tanpa umur (age null)
 * tidak lolos bila ada filter umur (minAge/maxAge), karena umurnya tidak
 * diketahui — jangan dikarang.
 *
 * Menerima Player lengkap maupun PlayerSummary (ringkasan tanpa atribut):
 * filter/sort hanya memakai field ringkasan.
 */
export function filterPlayers(
  players: PlayerSummary[],
  filters: PlayerFilters = {},
): PlayerSummary[] {
  const q = normalize((filters.query ?? "").trim());
  return players.filter((p) => {
    if (q && !normalize(p.name).includes(q)) return false;
    if (filters.leagueId && p.leagueId !== filters.leagueId) return false;
    if (filters.clubId && p.clubId !== filters.clubId) return false;
    if (filters.position && p.position !== filters.position) return false;
    if (
      filters.minOverall !== undefined &&
      p.overall < filters.minOverall
    ) {
      return false;
    }
    if (
      filters.maxOverall !== undefined &&
      p.overall > filters.maxOverall
    ) {
      return false;
    }
    if (filters.minAge !== undefined) {
      if (p.age === null || p.age < filters.minAge) return false;
    }
    if (filters.maxAge !== undefined) {
      if (p.age === null || p.age > filters.maxAge) return false;
    }
    if (
      filters.minPotential !== undefined &&
      p.potential < filters.minPotential
    ) {
      return false;
    }
    if (
      filters.minValue !== undefined &&
      p.marketValue < filters.minValue
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Urutkan pemain. Mengembalikan array baru (tidak mengubah input).
 * Seri selalu dipecah berdasarkan nama agar urutan deterministik.
 * Umur null selalu di akhir, baik untuk "termuda" maupun sebaliknya.
 */
export function sortPlayers(players: PlayerSummary[], sortBy: SortKey): PlayerSummary[] {
  const byName = (a: PlayerSummary, b: PlayerSummary) =>
    a.name.localeCompare(b.name);
  const copy = [...players];
  switch (sortBy) {
    case "nama":
      return copy.sort(byName);
    case "overall":
      return copy.sort((a, b) => b.overall - a.overall || byName(a, b));
    case "potensi":
      return copy.sort((a, b) => b.potential - a.potential || byName(a, b));
    case "umur":
      return copy.sort((a, b) => {
        if (a.age === null && b.age === null) return byName(a, b);
        if (a.age === null) return 1;
        if (b.age === null) return -1;
        return a.age - b.age || byName(a, b);
      });
    case "nilai":
      return copy.sort((a, b) => b.marketValue - a.marketValue || byName(a, b));
    case "gaji":
      return copy.sort((a, b) => b.salary - a.salary || byName(a, b));
    default:
      return copy;
  }
}

// ---------------------------------------------------------------------------
// Atribut efektif (base + gains latihan)
// ---------------------------------------------------------------------------

/** Atribut efektif = atribut dasar + kenaikan kumulatif dari latihan. */
export function effectiveAttributes(
  player: Player,
  dev?: PlayerDevelopmentState,
): PlayerAttributes {
  const gains = dev?.attributeGains;
  if (!gains) return { ...player.attributes };
  const out = { ...player.attributes } as Record<string, number | undefined>;
  for (const [key, gain] of Object.entries(gains)) {
    const base = out[key];
    if (typeof base === "number" && typeof gain === "number") {
      // Atribut database adalah bilangan bulat 1–99; kenaikan latihan
      // disimpan dua desimal (mis. +0,98) sehingga base + gain mentah
      // bisa tercetak sebagai float panjang ("63.980000000000004") di
      // tabel Skuad / profil pemain. Bulatkan ke bilangan bulat di
      // sumbernya — semua situs tampilan ikut benar.
      out[key] = Math.max(1, Math.min(99, Math.round(base + gain)));
    }
  }
  return out as unknown as PlayerAttributes;
}

/** Kondisi pemain: dari playerDevelopment bila ada, jika tidak dari data dasar. */
export function effectiveCondition(
  player: Player,
  dev?: PlayerDevelopmentState,
): { fitness: number; morale: number; sharpness: number } {
  return {
    fitness: dev?.fitness ?? player.fitness,
    morale: dev?.morale ?? player.morale,
    sharpness: dev?.sharpness ?? player.sharpness,
  };
}

// ---------------------------------------------------------------------------
// Label atribut (Bahasa Indonesia) & pengelompokan
// ---------------------------------------------------------------------------

export const ATTRIBUTE_LABELS: Record<keyof PlayerAttributes, string> = {
  passing: "Passing",
  shortPassing: "Umpan Pendek",
  longPassing: "Umpan Panjang",
  vision: "Visi Bermain",
  ballControl: "Kontrol Bola",
  dribbling: "Dribel",
  finishing: "Penyelesaian Akhir",
  firstTouch: "Sentuhan Pertama",
  crossing: "Umpan Silang",
  heading: "Sundulan",
  tackling: "Tackling",
  marking: "Marking",
  positioning: "Posisioning",
  shooting: "Tembakan",
  setPieces: "Bola Mati",
  pace: "Kecepatan",
  acceleration: "Akselerasi",
  sprintSpeed: "Kecepatan Sprint",
  stamina: "Stamina",
  strength: "Kekuatan",
  agility: "Kelincahan",
  balance: "Keseimbangan",
  jumping: "Lompatan",
  naturalFitness: "Kebugaran Alami",
  leadership: "Kepemimpinan",
  decisions: "Pengambilan Keputusan",
  concentration: "Konsentrasi",
  composure: "Ketenangan",
  anticipation: "Antisipasi",
  workRate: "Etos Kerja",
  teamwork: "Kerja Sama Tim",
  determination: "Determinasi",
  aggression: "Agresivitas",
  professionalism: "Profesionalisme",
  reflexes: "Refleks",
  handling: "Menangkap Bola",
  diving: "Diving",
  oneOnOne: "Satu Lawan Satu",
  aerialAbility: "Bola Udara",
  distribution: "Distribusi Bola",
  communication: "Komunikasi",
};

export interface AttributeGroup {
  title: string;
  keys: (keyof PlayerAttributes)[];
}

const TECHNICAL: (keyof PlayerAttributes)[] = [
  "passing",
  "shortPassing",
  "longPassing",
  "vision",
  "ballControl",
  "dribbling",
  "finishing",
  "firstTouch",
  "crossing",
  "heading",
  "tackling",
  "marking",
  "positioning",
  "shooting",
  "setPieces",
];

const PHYSICAL: (keyof PlayerAttributes)[] = [
  "pace",
  "acceleration",
  "sprintSpeed",
  "stamina",
  "strength",
  "agility",
  "balance",
  "jumping",
  "naturalFitness",
];

const MENTAL: (keyof PlayerAttributes)[] = [
  "leadership",
  "decisions",
  "concentration",
  "composure",
  "anticipation",
  "workRate",
  "teamwork",
  "determination",
  "aggression",
  "professionalism",
];

const GOALKEEPER: (keyof PlayerAttributes)[] = [
  "reflexes",
  "handling",
  "diving",
  "oneOnOne",
  "aerialAbility",
  "distribution",
  "communication",
];

export const ATTRIBUTE_GROUPS: AttributeGroup[] = [
  { title: "Teknis", keys: TECHNICAL },
  { title: "Fisik", keys: PHYSICAL },
  { title: "Mental", keys: MENTAL },
  { title: "Kiper", keys: GOALKEEPER },
];

/** Atribut terlemah pemain (n terendah), memakai atribut efektif bila diberi. */
export function weakestAttributes(
  player: Player,
  n = 3,
  dev?: PlayerDevelopmentState,
): (keyof PlayerAttributes)[] {
  const attrs = effectiveAttributes(player, dev);
  const keys = (
    player.position === "GK"
      ? [...TECHNICAL, ...PHYSICAL, ...MENTAL, ...GOALKEEPER]
      : [...TECHNICAL, ...PHYSICAL, ...MENTAL]
  ) as (keyof PlayerAttributes)[];
  return keys
    .filter((k) => typeof attrs[k] === "number")
    .sort((a, b) => (attrs[a] as number) - (attrs[b] as number))
    .slice(0, n);
}

// ---------------------------------------------------------------------------
// Rekomendasi drill (pemetaan drill → atribut mengikuti R1 §6.1)
// ---------------------------------------------------------------------------

export interface DrillRecommendation {
  id: string;
  name: string;
  focus: string;
  /** Atribut yang dilatih drill ini. */
  attributes: (keyof PlayerAttributes)[];
  description: string;
  /** Rata-rata nilai atribut yang dilatih (estimasi game) — makin rendah, makin prioritas. */
  trainedAverage: number;
  /** Atribut terlemah yang tercakup drill ini. */
  coversWeakest: (keyof PlayerAttributes)[];
}

export const DRILLS: {
  id: string;
  name: string;
  focus: string;
  attributes: (keyof PlayerAttributes)[];
  description: string;
}[] = [
  {
    id: "passing",
    name: "Latihan Passing",
    focus: "Teknis",
    attributes: ["passing", "shortPassing", "longPassing", "firstTouch"],
    description:
      "Umpan pendek, umpan panjang, dan sentuhan pertama — fondasi sirkulasi bola tim.",
  },
  {
    id: "finishing",
    name: "Latihan Finishing",
    focus: "Teknis",
    attributes: ["finishing", "shooting", "composure", "firstTouch"],
    description:
      "Penyelesaian akhir di kotak penalti: tembakan, penempatan bola, dan ketenangan di depan gawang.",
  },
  {
    id: "dribbling",
    name: "Latihan Dribel & Kontrol Bola",
    focus: "Teknis",
    attributes: ["dribbling", "ballControl", "agility", "balance"],
    description:
      "Membawa bola melewati lawan di ruang sempit dengan kontrol dan kelincahan.",
  },
  {
    id: "defending",
    name: "Latihan Bertahan",
    focus: "Taktis",
    attributes: ["tackling", "marking", "positioning", "anticipation"],
    description:
      "Menutup ruang, membaca arah serangan lawan, dan memenangkan duel bertahan.",
  },
  {
    id: "crossing-heading",
    name: "Latihan Crossing & Sundulan",
    focus: "Teknis",
    attributes: ["crossing", "heading", "jumping", "positioning"],
    description:
      "Umpan silang dari sisi lapangan dan duel udara di kotak penalti.",
  },
  {
    id: "pressing",
    name: "Latihan Pressing",
    focus: "Taktis",
    attributes: ["tackling", "workRate", "anticipation", "stamina"],
    description:
      "Menekan lawan sejak kehilangan bola — menuntut etos kerja dan stamina tinggi.",
  },
  {
    id: "physical",
    name: "Latihan Fisik",
    focus: "Fisik",
    attributes: ["pace", "acceleration", "sprintSpeed", "strength", "stamina"],
    description:
      "Kecepatan, akselerasi, dan kekuatan — dasar daya tahan sepanjang pertandingan.",
  },
  {
    id: "set-pieces",
    name: "Latihan Bola Mati",
    focus: "Spesialis",
    attributes: ["setPieces", "crossing", "heading", "decisions"],
    description:
      "Tendangan bebas, sepak pojok, dan eksekusi bola mati lainnya.",
  },
  {
    id: "goalkeeping",
    name: "Latihan Kiper",
    focus: "Spesialis",
    attributes: ["reflexes", "handling", "diving", "distribution", "communication"],
    description:
      "Refleks, menangkap bola, diving, dan distribusi — khusus penjaga gawang.",
  },
  {
    id: "mental",
    name: "Latihan Mental & Kepemimpinan",
    focus: "Mental",
    attributes: ["decisions", "concentration", "composure", "leadership", "determination"],
    description:
      "Ketenangan mengambil keputusan di bawah tekanan dan memimpin rekan setim.",
  },
];

/**
 * Tiga drill yang paling disarankan: drill yang melatih atribut terlemah
 * pemain, diurutkan dari rata-rata atribut yang dilatih paling rendah.
 * Drill kiper hanya disarankan untuk GK.
 */
export function recommendedDrills(
  player: Player,
  dev?: PlayerDevelopmentState,
  count = 3,
): DrillRecommendation[] {
  const attrs = effectiveAttributes(player, dev);
  const weakest = weakestAttributes(player, 3, dev);
  const pool = DRILLS.filter(
    (d) => player.position === "GK" || d.id !== "goalkeeping",
  );
  return pool
    .map((d) => {
      const values = d.attributes
        .map((k) => attrs[k])
        .filter((v): v is number => typeof v === "number");
      const avg =
        values.length > 0
          ? values.reduce((a, b) => a + b, 0) / values.length
          : 99;
      return {
        ...d,
        trainedAverage: Math.round(avg * 10) / 10,
        coversWeakest: d.attributes.filter((k) => weakest.includes(k)),
      };
    })
    .sort(
      (a, b) =>
        b.coversWeakest.length - a.coversWeakest.length ||
        a.trainedAverage - b.trainedAverage,
    )
    .slice(0, count);
}

// ---------------------------------------------------------------------------
// Format tampilan
// ---------------------------------------------------------------------------

/** €38.080.000 → "€38,08 jt"; nilai kecil → "€950 rb". */
export function formatEuro(value: number): string {
  if (value >= 1_000_000) {
    const jt = value / 1_000_000;
    return `€${jt.toLocaleString("id-ID", { maximumFractionDigits: 2 })} jt`;
  }
  if (value >= 1_000) {
    return `€${Math.round(value / 1_000).toLocaleString("id-ID")} rb`;
  }
  return `€${value.toLocaleString("id-ID")}`;
}

/** Umur null → "Tidak tersedia" (jangan dikarang). */
export function formatAge(age: number | null): string {
  return age === null ? "Tidak tersedia" : `${age} thn`;
}

/** "2026-11-30" → "30 Nov 2026". */
export function formatDateId(iso?: string): string {
  if (!iso) return "Tanggal tidak tercatat";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
  ];
  return `${d} ${months[m - 1] ?? ""} ${y}`;
}

export const POSITION_LABELS: Record<PositionCode, string> = {
  GK: "Kiper",
  DF: "Bek",
  MF: "Gelandang",
  FW: "Penyerang",
};
