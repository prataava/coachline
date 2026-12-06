// Test tipe jadwal latihan (ROMBAK TOTAL, Agen 4).
// Menegaskan: semua fokus template adalah drill yang benar-benar ada
// di training-engine (tidak ada nama karangan), Sabtu selalu kosong
// (Matchday), dan buildScheduleFromTemplate menghasilkan jadwal
// lengkap 7 hari dengan id unik.
import { describe, expect, it } from "vitest";
import {
  SCHEDULE_TEMPLATES,
  allTemplateFocusesExist,
  buildScheduleFromTemplate,
  getScheduleTemplate,
  templateFocusNames,
} from "./training-templates";
import { getDrillByName } from "@/lib/engine/training-engine";

describe("SCHEDULE_TEMPLATES (tipe jadwal ala FM27 t-025)", () => {
  it("memiliki 9 tipe jadwal dengan id + label + deskripsi + fokus per lini", () => {
    expect(SCHEDULE_TEMPLATES.length).toBe(9);
    for (const t of SCHEDULE_TEMPLATES) {
      expect(t.id).toMatch(/^[a-z-]+$/);
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.description.length).toBeGreaterThan(0);
      expect(t.lineFocus.kiper.length).toBeGreaterThan(0);
      expect(t.lineFocus.bek.length).toBeGreaterThan(0);
      expect(t.lineFocus.penyerang.length).toBeGreaterThan(0);
    }
    const ids = SCHEDULE_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("semua nama fokus adalah drill yang ada di training-engine", () => {
    for (const name of templateFocusNames()) {
      expect(getDrillByName(name), `drill tidak ada: ${name}`).toBeDefined();
    }
    expect(allTemplateFocusesExist()).toBe(true);
  });

  it("getScheduleTemplate menemukan 'umum' dan menolak id asing", () => {
    expect(getScheduleTemplate("umum")?.label).toBe("Umum");
    expect(getScheduleTemplate("tidak-ada")).toBeUndefined();
  });

  it("buildScheduleFromTemplate: 7 hari, Sabtu kosong, id unik", () => {
    let n = 0;
    const schedule = buildScheduleFromTemplate(
      getScheduleTemplate("penguasaan-bola")!,
      () => `test-${++n}`,
    );
    expect(Object.keys(schedule)).toHaveLength(7);
    expect(schedule.Sabtu).toEqual([]);
    expect(schedule.Senin.length).toBeGreaterThan(0);
    const ids = Object.values(schedule).flat().map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(0);
  });

  it("setiap template punya sesi di minimal 4 hari latihan", () => {
    for (const t of SCHEDULE_TEMPLATES) {
      const filled = Object.values(t.days).filter(
        (sessions) => (sessions ?? []).length > 0,
      ).length;
      expect(filled, `template ${t.id}`).toBeGreaterThanOrEqual(4);
    }
  });
});
