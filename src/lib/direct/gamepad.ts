// COACHLINE — Direct Play: polling Gamepad API (controller Bluetooth).
//
// Pemetaan standar (ditampilkan di /play/controls):
//   Stick kiri  = gerak (analog, deadzone 0,2)
//   A (0)       = Pass        B (1)     = Shoot
//   X (2)       = Through     Y (3)     = Cross
//   LB (4)      = Tackle      RB (5)    = Skill
//   LT (6)      = Slide       RT (7)    = Sprint (tahan)
//   Select (8)  = Switch      Start (9) = Pause
// Tombol aksi adalah edge (sekali tekan); sprint/gerak adalah hold.

import type { ControlActionId } from "./controls";

export const GAMEPAD_MAPPING: {
  button: number;
  label: string;
  action: ControlActionId | "pause";
}[] = [
  { button: 0, label: "A", action: "pass" },
  { button: 1, label: "B", action: "shoot" },
  { button: 2, label: "X", action: "through" },
  { button: 3, label: "Y", action: "cross" },
  { button: 4, label: "LB", action: "tackle" },
  { button: 5, label: "RB", action: "skill" },
  { button: 6, label: "LT", action: "slide" },
  { button: 7, label: "RT", action: "sprint" },
  { button: 8, label: "Select", action: "switch" },
  { button: 9, label: "Start", action: "pause" },
];

export interface GamepadSnapshot {
  connected: boolean;
  name: string | null;
  moveX: number;
  moveY: number;
  sprint: boolean;
  /** Aksi sekali tekan yang BARU ditekan sejak poll terakhir. */
  edges: Set<ControlActionId | "pause">;
}

const DEADZONE = 0.2;
let prevPressed = new Set<number>();

export function resetGamepadEdges(): void {
  prevPressed = new Set<number>();
}

function applyDeadzone(v: number): number {
  if (Math.abs(v) < DEADZONE) return 0;
  return Math.max(-1, Math.min(1, v));
}

/** Baca gamepad pertama yang terhubung (null bila tidak ada / tidak didukung). */
export function pollGamepad(): GamepadSnapshot | null {
  if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  let pad: Gamepad | null = null;
  for (const p of pads) {
    if (p && p.connected) {
      pad = p;
      break;
    }
  }
  if (!pad) {
    prevPressed = new Set<number>();
    return { connected: false, name: null, moveX: 0, moveY: 0, sprint: false, edges: new Set() };
  }
  const pressed = new Set<number>();
  pad.buttons.forEach((b, i) => {
    if (b.pressed) pressed.add(i);
  });
  const edges = new Set<ControlActionId | "pause">();
  for (const m of GAMEPAD_MAPPING) {
    if (pressed.has(m.button) && !prevPressed.has(m.button)) {
      edges.add(m.action);
    }
  }
  prevPressed = pressed;
  return {
    connected: true,
    name: pad.id,
    moveX: applyDeadzone(pad.axes[0] ?? 0),
    moveY: applyDeadzone(pad.axes[1] ?? 0),
    sprint: pressed.has(7),
    edges,
  };
}
