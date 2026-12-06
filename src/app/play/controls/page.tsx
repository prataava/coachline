// COACHLINE — Direct Play: pengaturan kontrol (remappable keyboard).
//
// Mapping tersimpan di localStorage ("coachline:direct-controls:v1") dan
// dibaca halaman Direct Play. Klik "Ubah", lalu tekan tombol baru.
// Tombol yang sudah dipakai aksi lain dipindahkan (tidak ada duplikat).
"use client";

import { useEffect, useRef, useState } from "react";
import "@/components/coach/legacy-glass.css";
import Link from "next/link";
import {
  CONTROL_ACTIONS,
  DEFAULT_KEY_MAP,
  keyLabel,
  loadKeyMap,
  saveKeyMap,
  type ControlActionId,
  type KeyMap,
} from "@/lib/direct/controls";
import { GAMEPAD_MAPPING } from "@/lib/direct/gamepad";

export default function ControlsSettingsPage() {
  const [keyMap, setKeyMap] = useState<KeyMap>(() => loadKeyMap());
  const [capturing, setCapturing] = useState<ControlActionId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const keyMapRef = useRef<KeyMap>(keyMap);

  useEffect(() => {
    keyMapRef.current = keyMap;
  }, [keyMap]);

  // Tangkap tombol berikutnya saat mode "Ubah" aktif.
  useEffect(() => {
    if (!capturing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setCapturing(null);
        setNotice("Pengubahan dibatalkan.");
        return;
      }
      const code = e.code;
      setKeyMap((prev) => {
        const next: KeyMap = { ...prev };
        // Hapus tombol ini dari aksi lain (tidak ada duplikat).
        for (const a of CONTROL_ACTIONS) {
          next[a.id] = next[a.id].filter((k) => k !== code);
        }
        // Ganti binding aksi ini. Gerak mempertahankan tombol panah
        // sebagai sekunder; sprint mempertahankan Shift; aksi lain
        // (pass/shoot/dll.) diganti penuh oleh tombol baru.
        const arrowFor: Partial<Record<ControlActionId, string>> = {
          moveUp: "ArrowUp",
          moveDown: "ArrowDown",
          moveLeft: "ArrowLeft",
          moveRight: "ArrowRight",
        };
        if (capturing === "sprint") {
          next.sprint =
            code === "Space"
              ? ["Space", "ShiftLeft", "ShiftRight"]
              : [code];
        } else if (arrowFor[capturing] && code !== arrowFor[capturing]) {
          next[capturing] = [code, arrowFor[capturing] as string];
        } else {
          next[capturing] = [code];
        }
        saveKeyMap(next);
        return next;
      });
      setNotice(
        `${CONTROL_ACTIONS.find((a) => a.id === capturing)?.label} kini: ${keyLabel(code)}.`,
      );
      setCapturing(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturing]);

  function resetDefaults() {
    const d: KeyMap = { ...DEFAULT_KEY_MAP };
    setKeyMap(d);
    saveKeyMap(d);
    setNotice("Mapping dikembalikan ke default.");
  }

  return (
    <main className="cl-legacy-page mx-auto max-w-4xl px-4 py-8">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-section-label">Play Center / Kontrol</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Pengaturan Kontrol</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Kontrol keyboard Direct Play — klik “Ubah”, lalu tekan tombol baru.
            Mapping tersimpan di perangkat ini dan langsung dipakai di pertandingan
            Direct Play. Tekan Esc saat mengubah untuk membatalkan.
          </p>
        </div>
      </header>

      {notice && (
        <p
          className="mt-4 rounded-lg bg-pitch-600/20 px-4 py-3 text-sm font-semibold"
          role="status"
        >
          {notice}
        </p>
      )}

      <section className="mt-6 rounded-2xl border border-night-600 bg-night-800 p-5">
        <h2 className="text-lg font-bold">Keyboard</h2>
        {capturing !== null && (
          <p className="mt-2 text-sm font-semibold text-amber-300" role="status">
            Mengubah {CONTROL_ACTIONS.find((a) => a.id === capturing)?.label}:
            tekan tombol baru, atau Esc untuk batal. Tombol “Ubah” lain
            nonaktif sampai selesai.
          </p>
        )}
        <ul className="mt-4 space-y-2">
          {CONTROL_ACTIONS.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night-900 px-4 py-3"
            >
              <div>
                <p className="text-sm font-bold">{a.label}</p>
                <p className="text-xs text-zinc-400">{a.hint}</p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="font-mono text-sm font-bold text-pitch-400"
                  data-testid={`mapping-${a.id}`}
                >
                  {keyMap[a.id].map(keyLabel).join(" / ")}
                </span>
                <button
                  type="button"
                  onClick={() => setCapturing(a.id)}
                  disabled={capturing !== null}
                  title={
                    capturing !== null && capturing !== a.id
                      ? `Tombol "Ubah" nonaktif — sedang mengubah ${CONTROL_ACTIONS.find((x) => x.id === capturing)?.label}.`
                      : undefined
                  }
                  data-testid={`remap-${a.id}`}
                  className="rounded-lg bg-night-700 px-3 py-1.5 text-sm font-semibold hover:bg-night-600 disabled:opacity-40"
                >
                  {capturing === a.id ? "Tekan tombol…" : "Ubah"}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={resetDefaults}
            className="rounded-xl bg-night-700 px-4 py-2.5 text-sm font-semibold"
            data-testid="reset-controls"
          >
            Reset ke default
          </button>
          <Link
            href="/play"
            className="rounded-xl bg-pitch-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            ← Kembali ke Play Center
          </Link>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-5">
        <h2 className="text-lg font-bold">Controller Bluetooth (Gamepad API)</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Hubungkan controller, lalu tekan tombol apa pun — status koneksi
          tampil di halaman pertandingan. Pemetaan tetap:
        </p>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <li className="rounded-xl bg-night-900 px-4 py-2">
            Stick kiri — gerak (analog)
          </li>
          {GAMEPAD_MAPPING.map((m) => (
            <li key={m.button} className="rounded-xl bg-night-900 px-4 py-2">
              <span className="font-bold">{m.label}</span> —{" "}
              {m.action === "pause"
                ? "Pause"
                : CONTROL_ACTIONS.find((a) => a.id === m.action)?.label ??
                  m.action}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-5">
        <h2 className="text-lg font-bold">Kontrol sentuh (Android landscape)</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Joystick virtual kiri + tombol kanan kontekstual: menyerang =
          PASS, THROUGH, SHOOT, CROSS, SPRINT, SKILL, TACKLE, SWITCH;
          bertahan = PRESS, STAND TACKLE, SLIDE, SPRINT, SWITCH. Tombol
          sentuh tampil otomatis di perangkat layar sentuh, atau lewat tombol
          “Tampilkan kontrol sentuh” di halaman pertandingan.
        </p>
      </section>
    </main>
  );
}
