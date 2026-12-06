// COACHLINE — Tipe Jadwal Latihan (ROMBAK TOTAL, Agen 4).
// Pemilih tipe jadwal ala frame FM27 t-025: Umum, Transisi-Pressing,
// Penguasaan Bola, dst. — tiap tipe membangun satu minggu sesi dari
// drill yang SUDAH ADA di training-engine (nama fokus harus ada di
// DRILLS; tidak ada drill baru, tidak ada angka karangan).
// Detail KIPER/BEK/PENYERANG tiap tipe adalah teks deskriptif
// (fokus latihan per lini), BUKAN statistik — tidak ada data yang
// dikarang. Murni fungsi pembangun jadwal; penyimpanan tetap lewat
// setSchedule + saveSchedule yang sudah ada di halaman Latihan.

import type {
  TrainingCategory,
  TrainingSchedule,
  TrainingSession,
  WeekDay,
} from "@/lib/data/types";
import { getDrillByName } from "@/lib/engine/training-engine";

export interface ScheduleTemplate {
  id: string;
  /** Label ala t-025. */
  label: string;
  /** Deskripsi singkat tipe jadwal. */
  description: string;
  /** Fokus latihan per lini (teks deskriptif, bukan angka). */
  lineFocus: { kiper: string; bek: string; penyerang: string };
  /** Sesi per hari (Sabtu kosong = Matchday, seperti jadwal biasa). */
  days: Partial<Record<WeekDay, Omit<TrainingSession, "id">[]>>;
}

type SessionSpec = Omit<TrainingSession, "id">;

function s(
  category: TrainingCategory,
  focus: string,
  intensity: 1 | 2 | 3,
  durationMin: number,
): SessionSpec {
  return { category, focus, intensity, durationMin };
}

const RECOVERY: SessionSpec = s("recovery", "Recovery", 1, 45);

export const SCHEDULE_TEMPLATES: ScheduleTemplate[] = [
  {
    id: "umum",
    label: "Umum",
    description:
      "Fokus pada dasar-dasar penjagaan gawang, pertahanan, dan serangan, olah-olah pada gaya permainan tertentu.",
    lineFocus: {
      kiper: "Distribusi, Komunikasi, Penguasaan, Refleks",
      bek: "Umpan, Tackling, Agresivitas, Pengambilan Keputusan, Posisi, Stamina",
      penyerang: "Operan, Tembakan, Teknik, Pergerakan, Kreativitas, Stamina",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("tactical", "Build-up Play", 2, 90)],
      Rabu: [s("technical", "Passing", 2, 90)],
      Kamis: [s("tactical", "Attacking Patterns", 2, 90)],
      Jumat: [s("tactical", "Set Pieces", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "transisi-pressing",
    label: "Transisi-Pressing",
    description:
      "Menekan langsung begitu bola hilang: transisi bertahan ke menyerang dalam hitungan detik.",
    lineFocus: {
      kiper: "Distribusi cepat, Komunikasi, Satu lawan Satu",
      bek: "Pressing, Tackling, Antisipasi, Stamina, Kecepatan",
      penyerang: "Counter Pressing, Pergerakan tanpa bola, Finishing cepat",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("tactical", "Pressing", 2, 90)],
      Rabu: [s("tactical", "Counter Pressing", 2, 90)],
      Kamis: [s("tactical", "Transition", 2, 90)],
      Jumat: [s("physical", "Endurance", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "penguasaan-bola",
    label: "Penguasaan Bola",
    description:
      "Menguasai bola lewat umpan pendek, positional play, dan build-up sabar dari belakang.",
    lineFocus: {
      kiper: "Distribusi, Umpan pendek, Ketenangan",
      bek: "Build-up Play, Umpan, Posisi, Visi",
      penyerang: "Kontrol Bola, Sentuhan Pertama, Pergerakan, Kreativitas",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("tactical", "Build-up Play", 2, 90)],
      Rabu: [s("tactical", "Positional Play", 2, 90)],
      Kamis: [s("technical", "Passing", 2, 90)],
      Jumat: [s("technical", "Ball Control", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "transisi-bertahan",
    label: "Transisi-Bertahan",
    description:
      "Turun cepat ke bentuk bertahan saat kehilangan bola; garis pertahanan rapat dan disiplin.",
    lineFocus: {
      kiper: "Posisi, Komunikasi, Bola Udara",
      bek: "Defensive Shape, Marking, Tackling, Konsentrasi",
      penyerang: "Etos Kerja, Menutup ruang, Disiplin posisi",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("tactical", "Defensive Shape", 2, 90)],
      Rabu: [s("technical", "Defending", 2, 90)],
      Kamis: [s("tactical", "Transition", 2, 90)],
      Jumat: [s("physical", "Strength", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "permainan-langsung",
    label: "Permainan Langsung",
    description:
      "Bola cepat ke depan: umpan panjang, duel udara, dan serangan langsung ke kotak penalti.",
    lineFocus: {
      kiper: "Distribusi panjang, Bola Udara, Refleks",
      bek: "Umpan Panjang, Sundulan, Kekuatan",
      penyerang: "Sundulan, Finishing, Pergerakan, Kecepatan",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("technical", "Crossing", 2, 90)],
      Rabu: [s("technical", "Heading", 2, 60)],
      Kamis: [s("tactical", "Attacking Patterns", 2, 90)],
      Jumat: [s("technical", "Finishing", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "pressing",
    label: "Pressing",
    description:
      "Pressing tinggi sepanjang laga: merebut bola sedekat mungkin dengan gawang lawan.",
    lineFocus: {
      kiper: "Satu lawan Satu, Komunikasi, Antisipasi",
      bek: "Pressing, Agresivitas, Stamina, Kecepatan",
      penyerang: "Pressing, Etos Kerja, Akselerasi, Stamina",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("tactical", "Pressing", 3, 90)],
      Rabu: [s("physical", "Endurance", 2, 60)],
      Kamis: [s("tactical", "Counter Pressing", 2, 90)],
      Jumat: [s("physical", "Speed", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "permainan-sayap",
    label: "Permainan Sayap",
    description:
      "Serangan lewat sayap: overlap bek sayap, umpan silang, dan penyelesaian dari kotak penalti.",
    lineFocus: {
      kiper: "Bola Udara, Komunikasi, Refleks",
      bek: "Umpan Silang, Stamina, Kecepatan, Overlap",
      penyerang: "Sundulan, Pergerakan, Finishing, Umpan Silang",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("technical", "Crossing", 2, 90)],
      Rabu: [s("tactical", "Attacking Movement", 2, 90)],
      Kamis: [s("technical", "Dribbling", 2, 60)],
      Jumat: [s("technical", "Finishing", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "istirahat",
    label: "Istirahat",
    description:
      "Minggu pemulihan: beban ringan, recovery, dan evaluasi — untuk pekan padat atau pasca-cedera.",
    lineFocus: {
      kiper: "Recovery, Refleks ringan, Komunikasi",
      bek: "Recovery, Peregangan, Evaluasi posisi",
      penyerang: "Recovery, Finishing ringan, Evaluasi pergerakan",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("recovery", "Recovery", 1, 45)],
      Rabu: [s("technical", "First Touch", 1, 45)],
      Kamis: [s("recovery", "Recovery", 1, 45)],
      Jumat: [s("tactical", "Set Pieces", 1, 45)],
      Minggu: [RECOVERY],
    },
  },
  {
    id: "serangan-balik",
    label: "Serangan Balik",
    description:
      "Bertahan rapat lalu menyerang balik cepat: transisi vertikal dan finishing dalam sedikit sentuhan.",
    lineFocus: {
      kiper: "Distribusi cepat, Satu lawan Satu, Refleks",
      bek: "Defensive Shape, Umpan Panjang, Transisi",
      penyerang: "Kecepatan, Akselerasi, Finishing, Pergerakan",
    },
    days: {
      Senin: [RECOVERY],
      Selasa: [s("tactical", "Defensive Shape", 2, 90)],
      Rabu: [s("tactical", "Transition", 2, 90)],
      Kamis: [s("technical", "Finishing under Pressure", 2, 60)],
      Jumat: [s("physical", "Acceleration", 2, 60)],
      Minggu: [RECOVERY],
    },
  },
];

export function getScheduleTemplate(id: string): ScheduleTemplate | undefined {
  return SCHEDULE_TEMPLATES.find((t) => t.id === id);
}

/**
 * Bangun TrainingSchedule penuh dari sebuah tipe jadwal.
 * Sabtu selalu kosong (Matchday). `makeId` disuplai pemanggil
 * (halaman memakai newSessionId() yang sudah ada).
 */
export function buildScheduleFromTemplate(
  template: ScheduleTemplate,
  makeId: () => string,
): TrainingSchedule {
  const days: WeekDay[] = [
    "Senin",
    "Selasa",
    "Rabu",
    "Kamis",
    "Jumat",
    "Sabtu",
    "Minggu",
  ];
  const schedule = {} as TrainingSchedule;
  for (const day of days) {
    schedule[day] = (template.days[day] ?? []).map((spec) => ({
      ...spec,
      id: makeId(),
    }));
  }
  return schedule;
}

/** Validasi: semua fokus di semua template harus ada di DRILLS engine. */
export function templateFocusNames(): string[] {
  const names = new Set<string>();
  for (const t of SCHEDULE_TEMPLATES) {
    for (const sessions of Object.values(t.days)) {
      for (const s of sessions ?? []) names.add(s.focus);
    }
  }
  return [...names];
}

export function allTemplateFocusesExist(): boolean {
  return templateFocusNames().every((name) => getDrillByName(name) !== undefined);
}
