// COACHLINE — Wave B1-B (FM VIDEO REBUILD, shared UI kit).
// Text-format helpers — SATU-SATUNYA tempat string UI digabung.
// Aturan: label + nilai SELALU digabung lewat helper ini (satu text node),
// jangan pernah gabung potongan JSX terpisah ("Mentalitas" + value) karena
// spasi bisa hilang di render/ekstraksi teks ("Mentalitasseimbang",
// "ArsenalvsChelsea", "Piala Dunia FIFA1958", "20menit").
// Semua fungsi pure + teruji di tests/unit/ui-kit.test.tsx.

/** Gabung potongan teks dengan SATU spasi; potongan kosong dibuang. */
export function joinWithSpaces(
  ...parts: Array<string | number | null | undefined | false>
): string {
  return parts
    .map((p) => (p === null || p === undefined || p === false ? "" : String(p).trim()))
    .filter((p) => p.length > 0)
    .join(" ");
}

/** Gabung potongan teks dengan pemisah tertentu (" · ", ", ", " – "). */
export function joinWithSeparator(
  separator: string,
  ...parts: Array<string | number | null | undefined | false>
): string {
  return parts
    .map((p) => (p === null || p === undefined || p === false ? "" : String(p).trim()))
    .filter((p) => p.length > 0)
    .join(separator);
}

/** "Label nilai" — mis. "Mentalitas seimbang" (bukan "Mentalitasseimbang"). */
export function formatLabelValue(
  label: string,
  value: string | number | null | undefined,
): string {
  return joinWithSpaces(label, value ?? "—");
}

/** "Arsenal vs Chelsea" — selalu dengan spasi di sekitar "vs". */
export function formatFixture(home: string, away: string): string {
  return joinWithSpaces(home, "vs", away);
}

/** "2 – 1" (en dash dengan spasi). */
export function formatScore(home: number, away: number): string {
  return `${home} – ${away}`;
}

/** "63% – 37%". Jangan pernah tampilkan split mustahil di awal laga. */
export function formatPossession(
  possession: readonly [number, number] | null | undefined,
  opts?: { clockSeconds?: number; eventCount?: number },
): string {
  if (!possession) return "—";
  const [home, away] = possession;
  // Belum ada data: jam masih 0 / belum ada kejadian / split mustahil 0–100.
  if (opts?.clockSeconds !== undefined && opts.clockSeconds <= 0) return "—";
  if (opts?.eventCount !== undefined && opts.eventCount <= 0) return "—";
  if ((home === 0 && away === 100) || (home === 100 && away === 0)) return "—";
  if (!Number.isFinite(home) || !Number.isFinite(away)) return "—";
  return `${home}% – ${away}%`;
}

/**
 * Akurasi umpan "72% – 40%". Di awal laga (jam 0, belum ada umpan) tampilkan
 * "—", bukan "0% – 0%" (angka 0% mustahil sebelum ada umpan dicoba).
 */
export function formatAccuracyPair(
  accuracy: readonly [number, number] | null | undefined,
  opts?: { clockSeconds?: number; eventCount?: number },
): string {
  if (!accuracy) return "—";
  const [home, away] = accuracy;
  if (opts?.clockSeconds !== undefined && opts.clockSeconds <= 0) return "—";
  if (opts?.eventCount !== undefined && opts.eventCount <= 0) return "—";
  if (!Number.isFinite(home) || !Number.isFinite(away)) return "—";
  return `${home}% – ${away}%`;
}

/** Daftar tahun dengan pemisah ", " — "1958, 1962, 1970". */
export function formatTrophyYears(
  years: Array<string | number> | string | null | undefined,
): string {
  if (years === null || years === undefined) return "—";
  const list = (
    typeof years === "string" ? years.split(",") : years
  )
    .map((y) => String(y).trim())
    .filter((y) => y.length > 0);
  return list.length > 0 ? list.join(", ") : "—";
}

/** "Piala Dunia FIFA (1958, 1962, 1970)" — judul + tahun dalam kurung.
 * Tahun SELALU dalam kurung: judul yang berakhiran angka ("Abad ke-20")
 * + tahun telanjang ("2000") akan terbaca menyatu ("…ke-20 2000"). */
export function formatAchievement(
  title: string,
  years: Array<string | number> | string | null | undefined,
): string {
  const y = formatTrophyYears(years);
  return y === "—" ? title.trim() : `${title.trim()} (${y})`;
}

/** "20 menit" — angka + satuan selalu berspasi. */
export function formatDurationMinutes(minutes: number): string {
  return `${minutes} menit`;
}

/** "2 × 45 menit" untuk laga penuh, "2 × 10 menit" untuk laga singkat. */
export function formatMatchDuration(totalMinutes: number): string {
  if (totalMinutes > 0 && totalMinutes % 2 === 0) {
    return `2 × ${totalMinutes / 2} menit`;
  }
  return formatDurationMinutes(totalMinutes);
}

/**
 * Posisi liga. Sebelum ada laga dimainkan DI LIGA (bukan hanya di klub
 * sendiri), JANGAN tampilkan "#1 dari 20 klub · 0 poin · 0 laga"
 * (peringkat 1 sebelum laga tidak logis) — tampilkan kalimat jujur
 * bahwa musim belum dimulai. Begitu klub lain sudah main (hasil pekan 1
 * sudah masuk klasemen), posisi klub sendiri ditampilkan apa adanya —
 * walau klub sendiri belum main ("belum memainkan laga"), supaya tidak
 * bertentangan dengan klasemen yang sudah menampilkan hasil.
 * `leaguePlayed` = laga terbanyak yang sudah dimainkan klub mana pun
 * di liga; bila tidak diisi, dipakai `played` klub sendiri (kompatibel
 * dengan pemakaian lama).
 */
export function formatLeaguePosition(
  position: number,
  totalClubs: number,
  points: number,
  played: number,
  leaguePlayed?: number,
): string {
  if ((leaguePlayed ?? played) <= 0) {
    return "Belum ada laga dimainkan — semua klub mulai dari 0 poin";
  }
  return joinWithSeparator(
    " · ",
    `#${position} dari ${totalClubs} klub`,
    `${points} poin`,
    played > 0 ? `${played} laga dimainkan` : "belum memainkan laga",
  );
}

/** "Pekan 3 · 12 Sep 2026" — tanggal + pekan dalam satu string. */
export function formatFixtureLine(round: number, dateLabel: string): string {
  return joinWithSeparator(" · ", `Pekan ${round}`, dateLabel);
}
