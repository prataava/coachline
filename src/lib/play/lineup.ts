// COACHLINE — Play Center: pemilihan Starting XI + cadangan (murni, testable).
//
// Aturan KERAS (Gelombang 3, perbaikan bug auto-line-up): auto-fill HARUS
// menghormati posisi pemain dari DB — slot GK hanya diisi kiper (GK),
// slot bek hanya pemain bertahan (DF), slot gelandang hanya MF, slot
// penyerang hanya FW. TIDAK ADA fallback lintas posisi: bila satu lini
// kehabisan pemain, slot dibiarkan KOSONG (null) — jujur tidak lengkap —
// daripada menaruh striker di gawang. Satu pemain hanya di satu slot.
//
// Bila satu formasi tidak bisa lengkap untuk sebuah skuad (mis. klub
// dengan 4 gelandang di formasi 3-5-2 yang butuh 5), pemanggil memakai
// autoPickLineupForFormations untuk mencoba formasi lain sebelum
// menyerah pada formasi pertama.

import type { FormationSlot, Player } from "@/lib/data/types";

export interface LineupPick {
  /** ID pemain per indeks slot formasi (0–10), null = kosong. */
  lineup: Record<number, string | null>;
  /** ID pemain cadangan. */
  bench: string[];
}

export const MAX_BENCH = 7;

/** Pemain terbaik berdasarkan overall (turun), lalu nama. */
export function sortByOverall(players: Player[]): Player[] {
  return [...players].sort(
    (a, b) => b.overall - a.overall || a.name.localeCompare(b.name),
  );
}

/**
 * Isi Starting XI otomatis dari skuad klub untuk formasi tertentu.
 *
 * Setiap slot HANYA diisi pemain yang posisi garisnya sama dengan slot
 * (GK→GK, DF→DF, MF→MF, FW→FW, memakai `Player.position` dari DB).
 * Bila tidak ada lagi pemain dengan posisi itu yang belum dipakai, slot
 * dibiarkan null — TIDAK PERNAH diisi pemain dari posisi lain.
 */
export function autoPickLineup(
  squad: Player[],
  slots: FormationSlot[],
): Record<number, string | null> {
  const byOverall = sortByOverall(squad);
  const used = new Set<string>();
  const lineup: Record<number, string | null> = {};
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const pick = byOverall.find(
      (p) => !used.has(p.id) && p.position === slot.position,
    );
    if (pick) {
      used.add(pick.id);
      lineup[i] = pick.id;
    } else {
      lineup[i] = null;
    }
  }
  return lineup;
}

/**
 * Isi Starting XI dengan mencoba beberapa formasi secara berurutan
 * (formasi pertama = preferensi pemanggil). Mengembalikan formasi
 * pertama yang menghasilkan XI lengkap 11 pemain dengan posisi valid.
 * Bila tidak ada satu pun yang lengkap, mengembalikan formasi pertama
 * apa adanya (slot yang tidak terisi = null, jujur tidak lengkap).
 *
 * Dipakai untuk line-up LAWAN di Quick Match: lawan tidak bisa memilih
 * formasi manual, jadi ia harus mendapat formasi yang memang bisa
 * diisi penuh oleh skuadnya — bukan XI dengan pemain salah posisi
 * atau ID kosong yang dikirim ke engine.
 */
export function autoPickLineupForFormations(
  squad: Player[],
  formationsSlots: FormationSlot[][],
): { formationIndex: number; lineup: Record<number, string | null> } {
  for (let i = 0; i < formationsSlots.length; i++) {
    const slots = formationsSlots[i];
    const lineup = autoPickLineup(squad, slots);
    if (isLineupComplete(lineup, slots)) {
      return { formationIndex: i, lineup };
    }
  }
  const first = formationsSlots[0] ?? [];
  return { formationIndex: 0, lineup: autoPickLineup(squad, first) };
}

/** Cadangan otomatis: pemain terbaik yang tidak masuk XI, maks 7. */
export function autoPickBench(
  squad: Player[],
  lineup: Record<number, string | null>,
  max = MAX_BENCH,
): string[] {
  const used = new Set(Object.values(lineup).filter(Boolean) as string[]);
  return sortByOverall(squad)
    .filter((p) => !used.has(p.id))
    .slice(0, max)
    .map((p) => p.id);
}

/** Apakah semua slot XI terisi (11 pemain). */
export function isLineupComplete(
  lineup: Record<number, string | null>,
  slots: FormationSlot[],
): boolean {
  return slots.every((_, i) => lineup[i] != null);
}

/** Jumlah slot XI yang terisi. */
export function filledSlots(
  lineup: Record<number, string | null>,
  slots: FormationSlot[],
): number {
  return slots.filter((_, i) => lineup[i] != null).length;
}
