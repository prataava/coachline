// COACHLINE — Direct Play: kontrol sentuh Android landscape.
//
// Joystick virtual kiri (analog, Pointer Events — berfungsi untuk sentuhan
// maupun mouse) + tombol kanan kontekstual (spec §2B): menyerang =
// PASS/THROUGH/SHOOT/CROSS/SPRINT/SKILL/TACKLE/SWITCH; bertahan =
// PRESS/STAND TACKLE/SLIDE/SPRINT/SWITCH. SPRINT dan PRESS adalah tombol
// tahan; sisanya sekali tekan.
"use client";

import { useRef, useState } from "react";
import {
  ATTACK_BUTTONS,
  DEFEND_BUTTONS,
  type VirtualActionId,
} from "@/lib/direct/input";

const STICK_RADIUS = 44;

export default function VirtualControls({
  attacking,
  onMove,
  onAction,
}: {
  attacking: boolean;
  /** Vektor joystick ternormalisasi (-1..1 per sumbu). */
  onMove: (x: number, y: number) => void;
  /** Aksi tombol: active=true saat ditekan, false saat dilepas. */
  onAction: (action: VirtualActionId, active: boolean) => void;
}) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [activeBtn, setActiveBtn] = useState<VirtualActionId | null>(null);

  const buttons = attacking ? ATTACK_BUTTONS : DEFEND_BUTTONS;

  function updateStick(clientX: number, clientY: number) {
    const el = zoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) {
      dx = (dx / len) * STICK_RADIUS;
      dy = (dy / len) * STICK_RADIUS;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / STICK_RADIUS, dy / STICK_RADIUS);
  }

  function endStick() {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  }

  return (
    <>
      {/* Joystick kiri bawah */}
      <div
        ref={zoneRef}
        data-testid="virtual-joystick"
        role="application"
        aria-label="Joystick virtual — seret untuk bergerak"
        className="fixed bottom-4 left-4 z-20 h-32 w-32 touch-none select-none rounded-full border-2 border-white/40 bg-black/40 backdrop-blur-sm"
        onPointerDown={(e) => {
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) endStick();
        }}
        onPointerCancel={() => endStick()}
      >
        <div
          data-testid="joystick-knob"
          className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white/85 shadow-lg"
          style={{
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-1 text-center text-[10px] font-bold tracking-widest text-white/60">
          GERAK
        </span>
      </div>

      {/* Tombol aksi kanan bawah */}
      <div
        className="fixed bottom-4 right-4 z-20 grid grid-cols-3 gap-2"
        role="group"
        aria-label={attacking ? "Tombol menyerang" : "Tombol bertahan"}
        data-testid="virtual-buttons"
        data-attacking={attacking ? "true" : "false"}
      >
        {buttons.map((b) => {
          const isHold = b.id === "sprint" || b.id === "press";
          const big = b.id === "shoot" || b.id === "press";
          return (
            <button
              key={b.id}
              type="button"
              data-testid={`direct-btn-${b.id}`}
              data-action={b.id}
              aria-label={b.label}
              className={`touch-none select-none rounded-2xl border font-black text-white shadow-lg backdrop-blur-sm active:scale-95 ${
                big
                  ? "col-span-1 h-16 w-16 text-[13px]"
                  : "h-14 w-14 text-[11px]"
              } ${
                activeBtn === b.id
                  ? "border-amber-300 bg-amber-500/80"
                  : b.id === "shoot"
                    ? "border-red-300 bg-red-600/80"
                    : b.id === "press"
                      ? "border-orange-300 bg-orange-600/80"
                      : "border-white/40 bg-black/50"
              }`}
              onPointerDown={(e) => {
                e.preventDefault();
                setActiveBtn(b.id);
                onAction(b.id, true);
              }}
              onPointerUp={() => {
                setActiveBtn((cur) => (cur === b.id ? null : cur));
                if (isHold) onAction(b.id, false);
              }}
              onPointerCancel={() => {
                setActiveBtn((cur) => (cur === b.id ? null : cur));
                if (isHold) onAction(b.id, false);
              }}
              onPointerLeave={() => {
                setActiveBtn((cur) => (cur === b.id ? null : cur));
                if (isHold) onAction(b.id, false);
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              {b.label}
            </button>
          );
        })}
      </div>
    </>
  );
}
