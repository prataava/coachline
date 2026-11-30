// COACHLINE Phase 3 — Sound adapter (INTRO-MENU).
//
// DEPENDENSI ANTAR-AGEN: TERSELESAIKAN — util suara resmi
// `src/lib/game/sound.ts` (agen SHELL, Gelombang 1) SUDAH mendarat
// dengan API: playSound(name: SoundName), isSoundEnabled(),
// setSoundEnabled(enabled), key "coachline:game:settings".
// File ini hanya adaptor tipis supaya komponen game memanggil nama
// yang pendek (playClick/playSelect/playBack/playConfirm) tanpa
// bergantung langsung pada nama SoundName. Bila sound.ts berubah,
// cukup sesuaikan file ini.
import {
  isSoundEnabled,
  playSound,
  setSoundEnabled,
} from "@/lib/game/sound";

export type GameSound = {
  playClick: () => void;
  playSelect: () => void;
  playBack: () => void;
  playConfirm: () => void;
  isEnabled: () => boolean;
  setEnabled: (on: boolean) => void;
};

export const gameSound: GameSound = {
  playClick() {
    playSound("click");
  },
  playSelect() {
    playSound("click");
  },
  playBack() {
    playSound("back");
  },
  playConfirm() {
    playSound("confirm");
  },
  isEnabled() {
    return isSoundEnabled();
  },
  setEnabled(on: boolean) {
    setSoundEnabled(on);
  },
};
