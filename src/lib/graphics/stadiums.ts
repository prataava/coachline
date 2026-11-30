// COACHLINE — Preset stadion (Matchday 3D, Phase 2).
//
// Variasi atmosfer per stadion: ukuran tribun, warna kursi, intensitas
// lampu, kepadatan penonton, warna LED. Semua nilai prosedural — nama
// stadion diambil dari data klub (bukan aset berlisensi). Stadion yang
// tidak dikenal mendapat varian deterministik dari hash namanya, agar
// setiap away day terasa berbeda (riset FM27 §16: variasi stadion).

export interface StadiumParams {
  /** Nama tampilan. */
  name: string;
  /** Kapasitas (menentukan skala tribun). */
  capacity: number;
  /** Warna kursi tribun (hex CSS). */
  seatColor: string;
  /** Warna aksen tribun / atap. */
  accentColor: string;
  /** Intensitas lampu sorot (0.5–2.0). */
  floodlightIntensity: number;
  /** Pengali kepadatan penonton (0.4–1). */
  crowdFactor: number;
  /** Warna papan LED. */
  ledColor: string;
  /** Tinggi tribun (m). */
  standHeight: number;
  /** Ada atap tribun? */
  roof: boolean;
  /** Suasana malam (lampu dominan) atau siang. */
  night: boolean;
}

export const STADIUM_PRESETS: Record<string, StadiumParams> = {
  "Stadion Utama": {
    name: "Stadion Utama",
    capacity: 60000,
    seatColor: "#1d4ed8",
    accentColor: "#f8fafc",
    floodlightIntensity: 1.4,
    crowdFactor: 1,
    ledColor: "#22b45c",
    standHeight: 16,
    roof: true,
    night: true,
  },
  "Stadion Nasional": {
    name: "Stadion Nasional",
    capacity: 77000,
    seatColor: "#b91c1c",
    accentColor: "#f8fafc",
    floodlightIntensity: 1.6,
    crowdFactor: 1,
    ledColor: "#e8b93e",
    standHeight: 20,
    roof: true,
    night: true,
  },
  "Stadion Kota": {
    name: "Stadion Kota",
    capacity: 32000,
    seatColor: "#166534",
    accentColor: "#e8b93e",
    floodlightIntensity: 1.1,
    crowdFactor: 0.85,
    ledColor: "#22b45c",
    standHeight: 12,
    roof: false,
    night: false,
  },
  "Stadion Mini": {
    name: "Stadion Mini",
    capacity: 12000,
    seatColor: "#475569",
    accentColor: "#f8fafc",
    floodlightIntensity: 0.9,
    crowdFactor: 0.6,
    ledColor: "#38bdf8",
    standHeight: 8,
    roof: false,
    night: false,
  },
};

const FALLBACK_SEATS = ["#1d4ed8", "#b91c1c", "#166534", "#7c3aed", "#b45309", "#0e7490"];
const FALLBACK_ACCENTS = ["#f8fafc", "#e8b93e", "#38bdf8", "#f8fafc"];

function hashName(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Cari preset berdasarkan nama; stadion tak dikenal -> varian deterministik. */
export function getStadiumParams(name: string | undefined | null): StadiumParams {
  const key = (name ?? "").trim();
  if (key && STADIUM_PRESETS[key]) return STADIUM_PRESETS[key];
  const h = hashName(key || "Stadion Utama");
  const capacity = 15000 + (h % 55000);
  return {
    name: key || "Stadion Utama",
    capacity,
    seatColor: FALLBACK_SEATS[h % FALLBACK_SEATS.length],
    accentColor: FALLBACK_ACCENTS[(h >> 3) % FALLBACK_ACCENTS.length],
    floodlightIntensity: 0.9 + ((h >> 5) % 8) / 10,
    crowdFactor: 0.6 + ((h >> 7) % 5) / 10,
    ledColor: "#22b45c",
    standHeight: 8 + (h % 13),
    roof: h % 2 === 0,
    night: h % 3 !== 0,
  };
}

/** Daftar nama preset bawaan (untuk pemilih stadion di preview). */
export function listStadiumPresets(): StadiumParams[] {
  return Object.values(STADIUM_PRESETS);
}
