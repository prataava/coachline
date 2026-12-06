// COACHLINE — Pengaturan Grafis (Phase 2, spec §11).
// Semua pengaturan tersimpan di localStorage dan BENAR-BENAR mengubah
// beban render di StadiumScene (lihat src/lib/graphics/settings.ts):
// kualitas -> penonton instanced / shadow map / pixel ratio / partikel.
"use client";

import { useEffect, useMemo, useState } from "react";
import "@/components/coach/legacy-glass.css";
import Link from "next/link";
import {
  GRAPHICS_QUALITIES,
  QUALITY_DESCRIPTIONS,
  QUALITY_LABELS,
  loadGraphicsSettings,
  resolveGraphics,
  saveGraphicsSettings,
  type GraphicsQuality,
  type GraphicsSettings,
} from "@/lib/graphics/settings";

export default function GraphicsSettingsPage() {
  const [settings, setSettings] = useState<GraphicsSettings>(() => loadGraphicsSettings());
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    setSettings(loadGraphicsSettings());
  }, []);

  const resolved = useMemo(
    () => resolveGraphics(settings, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1),
    [settings],
  );

  const update = (patch: Partial<GraphicsSettings>) => {
    setSettings((prev) => {
      const next = saveGraphicsSettings({ ...prev, ...patch });
      setSavedAt(new Date().toLocaleTimeString("id-ID"));
      return next;
    });
  };

  return (
    <main className="cl-legacy-page mx-auto max-w-4xl px-4 py-8">
      <Link href="/play" className="text-sm text-zinc-400 hover:text-white">
        ← Play Center
      </Link>
      <header className="cl-topbar mt-3">
        <div className="min-w-0">
          <p className="cl-section-label">Play Center / Grafis</p>
          <h1 className="mt-1 text-3xl font-black text-white">Pengaturan Grafis</h1>
        </div>
      </header>
      <p className="mt-3 text-sm text-zinc-400">
        Pengaturan ini tersimpan di perangkat ini dan langsung mengubah beban render stadion 3D —
        bukan sekadar label. Uji dampaknya di{" "}
        <Link href="/play/stadium-preview" className="text-[#4ade80] underline">
          pratinjau stadion
        </Link>
        .
      </p>

      <section className="mt-6 rounded-2xl border border-white/10 bg-[#0e1512] p-5">
        <h2 className="text-sm font-bold tracking-wide text-zinc-300">KUALITAS</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          {GRAPHICS_QUALITIES.map((q: GraphicsQuality) => (
            <button
              key={q}
              type="button"
              onClick={() => update({ quality: q })}
              data-testid={`quality-${q}`}
              aria-pressed={settings.quality === q}
              className={`rounded-xl border p-3 text-left ${
                settings.quality === q
                  ? "border-[#4ade80] bg-[#16a34a]/20"
                  : "border-white/10 bg-white/5 hover:bg-white/10"
              }`}
            >
              <span className="block font-bold text-white">{QUALITY_LABELS[q]}</span>
              <span className="mt-1 block text-xs leading-snug text-zinc-400">
                {QUALITY_DESCRIPTIONS[q]}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-[#0e1512] p-5">
        <h2 className="text-sm font-bold tracking-wide text-zinc-300">DAMPAK NYATA PENGATURAN INI</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-white/5 p-3">
            <dt className="text-zinc-400">Penonton</dt>
            <dd className="mt-1 text-lg font-bold text-white" data-testid="resolved-crowd">
              {resolved.crowdCount.toLocaleString("id-ID")}
            </dd>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <dt className="text-zinc-400">Bayangan</dt>
            <dd className="mt-1 text-lg font-bold text-white" data-testid="resolved-shadows">
              {resolved.shadowsEnabled ? "Aktif" : "Mati"}
            </dd>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <dt className="text-zinc-400">Ketajaman render</dt>
            <dd className="mt-1 text-lg font-bold text-white" data-testid="resolved-pixel-ratio">
              {resolved.pixelRatio}
            </dd>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <dt className="text-zinc-400">Partikel cuaca</dt>
            <dd className="mt-1 text-lg font-bold text-white" data-testid="resolved-weather">
              {resolved.weatherParticles.toLocaleString("id-ID")}
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-4 space-y-5 rounded-2xl border border-white/10 bg-[#0e1512] p-5">
        <label className="flex items-start justify-between gap-4">
          <span>
            <span className="block font-semibold text-white">Adaptive graphics</span>
            <span className="block text-sm text-zinc-400">
              Turunkan kualitas otomatis bila FPS di bawah target selama 3 detik; naikkan lagi bila
              stabil 15 detik.
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.adaptive}
            onChange={(e) => update({ adaptive: e.target.checked })}
            data-testid="setting-adaptive"
            className="mt-1 h-5 w-5 accent-[#16a34a]"
          />
        </label>

        <label className="block">
          <span className="flex justify-between font-semibold text-white">
            <span>Target FPS</span>
            <span className="text-[#4ade80]">{settings.targetFps} FPS</span>
          </span>
          <input
            type="range"
            min={30}
            max={120}
            step={5}
            value={settings.targetFps}
            onChange={(e) => update({ targetFps: Number(e.target.value) })}
            data-testid="setting-target-fps"
            className="mt-2 w-full"
          />
        </label>

        <label className="block">
          <span className="flex justify-between font-semibold text-white">
            <span>Skala resolusi</span>
            <span className="text-[#4ade80]">{Math.round(settings.resolutionScale * 100)}%</span>
          </span>
          <span className="block text-sm text-zinc-400">
            Skala resolusi render (50%–100% dari layar perangkat).
          </span>
          <input
            type="range"
            min={0.5}
            max={1}
            step={0.05}
            value={settings.resolutionScale}
            onChange={(e) => update({ resolutionScale: Number(e.target.value) })}
            data-testid="setting-resolution-scale"
            className="mt-2 w-full"
          />
        </label>

        <label className="flex items-start justify-between gap-4">
          <span>
            <span className="block font-semibold text-white">Bayangan dinamis</span>
            <span className="block text-sm text-zinc-400">
              Shadow map lampu utama. Mematikan ini menghilangkan satu shadow pass penuh.
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.shadows}
            onChange={(e) => update({ shadows: e.target.checked })}
            data-testid="setting-shadows"
            className="mt-1 h-5 w-5 accent-[#16a34a]"
          />
        </label>

        <label className="block">
          <span className="flex justify-between font-semibold text-white">
            <span>Kepadatan penonton</span>
            <span className="text-[#4ade80]">{Math.round(settings.crowdDensity * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.crowdDensity}
            onChange={(e) => update({ crowdDensity: Number(e.target.value) })}
            data-testid="setting-crowd-density"
            className="mt-2 w-full"
          />
        </label>

        <label className="block">
          <span className="flex justify-between font-semibold text-white">
            <span>Jarak pandang</span>
            <span className="text-[#4ade80]">{settings.viewDistance} m</span>
          </span>
          <span className="block text-sm text-zinc-400">
            Jarak far camera + jangkauan kabut stadion.
          </span>
          <input
            type="range"
            min={120}
            max={400}
            step={10}
            value={settings.viewDistance}
            onChange={(e) => update({ viewDistance: Number(e.target.value) })}
            data-testid="setting-view-distance"
            className="mt-2 w-full"
          />
        </label>
      </section>

      <p className="mt-4 text-xs text-zinc-500" aria-live="polite">
        {savedAt ? `Tersimpan otomatis ${savedAt} (localStorage: coachline:graphics).` : "Perubahan tersimpan otomatis."}
      </p>
      <div className="mt-4 flex gap-3">
        <Link
          href="/play/stadium-preview"
          className="rounded-full bg-[#16a34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#15803d]"
        >
          Buka Pratinjau Stadion
        </Link>
        <button
          type="button"
          onClick={() => {
            const d = saveGraphicsSettings({
              quality: "medium",
              adaptive: true,
              targetFps: 60,
              resolutionScale: 1,
              shadows: true,
              crowdDensity: 1,
              viewDistance: 220,
            });
            setSettings(d);
          }}
          className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10"
        >
          Kembalikan default
        </button>
      </div>
    </main>
  );
}
