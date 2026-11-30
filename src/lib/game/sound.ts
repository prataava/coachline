// COACHLINE — Sound effects (Phase 3, game shell).
// Synth WebAudio ringan, oscillator-based, TANPA aset audio eksternal.
// Tidak ada autoplay: AudioContext dibuat malas (lazy) dan hanya dipakai
// setelah interaksi pengguna memanggil playSound().

export type SoundName = "click" | "back" | "confirm" | "whistle" | "goal";

/** Kunci settings game bersama (kontrak Phase 3: coachline:game:*). */
export const GAME_SETTINGS_KEY = "coachline:game:settings";

export interface GameSoundSettings {
  /** Master toggle sound effect. Default: true. */
  soundEnabled: boolean;
}

export const DEFAULT_SOUND_SETTINGS: GameSoundSettings = {
  soundEnabled: true,
};

/** Satu langkah nada dalam sebuah sound effect. Murni (tanpa AudioContext)
 *  sehingga bisa diuji tanpa browser. */
export interface ToneStep {
  /** Bentuk gelombang oscillator. */
  type: OscillatorType;
  /** Frekuensi (Hz). */
  frequency: number;
  /** Offset mulai dari awal effect (detik). */
  startOffset: number;
  /** Durasi nada (detik). */
  duration: number;
  /** Puncak gain (0..1). */
  gain: number;
}

/** Spesifikasi nada tiap sound effect — sumber kebenaran tunggal. */
export function toneSequence(name: SoundName): ToneStep[] {
  switch (name) {
    case "click":
      return [{ type: "square", frequency: 880, startOffset: 0, duration: 0.06, gain: 0.12 }];
    case "back":
      return [{ type: "square", frequency: 440, startOffset: 0, duration: 0.09, gain: 0.1 }];
    case "confirm":
      return [
        { type: "sine", frequency: 660, startOffset: 0, duration: 0.09, gain: 0.16 },
        { type: "sine", frequency: 990, startOffset: 0.08, duration: 0.14, gain: 0.16 },
      ];
    case "whistle":
      // Peluit: dua tiupan bernada tinggi dengan sedikit vibrato (dua nada dekat).
      return [
        { type: "sine", frequency: 2200, startOffset: 0, duration: 0.28, gain: 0.14 },
        { type: "sine", frequency: 2350, startOffset: 0.02, duration: 0.26, gain: 0.06 },
        { type: "sine", frequency: 2200, startOffset: 0.36, duration: 0.34, gain: 0.14 },
        { type: "sine", frequency: 2350, startOffset: 0.38, duration: 0.32, gain: 0.06 },
      ];
    case "goal":
      // Sorakan gol: arpeggio naik + nada penahan.
      return [
        { type: "triangle", frequency: 523.25, startOffset: 0, duration: 0.14, gain: 0.18 },
        { type: "triangle", frequency: 659.25, startOffset: 0.12, duration: 0.14, gain: 0.18 },
        { type: "triangle", frequency: 783.99, startOffset: 0.24, duration: 0.14, gain: 0.18 },
        { type: "triangle", frequency: 1046.5, startOffset: 0.36, duration: 0.5, gain: 0.2 },
        { type: "sine", frequency: 2093, startOffset: 0.36, duration: 0.4, gain: 0.05 },
      ];
  }
}

/** Total durasi sebuah effect (detik), dari spesifikasi nadanya. */
export function soundDuration(name: SoundName): number {
  return toneSequence(name).reduce(
    (max, step) => Math.max(max, step.startOffset + step.duration),
    0,
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Baca settings suara. Merge-aman: tidak menimpa key lain di objek
 *  settings bersama; JSON rusak / localStorage tak tersedia → default. */
export function loadSoundSettings(): GameSoundSettings {
  if (typeof window === "undefined") return { ...DEFAULT_SOUND_SETTINGS };
  try {
    const raw = window.localStorage.getItem(GAME_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SOUND_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return { ...DEFAULT_SOUND_SETTINGS };
    return {
      soundEnabled:
        typeof parsed.soundEnabled === "boolean"
          ? parsed.soundEnabled
          : DEFAULT_SOUND_SETTINGS.soundEnabled,
    };
  } catch {
    return { ...DEFAULT_SOUND_SETTINGS };
  }
}

/** Simpan toggle suara, MEMPERTAHANKAN key lain di settings bersama. */
export function saveSoundSettings(settings: GameSoundSettings): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(GAME_SETTINGS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const merged: Record<string, unknown> = isPlainObject(parsed) ? { ...parsed } : {};
    merged.soundEnabled = settings.soundEnabled;
    window.localStorage.setItem(GAME_SETTINGS_KEY, JSON.stringify(merged));
  } catch {
    // localStorage penuh / tak tersedia: abaikan, jangan crash game.
  }
}

// ---------------------------------------------------------------------------
// Player runtime (butuh browser + interaksi pengguna)
// ---------------------------------------------------------------------------

let audioContext: AudioContext | null = null;
let soundEnabledCache: boolean | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!audioContext) audioContext = new AC();
  return audioContext;
}

/** Apakah sound effect aktif (cache + localStorage). */
export function isSoundEnabled(): boolean {
  if (soundEnabledCache !== null) return soundEnabledCache;
  soundEnabledCache = loadSoundSettings().soundEnabled;
  return soundEnabledCache;
}

/** Ubah master toggle + persist. */
export function setSoundEnabled(enabled: boolean): void {
  soundEnabledCache = enabled;
  saveSoundSettings({ soundEnabled: enabled });
}

/**
 * Mainkan sound effect. Aman dipanggil dari event handler (klik/tap).
 * - Tanpa interaksi sebelumnya AudioContext berstatus "suspended": resume
 *   dicoba, bila tetap suspended suara dilewati (bukan error).
 * - Bila toggle mati / WebAudio tak tersedia: no-op.
 */
export function playSound(name: SoundName): boolean {
  if (!isSoundEnabled()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
    if (ctx.state === "suspended") return false;
  }
  const now = ctx.currentTime + 0.01;
  for (const step of toneSequence(name)) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = step.type;
    osc.frequency.value = step.frequency;
    const start = now + step.startOffset;
    const end = start + step.duration;
    // Envelope: attack cepat, decay halus — tanpa klik di awal/akhir.
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(step.gain, 0.0002), start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.02);
  }
  return true;
}

/** Reset state module (hanya untuk test). */
export function __resetSoundForTest(): void {
  soundEnabledCache = null;
  if (audioContext) {
    void audioContext.close().catch(() => undefined);
    audioContext = null;
  }
}
