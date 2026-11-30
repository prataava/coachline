// COACHLINE — Probe perilaku Coach Mode (Gelombang 2, agen COACH-MODE).
//
// Bukti bahwa kontrol pelatih mengubah simulasi NYATA (bukan label).
//
// Bagian A — deterministik: perintah tweak mengubah nilai taktik di
// dalam LiveMatch secara tepat (0,5 → 0,7 → 0,5).
//
// Bagian B — perilaku agregat: pressing MAKSIMAL (slider 1,0 — kontrol
// nyata di TacticsPanel) vs baseline 0,5, diukur pada 6 seed berbeda
// selama 10 menit sim tiap run. Satu run seed tunggal TIDAK dipakai
// sebagai bukti karena efek pressing bersifat noisy per seed (diukur:
// seed 31 memberi 12 vs 11 — satu seed bisa berbalik arah). Agregat
// 6 seed yang dilaporkan.
//
// TEMUAN JUJUR (diukur 30 Nov 2026, seed 7/31/42/11/23/55, 600 dtk sim,
// engine live saat pengukuran — agen ENGINE masih aktif mengubah engine,
// jadi angka ini snapshot waktu pengukuran, diverifikasi dua run identik):
// - Baseline (pressing 0,5): tekel+intersepsi home = 61.
// - Pressing 1,0: 72 (+18%). Per seed: 7: 8→12, 31: 15→11, 42: 8→9,
//   11: 9→15, 23: 13→14, 55: 8→11 (5 dari 6 seed naik).
// - Satu langkah toggle tweak (+0,2, 0,5 → 0,7): agregat 3 seed 29 vs
//   baseline 31 — TIDAK terukur, masih dalam noise. Penyebab di engine:
//   presser kedua baru aktif saat pressing > 0,75
//   (simulation.ts: pressCount = pressing > 0.75 ? 2 : 1), jadi +0,2
//   dari 0,5 tidak menambah presser; hanya radius pressing yang
//   membesar sedikit. Toggle tetap mengirim perintah nyata, tetapi
//   efeknya kecil — ini batas engine v1, bukan bug UI.
import { describe, expect, it } from "vitest";
import {
  applyCoachCommand,
  createLiveMatch,
  getState,
  liveStep,
} from "@/lib/engine/live";
import { testConfig } from "./live-helpers";

function defensiveActions(seed: number, pressing: number): number {
  const m = createLiveMatch(testConfig({ seed, durationMinutes: 10 }));
  if (pressing !== 0.5) {
    applyCoachCommand(m, { type: "pressing", payload: { value: pressing } });
  }
  const steps = Math.ceil((600 * 1000) / 100);
  for (let i = 0; i < steps; i++) liveStep(m, 100);
  const s = getState(m).stats;
  return s.tackles[0] + s.interceptions[0];
}

describe("Probe: kontrol pelatih mengubah simulasi nyata", () => {
  it("tweak pressing naik/turun mengubah nilai taktik engine secara tepat", () => {
    const m = createLiveMatch(testConfig({ seed: 7 }));
    expect(m.tactics[0].pressing).toBe(0.5);
    applyCoachCommand(m, {
      type: "tweak",
      payload: { pressing: "increase" },
    });
    expect(m.tactics[0].pressing).toBeCloseTo(0.7, 10);
    applyCoachCommand(m, {
      type: "tweak",
      payload: { pressing: "decrease" },
    });
    expect(m.tactics[0].pressing).toBeCloseTo(0.5, 10);

    // Tweak lain juga nyata: GK ikut menyerang + garis bertahan.
    applyCoachCommand(m, {
      type: "tweak",
      payload: { gkJoinAttack: true, defensiveLine: "push" },
    });
    expect(m.tactics[0].gkJoinAttack).toBe(true);
    expect(m.tactics[0].defensiveLine).toBeCloseTo(0.7, 10);
  });

  it("pressing maksimal → tekel+intersepsi naik (agregat 6 seed × 10 menit sim)", () => {
    const seeds = [7, 31, 42, 11, 23, 55];
    let base = 0;
    let maxed = 0;
    for (const seed of seeds) {
      const b = defensiveActions(seed, 0.5);
      const mx = defensiveActions(seed, 1.0);
      console.log(`[probe] seed=${seed} 600s: baseline=${b} pressing=1.0=${mx}`);
      base += b;
      maxed += mx;
    }
    console.log(
      `[probe] TOTAL 6 seed × 10 mnt: baseline=${base} pressing-maks=${maxed}`,
    );
    expect(maxed).toBeGreaterThan(base);
  }, 300_000);
});
