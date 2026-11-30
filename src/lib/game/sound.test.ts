// COACHLINE — Unit test: sound util (WebAudio synth) + settings persist.
import { describe, expect, it, beforeEach } from "vitest";
import {
  GAME_SETTINGS_KEY,
  __resetSoundForTest,
  isSoundEnabled,
  loadSoundSettings,
  saveSoundSettings,
  setSoundEnabled,
  soundDuration,
  toneSequence,
  type SoundName,
} from "@/lib/game/sound";

const ALL_SOUNDS: SoundName[] = ["click", "back", "confirm", "whistle", "goal"];

beforeEach(() => {
  window.localStorage.clear();
  __resetSoundForTest();
});

describe("toneSequence — spesifikasi nada tiap effect", () => {
  it("semua effect punya minimal satu nada dengan nilai valid", () => {
    for (const name of ALL_SOUNDS) {
      const steps = toneSequence(name);
      expect(steps.length).toBeGreaterThan(0);
      for (const s of steps) {
        expect(s.frequency).toBeGreaterThan(0);
        expect(s.duration).toBeGreaterThan(0);
        expect(s.startOffset).toBeGreaterThanOrEqual(0);
        expect(s.gain).toBeGreaterThan(0);
        expect(s.gain).toBeLessThanOrEqual(1);
      }
    }
  });

  it("click pendek, whistle & goal lebih panjang dari click", () => {
    expect(soundDuration("click")).toBeLessThan(0.1);
    expect(soundDuration("whistle")).toBeGreaterThan(soundDuration("click"));
    expect(soundDuration("goal")).toBeGreaterThan(soundDuration("click"));
    expect(soundDuration("goal")).toBeGreaterThan(0.5);
  });

  it("confirm dua nada berurutan naik (660 → 990 Hz)", () => {
    const steps = toneSequence("confirm");
    expect(steps).toHaveLength(2);
    expect(steps[1].frequency).toBeGreaterThan(steps[0].frequency);
    expect(steps[1].startOffset).toBeGreaterThan(steps[0].startOffset);
  });

  it("whistle memakai frekuensi peluit (>2000 Hz)", () => {
    const steps = toneSequence("whistle");
    expect(steps.some((s) => s.frequency >= 2000)).toBe(true);
  });

  it("goal arpeggio naik", () => {
    const freqs = toneSequence("goal").map((s) => s.frequency);
    const sorted = [...freqs].sort((a, b) => a - b);
    // Nada utama naik; nada harmonik 2093 Hz boleh di akhir.
    expect(freqs.slice(0, 4)).toEqual(sorted.slice(0, 4));
  });
});

describe("loadSoundSettings / saveSoundSettings — persist coachline:game:settings", () => {
  it("default soundEnabled true saat belum ada settings", () => {
    expect(loadSoundSettings()).toEqual({ soundEnabled: true });
  });

  it("round-trip toggle off lalu on", () => {
    saveSoundSettings({ soundEnabled: false });
    expect(loadSoundSettings()).toEqual({ soundEnabled: false });
    saveSoundSettings({ soundEnabled: true });
    expect(loadSoundSettings()).toEqual({ soundEnabled: true });
  });

  it("tidak menimpa key lain di settings bersama", () => {
    window.localStorage.setItem(
      GAME_SETTINGS_KEY,
      JSON.stringify({ soundEnabled: true, difficulty: "legend", introSeen: true }),
    );
    saveSoundSettings({ soundEnabled: false });
    const raw = window.localStorage.getItem(GAME_SETTINGS_KEY) ?? "";
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    expect(parsed.soundEnabled).toBe(false);
    expect(parsed.difficulty).toBe("legend");
    expect(parsed.introSeen).toBe(true);
  });

  it("JSON rusak → default, tanpa throw", () => {
    window.localStorage.setItem(GAME_SETTINGS_KEY, "{bukan-json");
    expect(loadSoundSettings()).toEqual({ soundEnabled: true });
  });

  it("isSoundEnabled / setSoundEnabled konsisten dengan storage", () => {
    expect(isSoundEnabled()).toBe(true);
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    expect(loadSoundSettings().soundEnabled).toBe(false);
  });
});
