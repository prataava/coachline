// COACHLINE — Matchday 3D: StadiumScene (komponen drop-in).
//
//   <MatchdayScene state={MatchState} quality="medium" />
//
// Drop-in untuk match shell (Coach Mode / Direct Play, Gelombang 3):
// murni digerakkan MatchState — pemain + bola mengikuti posisi nyata
// dari engine, bukan animasi dekoratif. Three.js di-import dinamis
// (aman SSR, pola CoachAvatar). Semua beban render berasal dari
// resolveGraphics(settings): jumlah penonton instanced, shadow map,
// pixel ratio, partikel cuaca.
//
// Kamera: broadcast (default) | tele | tactical | follow | dynamic.
// Statistik live (fps / draw calls / triangles) dilaporkan lewat
// onStats + atribut data-* di container + window.__matchdayStats
// (untuk probe Playwright).
"use client";

import { useEffect, useRef, useState } from "react";
import type { MatchState, Weather } from "@/lib/engine/live/types";
import {
  AdaptiveGraphics,
  getEffectiveSettings,
  loadGraphicsSettings,
  resolveGraphics,
  type GraphicsQuality,
  type GraphicsSettings,
  type ResolvedGraphics,
} from "@/lib/graphics/settings";
import { getStadiumParams } from "@/lib/graphics/stadiums";
import { buildPitch3D } from "./Pitch3D";
import { buildStands } from "./Stands";
import { buildCrowd } from "./Crowd";
import { buildLEDBoards } from "./LEDBoards";
import { buildFloodlights } from "./Floodlights";
import { buildWeatherFX } from "./WeatherFX";
import { buildJumbotron } from "./Jumbotron";
import { buildTechnicalArea } from "./TechnicalArea";
import { createBall, createPlayerFigure, type PlayerFigure } from "./PlayerFigure";
import {
  PITCH_LENGTH,
  broadcastCamera,
  dynamicCameraHeight,
  teleCameraHeight,
  worldX,
  worldZ,
} from "./coords";

export type CameraMode = "broadcast" | "tele" | "tactical" | "follow" | "dynamic";

export const CAMERA_MODES: Array<{ id: CameraMode; label: string; desc: string }> = [
  { id: "broadcast", label: "Broadcast", desc: "Kamera TV dari sisi lapangan" },
  { id: "tele", label: "Tele Broadcast", desc: "Lebih dekat, mengikuti bola" },
  { id: "tactical", label: "Tactical", desc: "Dari atas — seluruh lapangan" },
  { id: "follow", label: "Player Follow", desc: "Mengikuti pembawa bola" },
  { id: "dynamic", label: "Dynamic", desc: "Mengorbit perlahan di sekitar bola" },
];

export interface SceneStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  crowdCount: number;
  shadowsEnabled: boolean;
  pixelRatio: number;
  quality: GraphicsQuality;
  cameraMode: CameraMode;
}

export interface MatchdaySceneProps {
  /** State pertandingan dari engine live (boleh null sebelum kick-off). */
  state: MatchState | null;
  /** Preset kualitas (bila settings tidak diisi, dibaca dari localStorage). */
  quality?: GraphicsQuality;
  /** Pengaturan grafis lengkap (mengalahkan quality bila diisi). */
  settings?: GraphicsSettings;
  stadiumName?: string;
  weather?: Weather;
  homeName?: string;
  awayName?: string;
  homeColor?: string;
  awayColor?: string;
  cameraMode?: CameraMode;
  /** Dipanggil ~2x/detik dengan statistik render. */
  onStats?: (s: SceneStats) => void;
  /** Adaptive: kualitas diturunkan/dinaikkan otomatis. */
  onQualityChange?: (q: GraphicsQuality) => void;
  /** Dipanggil saat stadion 3D gagal dimuat (mis. WebGL tidak tersedia)
   *  agar shell bisa fallback otomatis ke tampilan 2D (Gelombang 3). */
  onError?: (message: string) => void;
  className?: string;
}

declare global {
  interface Window {
    __matchdayStats?: SceneStats;
  }
}

export default function MatchdayScene({
  state,
  quality,
  settings,
  stadiumName,
  weather,
  homeName = "COACHLINE XI",
  awayName = "Tamu FC",
  homeColor = "#16a34a",
  awayColor = "#dc2626",
  cameraMode = "broadcast",
  onStats,
  onQualityChange,
  onError,
  className,
}: MatchdaySceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const didScrollIntoViewRef = useRef(false);
  const stateRef = useRef<MatchState | null>(state);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const settingsRef = useRef<GraphicsSettings>(
    settings ?? { ...loadGraphicsSettings(), ...(quality ? { quality, qualityMode: quality } : {}) },
  );
  const weatherRef = useRef<Weather>(weather ?? "clear");
  const namesRef = useRef({ homeName, awayName });
  const colorsRef = useRef({ homeColor, awayColor });
  const onStatsRef = useRef(onStats);
  const onQualityChangeRef = useRef(onQualityChange);
  const onErrorRef = useRef(onError);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [resolved, setResolved] = useState<ResolvedGraphics | null>(null);
  // Jumlah penonton yang BENAR-BENAR dirender (resolved.crowdCount tidak
  // dikali crowdFactor stadion — caption harus memakai angka ini agar
  // jujur: stadion live "Emirates Stadium" merender 1.500, bukan 2.500).
  const [actualCrowd, setActualCrowd] = useState<number | null>(null);
  // Polish-1: gulung-ke-kanvas hanya sekali per pemasangan komponen
  // (lihat efek build di bawah) — rebuild karena ganti kualitas/stadion
  // tidak boleh menggulung ulang pengguna.

  stateRef.current = state;
  cameraModeRef.current = cameraMode;
  weatherRef.current = weather ?? "clear";
  namesRef.current = { homeName, awayName };
  colorsRef.current = { homeColor, awayColor };
  onStatsRef.current = onStats;
  onQualityChangeRef.current = onQualityChange;
  onErrorRef.current = onError;
  const rawSettings: GraphicsSettings =
    settings ?? { ...loadGraphicsSettings(), ...(quality ? { quality, qualityMode: quality } : {}) };
  // AUTO: kualitas efektif dibaca dari kemampuan perangkat (tanpa restart
  // — ganti settings -> buildKey berubah -> scene dibangun ulang).
  const effectiveSettings: GraphicsSettings = getEffectiveSettings(rawSettings);
  settingsRef.current = effectiveSettings;

  // Beritahu shell bila WebGL gagal, agar shell fallback ke 2D.
  useEffect(() => {
    if (webglError) onErrorRef.current?.(webglError);
  }, [webglError]);

  // Rebuild scene bila kualitas / stadion / warna tim berubah.
  const buildKey = [
    effectiveSettings.quality,
    effectiveSettings.resolutionScale,
    effectiveSettings.shadows,
    effectiveSettings.crowdDensity,
    effectiveSettings.viewDistance,
    stadiumName ?? "",
    homeColor,
    awayColor,
  ].join("|");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mount = mountRef.current;
    if (!mount) return;
    // Polish-1 — GULUNG KE KANVAS saat tampilan 3D pertama kali dipasang.
    // Diagnosis terukur (probe 844x390, lihat VIDEO-REBUILD): kanvas
    // BUKAN strip tipis — mount 812x520 px (computed height 520px,
    // aspect 1,56), top dokumen 246, bottom 766. Yang rusak adalah
    // LANDING: halaman tetap di posisi tombol "3D Stadion" (scrollY 638)
    // sehingga viewport 390 px hanya menampilkan potongan bawah bingkai
    // (y 638..766 = 14% bawah frame: rumput dekat saja, tanpa tribun /
    // pemain). Di scrollY=0 pun hanya 28% atas frame yang terlihat
    // (tribun jauh + langit, tanpa lapangan). Kamera gantry F2 TIDAK
    // diubah: fraksi vertikal frame tidak bergantung aspek (VFOV tetap),
    // jadi kamera bukan penyebabnya — yang diperbaiki adalah posisi
    // gulung + tinggi wadah (di bawah). Gulung hanya bila kanvas belum
    // terlihat dengan baik (top di bawah nav lengket atau di bawah
    // separuh viewport); rebuild karena ganti kualitas/stadion tidak
    // menggulung ulang (ref guard; ganti tampilan 2D->3D memasang ulang
    // komponen sehingga guard reset dan gulung terjadi lagi).
    if (!didScrollIntoViewRef.current) {
      didScrollIntoViewRef.current = true;
      const rect = mount.getBoundingClientRect();
      if (rect.top < 56 || rect.top > window.innerHeight * 0.5) {
        window.scrollTo({
          top: Math.max(0, window.scrollY + rect.top - 64),
          behavior: "auto",
        });
      }
    }
    let disposed = false;
    let raf = 0;
    let renderer: import("three").WebGLRenderer | null = null;
    const adaptive = new AdaptiveGraphics(effectiveSettings.targetFps);
    const res = resolveGraphics(effectiveSettings, window.devicePixelRatio || 1);
    setResolved(res);

    const build = async () => {
      const THREE = await import("three");
      if (disposed || !mount) return;
      const stadium = getStadiumParams(stadiumName);
      const width = mount.clientWidth || 800;
      const height = mount.clientHeight || 450;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(stadium.night ? 0x0a1220 : 0x87a8c8);
      scene.fog = new THREE.Fog(
        stadium.night ? 0x0a1220 : 0x87a8c8,
        effectiveSettings.viewDistance * 0.55,
        effectiveSettings.viewDistance,
      );

      const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, effectiveSettings.viewDistance * 2);
      // Kamera siaran = GANTRY di dalam tribun dekat (broadcastCamera(),
      // coords.ts) — BUKAN (0, 34, 72) di belakang tribun. Kamera lama
      // duduk tepat di belakang + di atas tribun dekat: atap tribun
      // (kotak datar z 40–70, y ≈ h+1,8 s.d. h+5,25) memenuhi ~60%
      // bawah frame DAN menutupi garis pandang ke 60–85% lapangan dekat
      // — stadion live (h=20, atap biru muda) hanya menampilkan
      // sepotong tipis ujung jauh lapangan + "void biru". Kamera gantry
      // duduk di atas penonton tapi di bawah atap: seluruh lapangan +
      // tribun jauh terlihat di SEMUA stadion (terbukti angka di
      // VIDEO-REBUILD/verify-fix2-geometry.ts).
      const bc = broadcastCamera(stadium.standHeight, stadium.roof);
      camera.position.set(bc.x, bc.y, bc.z);

      try {
        renderer = new THREE.WebGLRenderer({ antialias: res.antialias, powerPreference: "high-performance" });
      } catch (e) {
        setWebglError(e instanceof Error ? e.message : "WebGL tidak tersedia di perangkat ini.");
        return;
      }
      const r = renderer;
      r.setPixelRatio(res.pixelRatio);
      r.setSize(width, height);
      r.shadowMap.enabled = res.shadowsEnabled;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.05;
      r.domElement.style.display = "block";
      r.domElement.style.width = "100%";
      r.domElement.style.height = "100%";
      mount.appendChild(r.domElement);

      // --- Bangun stadion dari sub-komponen ---
      const wet = weatherRef.current === "rain" || weatherRef.current === "snow";
      const pitch = buildPitch3D(THREE, { wet, segments: res.figureSegments });
      scene.add(pitch.group);

      // Tanah gelap di sekeliling stadion: celah apa pun di luar
      // lapangan/tribun menampilkan rumput gelap, bukan langit biru
      // kosong (cacat audit: "40% bidang biru kosong di bawah").
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(520, 360),
        new THREE.MeshStandardMaterial({ color: 0x0e2f1d, roughness: 1 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.15;
      ground.receiveShadow = true;
      scene.add(ground);

      const stands = buildStands(THREE, stadium);
      scene.add(stands);

      const crowd = buildCrowd(THREE, {
        count: Math.round(res.crowdCount * stadium.crowdFactor),
        seatColor: stadium.seatColor,
        homeColor: colorsRef.current.homeColor,
        awayColor: colorsRef.current.awayColor,
        standHeight: stadium.standHeight,
      });
      scene.add(crowd.group);
      setActualCrowd(crowd.count);

      const led = buildLEDBoards(THREE, { color: stadium.ledColor });
      scene.add(led);

      const flood = buildFloodlights(THREE, {
        intensity: stadium.floodlightIntensity,
        night: stadium.night,
        shadows: res.shadowsEnabled,
        shadowMapSize: res.shadowMapSize,
      });
      scene.add(flood.group);

      const weatherFx = buildWeatherFX(THREE, {
        particles: res.weatherParticles,
        initial: weatherRef.current,
      });
      scene.add(weatherFx.group);

      const jumbotron = buildJumbotron(THREE);
      const jumboWest = jumbotron.group;
      jumboWest.position.set(-(PITCH_LENGTH / 2 + 20), 0, 0);
      jumboWest.rotation.y = Math.PI / 2;
      scene.add(jumboWest);
      const jumboEast = jumbotron.group.clone();
      jumboEast.position.set(PITCH_LENGTH / 2 + 20, 0, 0);
      jumboEast.rotation.y = -Math.PI / 2;
      scene.add(jumboEast);

      const tech = buildTechnicalArea(THREE, {
        homeColor: colorsRef.current.homeColor,
        awayColor: colorsRef.current.awayColor,
        segments: res.figureSegments,
        shadowCasters: res.shadowCasters,
      });
      scene.add(tech.group);

      // --- Pemain + bola (dibuat malas dari state) ---
      const figures = new Map<string, PlayerFigure>();
      const ball = createBall(THREE);
      scene.add(ball);
      const getFigure = (id: string, team: 0 | 1, indexInTeam: number) => {
        let f = figures.get(id);
        if (!f) {
          const shirt = team === 0 ? colorsRef.current.homeColor : colorsRef.current.awayColor;
          f = createPlayerFigure(THREE, {
            shirt,
            shorts: team === 0 ? "#f8fafc" : "#1e293b",
            socks: team === 0 ? "#16a34a" : "#dc2626",
            number: indexInTeam + 1,
            segments: res.figureSegments,
            shadowCasters: res.shadowCasters,
          });
          figures.set(id, f);
          scene.add(f.group);
        }
        return f;
      };

      // --- Kamera ---
      // Vektor sementara dipakai ulang — sebelumnya updateCamera membuat
      // 2 Vector3 BARU tiap frame (GC churn 120/detik di 60 FPS).
      const camTarget = new THREE.Vector3(0, 0, 0);
      const camPos = new THREE.Vector3(bc.x, bc.y, bc.z);
      const tmpTarget = new THREE.Vector3();
      const tmpPos = new THREE.Vector3();
      const updateCamera = (dt: number, time: number) => {
        const s = stateRef.current;
        const bx = s ? worldX(s.ball.x) : 0;
        const bz = s ? worldZ(s.ball.y) : 0;
        const mode = cameraModeRef.current;
        let tx = 0;
        let ty = 0;
        let tz = 0;
        let px = 0;
        let py = bc.y;
        let pz = bc.z;
        if (mode === "broadcast") {
          // Kamera TV dari tribun utama (gantry): di dalam mangkuk
          // stadion, di atas penonton tapi di bawah atap — seluruh
          // lapangan memenuhi frame dan tribun dekat berada DI BELAKANG
          // kamera (bukan menutupi lapangan). Posisi diparametrikan dari
          // stadion (coords.broadcastCamera) agar berlaku untuk semua
          // tinggi tribun + ada/tidaknya atap. Lihat verifikasi geometri
          // di VIDEO-REBUILD/verify-fix2-geometry.ts.
          px = bx * 0.55;
          py = bc.y;
          pz = bc.z;
          tx = bx * 0.7;
          ty = 0;
          tz = 0;
        } else if (mode === "tele") {
          px = bx * 0.7;
          // Di bawah atap bila stadion beratap (teleCameraHeight) agar
          // atap tak masuk frame di stadion pendek.
          py = teleCameraHeight(stadium.standHeight, stadium.roof);
          pz = 42;
          tx = bx;
          ty = 0.5;
          tz = bz * 0.5;
        } else if (mode === "tactical") {
          px = 0;
          py = 78;
          pz = 0.5;
          tx = 0;
          ty = 0;
          tz = 0;
        } else if (mode === "follow") {
          const carrier = s?.players.find((p) => p.hasBall) ?? s?.players[0];
          const cx = carrier ? worldX(carrier.x) : bx;
          const cz = carrier ? worldZ(carrier.y) : bz;
          px = cx - 10;
          py = 7;
          pz = cz + 12;
          tx = cx;
          ty = 1;
          tz = cz;
        } else {
          // dynamic: orbit di ATAS atap tribun (dynamicCameraHeight:
          // atap maks + margin) agar tidak menembus atap saat mengorbit
          // — atap stadion h=20 mencapai 25,4 m, di atas y=24 lama.
          const a = time * 0.12;
          px = bx + Math.cos(a) * 46;
          py = dynamicCameraHeight(stadium.standHeight);
          pz = bz + Math.sin(a) * 46;
          tx = bx;
          ty = 0;
          tz = bz;
        }
        camPos.lerp(tmpPos.set(px, py, pz), Math.min(1, dt * 2.5));
        camTarget.lerp(tmpTarget.set(tx, ty, tz), Math.min(1, dt * 3));
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
      };

      let lastWeather: Weather = weatherRef.current;
      let lastJumboUpdate = 0;
      let lastStatsEmit = 0;
      // Cache jam gol terakhir: sebelumnya tiap frame membuat salinan
      // array events + reverse() (alokasi per frame). Hitung ulang hanya
      // bila daftar event berubah (panjang/id terakhir berbeda).
      let lastEventsKey = "";
      let lastGoalClock: number | null = null;
      let last = performance.now();
      let fpsEma = 60;
      let frameCount = 0;
      let fpsWindowStart = performance.now();
      let fpsWindowFrames = 0;

      const emitStats = (fps: number) => {
        const stats: SceneStats = {
          fps: Math.round(fps * 10) / 10,
          drawCalls: r.info.render.calls,
          triangles: r.info.render.triangles,
          crowdCount: crowd.count,
          shadowsEnabled: res.shadowsEnabled,
          pixelRatio: res.pixelRatio,
          quality: effectiveSettings.quality,
          cameraMode: cameraModeRef.current,
        };
        window.__matchdayStats = stats;
        mount.dataset.fps = String(stats.fps);
        mount.dataset.drawCalls = String(stats.drawCalls);
        mount.dataset.triangles = String(stats.triangles);
        mount.dataset.crowdCount = String(stats.crowdCount);
        mount.dataset.shadows = String(stats.shadowsEnabled);
        mount.dataset.quality = stats.quality;
        onStatsRef.current?.(stats);
      };

      const animate = (now: number) => {
        if (disposed) return;
        raf = requestAnimationFrame(animate);
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const time = now / 1000;

        // FPS: EMA + jendela hitung untuk probe yang stabil.
        const instFps = dt > 0 ? 1 / dt : 60;
        fpsEma = fpsEma * 0.95 + instFps * 0.05;
        frameCount++;
        fpsWindowFrames++;
        if (now - fpsWindowStart >= 1000) {
          const windowFps = (fpsWindowFrames * 1000) / (now - fpsWindowStart);
          fpsWindowStart = now;
          fpsWindowFrames = 0;
          // Adaptive: turunkan kualitas bila fps di bawah target.
          if (effectiveSettings.adaptive && onQualityChangeRef.current) {
            const next = adaptive.update(windowFps, now, effectiveSettings.quality);
            if (next) onQualityChangeRef.current(next);
          }
        }

        const s = stateRef.current;
        // Cuaca berubah -> perbarui partikel + rumput basah.
        if (weatherRef.current !== lastWeather) {
          lastWeather = weatherRef.current;
          weatherFx.setWeather(lastWeather);
          pitch.setWet(lastWeather === "rain" || lastWeather === "snow");
        }
        weatherFx.update(dt, time);

        // Pemain + bola dari state nyata.
        if (s) {
          const teamCount = [0, 0];
          const seen = new Set<string>();
          for (const p of s.players) {
            const idx = teamCount[p.team]++;
            const fig = getFigure(p.id, p.team, idx);
            fig.update(p, time);
            seen.add(p.id);
          }
          for (const [id, fig] of figures) {
            if (!seen.has(id)) {
              scene.remove(fig.group);
              figures.delete(id);
            }
          }
          ball.position.set(worldX(s.ball.x), 0.11 + Math.max(0, s.ball.z), worldZ(s.ball.y));
          ball.rotation.x += dt * (s.ball.vx || 0);
          ball.rotation.z += dt * (s.ball.vy || 0);
          // Wasit mengikuti bola dari kejauhan.
          tech.referee.position.x += (worldX(s.ball.x) - 10 - tech.referee.position.x) * Math.min(1, dt * 0.8);
          tech.referee.position.z += (worldZ(s.ball.y) + 6 - tech.referee.position.z) * Math.min(1, dt * 0.8);
          // Selebrasi penonton: 8 detik setelah gol terakhir.
          // (tanpa alokasi: scan mundur, hitung ulang hanya bila event berubah)
          const evKey = `${s.events.length}:${s.events.length ? s.events[s.events.length - 1].id : ""}`;
          if (evKey !== lastEventsKey) {
            lastEventsKey = evKey;
            lastGoalClock = null;
            for (let i = s.events.length - 1; i >= 0; i--) {
              if (s.events[i].type === "goal") {
                lastGoalClock = s.events[i].minute * 60 + s.events[i].second;
                break;
              }
            }
          }
          crowd.setExcitement(
            lastGoalClock !== null && s.clockSeconds - lastGoalClock < 8 ? 1 : 0,
          );
          crowd.update(dt, time);
          // Jumbotron: perbarui max 1x/detik.
          if (now - lastJumboUpdate > 1000) {
            lastJumboUpdate = now;
            jumbotron.update(namesRef.current.homeName, namesRef.current.awayName, s.score, s.clockSeconds);
          }
        } else {
          ball.position.set(0, 0.11, 0);
        }

        updateCamera(dt, time);
        r.render(scene, camera);

        if (now - lastStatsEmit > 500) {
          lastStatsEmit = now;
          emitStats(fpsEma);
        }
      };
      raf = requestAnimationFrame(animate);

      const onResize = () => {
        if (!mount) return;
        const w = mount.clientWidth || 800;
        const h = mount.clientHeight || 450;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        r.setSize(w, h);
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(mount);

      return () => {
        ro.disconnect();
      };
    };

    let cleanupFn: (() => void) | undefined;
    build()
      .then((fn) => {
        cleanupFn = fn;
      })
      .catch((e: unknown) => {
        if (!disposed) {
          setWebglError(
            e instanceof Error
              ? `Gagal memuat pustaka 3D: ${e.message}`
              : "Gagal memuat pustaka 3D.",
          );
        }
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanupFn?.();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentElement === mount) {
          mount.removeChild(renderer.domElement);
        }
      }
      if (typeof window !== "undefined") delete window.__matchdayStats;
    };
    // Rebuild hanya saat buildKey berubah — state/kamera dibaca via ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildKey]);

  return (
    <div className={className}>
      <div
        ref={mountRef}
        data-testid="matchday-scene"
        // Polish-1 — TINGGI WADAH dibatasi tinggi viewport: di viewport
        // pendek (844x390) wadah 520 px lebih tinggi dari layar, jadi
        // bingkai siaran TIDAK PERNAH terlihat utuh sekaligus (hanya
        // 335 px teratas di bawah nav lengket — garis sentuh dekat +
        // pemain dekat terpotong). min(520px, 100dvh-150px) membuat
        // seluruh bingkai muat di layar pendek (390 -> 240 px: tribun +
        // lapangan + pemain sekaligus) dan TIDAK mengubah apa pun di
        // 1280x720 (min(520, 570) = 520) maupun 1920x1080 (520).
        // min-h 180 px menjaga kanvas tidak ambruk di viewport
        // super-pendek. Kamera tidak diubah: dengan wadah ini seluruh
        // frame terlihat, jadi framing gantry F2 sudah benar.
        className="relative h-[min(420px,calc(100dvh-150px))] min-h-[180px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0a1220] md:h-[min(520px,calc(100dvh-150px))]"
        role="img"
        aria-label="Stadion 3D — pertandingan"
      >
        {webglError && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="font-semibold text-zinc-200">Stadion 3D tidak bisa dimuat</p>
            <p className="text-sm text-zinc-400">{webglError}</p>
            <p className="text-xs text-zinc-500">Perangkat ini tidak mendukung WebGL. Pertandingan tetap bisa diikuti lewat tampilan 2D di halaman match.</p>
          </div>
        )}
        {!webglError && !resolved && (
          <div className="flex h-full items-center justify-center text-sm text-zinc-400">
            Memuat stadion 3D…
          </div>
        )}
      </div>
      {actualCrowd !== null && (
        <p className="mt-2 text-center text-xs text-zinc-500" data-testid="matchday-scene-meta">
          {stadiumName ?? "Stadion Utama"} · {actualCrowd.toLocaleString("id-ID")} penonton
        </p>
      )}
    </div>
  );
}
