// COACHLINE — Pratinjau Stadion (Phase 2).
// Halaman mandiri untuk menguji MatchdayScene: stadion 3D dengan
// MatchState DEMO SINTETIS (gerak pemain + bola dari loop sederhana).
// DILABELI jelas sebagai demo visual — BUKAN pertandingan nyata, tidak
// memakai engine live, tidak memengaruhi karier/skor. Menampilkan
// pengubah kualitas + pembacaan fps/draw calls live.
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "@/components/coach/legacy-glass.css";
import Link from "next/link";
import MatchdayScene, { CAMERA_MODES, type CameraMode, type SceneStats } from "@/components/matchday/StadiumScene";
import MatchdayOverlay from "@/components/matchday/MatchdayOverlay";
import { createDemoMatch } from "@/lib/graphics/demo";
import {
  DEFAULT_GRAPHICS,
  GRAPHICS_QUALITIES,
  QUALITY_LABELS,
  loadGraphicsSettings,
  saveGraphicsSettings,
  type GraphicsQuality,
  type GraphicsSettings,
} from "@/lib/graphics/settings";
import { listStadiumPresets } from "@/lib/graphics/stadiums";
import type { MatchState, Weather } from "@/lib/engine/live/types";

const WEATHERS: Array<{ id: Weather; label: string }> = [
  { id: "clear", label: "Cerah" },
  { id: "rain", label: "Hujan" },
  { id: "snow", label: "Salju" },
  { id: "wind", label: "Berangin" },
];

export default function StadiumPreviewPage() {
  // Hydrate-safe: state awal = default SSR (Medium). Pengaturan tersimpan
  // dibaca di useEffect setelah mount — BUKAN di initializer useState —
  // agar render pertama client sama dengan SSR. Membaca localStorage di
  // initializer menimbulkan React #418 bila kualitas tersimpan ≠ Medium
  // (pola yang sama dengan OrientationGate / OnlineScreen).
  const [settings, setSettings] = useState<GraphicsSettings>({ ...DEFAULT_GRAPHICS });

  useEffect(() => {
    setSettings(loadGraphicsSettings());
  }, []);
  const [state, setState] = useState<MatchState | null>(null);
  const [stats, setStats] = useState<SceneStats | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>("broadcast");
  const [weather, setWeather] = useState<Weather>("clear");
  const [stadiumName, setStadiumName] = useState("Stadion Utama");
  const [adaptiveNotice, setAdaptiveNotice] = useState<string | null>(null);
  const demoRef = useRef<ReturnType<typeof createDemoMatch> | null>(null);
  const historyRef = useRef<MatchState[]>([]);
  const [historyTick, setHistoryTick] = useState(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Loop demo: 10 Hz — pemain + bola bergerak dari pola sintetis.
  useEffect(() => {
    if (!demoRef.current) demoRef.current = createDemoMatch();
    const demo = demoRef.current;
    setState(demo.getState());
    const id = window.setInterval(() => {
      const s = demo.tick(0.1);
      setState(s);
      historyRef.current = [...historyRef.current.slice(-99), s];
      setHistoryTick((t) => t + 1);
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  const history = useMemo(
    () => historyRef.current,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [historyTick],
  );

  const changeQuality = (q: GraphicsQuality) => {
    setSettings((prev) => saveGraphicsSettings({ ...prev, quality: q }));
    setAdaptiveNotice(null);
  };

  const handleAdaptive = (q: GraphicsQuality) => {
    // Adaptive dari scene: hanya berlaku bila adaptive aktif.
    if (!settingsRef.current.adaptive) return;
    setSettings((prev) => {
      if (prev.quality === q) return prev;
      setAdaptiveNotice(`Adaptive graphics menurunkan kualitas ke ${QUALITY_LABELS[q]} karena FPS di bawah target.`);
      return saveGraphicsSettings({ ...prev, quality: q });
    });
  };

  return (
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8">
      <Link href="/play" className="text-sm text-zinc-400 hover:text-white">
        ← Play Center
      </Link>
      <div className="cl-topbar mt-3">
        <div className="min-w-0">
          <p className="cl-section-label">Play Center / Stadion</p>
          <h1 className="mt-1 text-3xl font-black text-white">Pratinjau Stadion</h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Stadion 3D + atmosfer matchday. Uji kualitas grafis, kamera, cuaca, dan overlay
            (gol / VAR / replay) di sini sebelum integrasi ke match shell nyata.
          </p>
        </div>
        <span
          data-testid="demo-label"
          className="rounded-full border border-[#e8b93e]/50 bg-[#e8b93e]/10 px-3 py-1.5 text-xs font-bold text-[#e8b93e]"
        >
          Demo visual — bukan pertandingan nyata
        </span>
      </div>

      {/* Pembacaan performa live */}
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid="perf-readout">
        <div className="rounded-xl border border-white/10 bg-[#0e1512] p-3">
          <p className="text-xs text-zinc-400">FPS (rata-rata)</p>
          <p className="text-xl font-black text-white" data-testid="perf-fps">
            {stats ? stats.fps : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0e1512] p-3">
          <p className="text-xs text-zinc-400">Draw calls</p>
          <p className="text-xl font-black text-white" data-testid="perf-draw-calls">
            {stats ? stats.drawCalls : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0e1512] p-3">
          <p className="text-xs text-zinc-400">Triangles</p>
          <p className="text-xl font-black text-white" data-testid="perf-triangles">
            {stats ? stats.triangles.toLocaleString("id-ID") : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0e1512] p-3">
          <p className="text-xs text-zinc-400">Penonton</p>
          <p className="text-xl font-black text-white" data-testid="perf-crowd">
            {stats ? stats.crowdCount.toLocaleString("id-ID") : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0e1512] p-3">
          <p className="text-xs text-zinc-400">Bayangan</p>
          <p className="text-xl font-black text-white" data-testid="perf-shadows">
            {stats ? (stats.shadowsEnabled ? "Aktif" : "Mati") : "—"}
          </p>
        </div>
      </div>
      {adaptiveNotice && (
        <p className="mt-2 text-xs text-[#e8b93e]" role="status">
          {adaptiveNotice}
        </p>
      )}

      <div className="mt-4">
        <MatchdayScene
          state={state}
          settings={settings}
          stadiumName={stadiumName}
          weather={weather}
          homeName="COACHLINE XI"
          awayName="Tamu FC"
          homeColor="#16a34a"
          awayColor="#dc2626"
          cameraMode={cameraMode}
          onStats={setStats}
          onQualityChange={handleAdaptive}
        />
      </div>

      {/* Kontrol */}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#0e1512] p-4">
          <h2 className="text-sm font-bold text-white">Kualitas grafis</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {GRAPHICS_QUALITIES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => changeQuality(q)}
                data-testid={`preview-quality-${q}`}
                aria-pressed={settings.quality === q}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                  settings.quality === q
                    ? "bg-[#16a34a] text-white"
                    : "border border-white/15 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {QUALITY_LABELS[q]}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={settings.adaptive}
              onChange={(e) =>
                setSettings((prev) => saveGraphicsSettings({ ...prev, adaptive: e.target.checked }))
              }
              className="h-4 w-4 accent-[#16a34a]"
            />
            Adaptive graphics (turunkan otomatis bila FPS &lt; target {settings.targetFps})
          </label>
          <p className="mt-2 text-xs text-zinc-500">
            Kualitas saat ini: <strong className="text-zinc-300">{QUALITY_LABELS[settings.quality]}</strong> ·
            target {settings.targetFps} FPS ·{" "}
            <Link href="/play/graphics" className="text-[#4ade80] underline">
              Pengaturan lengkap
            </Link>
          </p>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0e1512] p-4">
          <h2 className="text-sm font-bold text-white">Kamera</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {CAMERA_MODES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCameraMode(c.id)}
                data-testid={`preview-camera-${c.id}`}
                aria-pressed={cameraMode === c.id}
                title={c.desc}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  cameraMode === c.id
                    ? "bg-white text-black"
                    : "border border-white/15 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <h2 className="mt-4 text-sm font-bold text-white">Cuaca</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {WEATHERS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWeather(w.id)}
                data-testid={`preview-weather-${w.id}`}
                aria-pressed={weather === w.id}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  weather === w.id
                    ? "bg-white text-black"
                    : "border border-white/15 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <h2 className="mt-4 text-sm font-bold text-white">Stadion</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {listStadiumPresets().map((s) => (
              <button
                key={s.name}
                type="button"
                onClick={() => setStadiumName(s.name)}
                data-testid={`preview-stadium-${s.name}`}
                aria-pressed={stadiumName === s.name}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  stadiumName === s.name
                    ? "bg-white text-black"
                    : "border border-white/15 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {s.name} · {(s.capacity / 1000).toFixed(0)}rb
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Uji overlay: suntik event demo */}
      <section className="mt-4 rounded-2xl border border-white/10 bg-[#0e1512] p-4">
        <h2 className="text-sm font-bold text-white">Uji overlay matchday (event demo)</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Event ini disuntikkan ke state demo saja — untuk menguji selebrasi gol, replay, dan VAR.
          Bukan gol dari engine nyata.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="demo-inject-goal"
            onClick={() => demoRef.current?.injectGoal(0)}
            className="rounded-full bg-[#16a34a] px-4 py-2 text-sm font-bold text-white hover:bg-[#15803d]"
          >
            Simulasikan Gol (tuan rumah)
          </button>
          <button
            type="button"
            data-testid="demo-inject-goal-away"
            onClick={() => demoRef.current?.injectGoal(1)}
            className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-white/10"
          >
            Simulasikan Gol (tamu)
          </button>
          <button
            type="button"
            data-testid="demo-inject-red"
            onClick={() => demoRef.current?.injectRed(1)}
            className="rounded-full border border-red-500/50 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10"
          >
            Simulasikan Kartu Merah (VAR check)
          </button>
        </div>
        {state && (
          <p className="mt-3 text-sm text-zinc-300" data-testid="demo-score">
            Skor demo: {state.score[0]} – {state.score[1]} · Menit{" "}
            {Math.floor(state.clockSeconds / 60)}:{String(Math.floor(state.clockSeconds % 60)).padStart(2, "0")}
          </p>
        )}
      </section>

      {/* Overlay yang digerakkan event demo */}
      <div className="mt-4">
        <MatchdayOverlay
          state={state}
          homeName="COACHLINE XI"
          awayName="Tamu FC"
          homeColor="#16a34a"
          awayColor="#dc2626"
          homeLineup={Array.from({ length: 11 }, (_, i) => `Pemain H${i + 1}`)}
          awayLineup={Array.from({ length: 11 }, (_, i) => `Pemain A${i + 1}`)}
          replayHistory={history}
        />
      </div>
    </main>
  );
}
