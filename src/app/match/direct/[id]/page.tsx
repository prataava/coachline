// COACHLINE — Direct Play: pertandingan 11v11 yang dimainkan langsung.
//
// Memuat konfigurasi dari match-store (PLAYCENTER), membuat pertandingan
// lewat createLiveMatch(mode: "direct", timeScale: 1), lalu loop
// real-time requestAnimationFrame + liveStep(dt nyata). Semua input
// (keyboard remappable, gamepad, joystick virtual) diterjemahkan menjadi
// DirectInput FISIK via applyDirectInput/liveStep tiap tick — bukan
// animasi. Hasil full-time tersimpan SEKALI via match-store (idempotent).
//
// Batasan jujur (engine v1, lihat src/lib/engine/live/README.md):
// - Engine tidak mengenal long-pass khusus / power tembakan / arah
//   tembakan: pass/through/cross/shoot dieksekusi dari atribut pemain.
// - Skill = burst kecepatan (belum dikaitkan ke Flair/Dribbling).
// - Heading & interception otomatis oleh engine saat bola udara/dekat
//   lintasan. GK bisa dikontrol lewat SWITCH (engine mengizinkannya).
// - Kamera 2D di sini mengatur skala/fokus; tampilan Stadion 3D
//   (MatchdayScene + MatchdayOverlay) tersedia lewat toggle tampilan
//   (Gelombang 3, INTEGRASI-B) — default tetap 2D.
// - Filosofi lawan (AI) diterapkan saat createLiveMatch + adaptasi
//   in-match via applyOpponentCommand (Gelombang 3, INTEGRASI-B).
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import { loadMatchSquads } from "@/lib/play/match-squads";
import type { Player } from "@/lib/data/types";
import {
  applyOpponentCommand,
  createLiveMatch,
  getState,
  liveStep,
} from "@/lib/engine/live";
import {
  describeOpponentCommands,
  opponentBenchFromMatch,
  opponentTactics,
  runOpponentAdaptation,
} from "@/lib/play/opponent-ai";
import type { OpponentAi } from "@/lib/play/opponent-ai";
import {
  loadMatchView,
  saveMatchView,
  type MatchView,
} from "@/lib/play/match-view";
// Stadion 3D dimuat malas (three.js hanya diunduh saat mode 3D dipilih).
const MatchdayScene = dynamic(
  () => import("@/components/matchday/StadiumScene"),
  {
    ssr: false,
    loading: () => (
      <p className="flex h-[420px] items-center justify-center rounded-2xl border border-night-600 bg-night-800 text-sm text-zinc-400">
        Memuat stadion 3D…
      </p>
    ),
  },
);
const MatchdayOverlay = dynamic(
  () => import("@/components/matchday/MatchdayOverlay"),
  { ssr: false },
);
import { CAMERA_MODES as MATCHDAY_CAMERA_MODES } from "@/components/matchday/StadiumScene";
import type { CameraMode as MatchdayCameraMode } from "@/components/matchday/StadiumScene";
import MatchdayStatsPanel from "@/components/matchday/MatchdayStatsPanel";
import ShootoutPanel from "@/components/matchday/ShootoutPanel";
import { MatchHud } from "@/components/matchday/MatchHud";
import { GameSelect } from "@/components/game/ui-kit";
import { clubColours } from "@/lib/game/club-colours";
import type {
  DirectInput,
  LiveMatch,
  MatchConfig as EngineMatchConfig,
  MatchState,
} from "@/lib/engine/live/types";
import { defaultTactics } from "@/lib/engine/live/types";
import {
  loadMatchConfig,
  saveMatchResult,
  activeCareerId,
} from "@/lib/play/match-store";
import {
  difficultyLabel,
  formatClock,
  weatherLabel,
} from "@/app/play/types";
import {
  formatDurationMinutes,
  formatFixture,
  joinWithSeparator,
} from "@/lib/game/format";
import type { MatchConfig } from "@/app/play/types";
import DirectPitchCanvas from "@/components/direct/DirectPitchCanvas";
import VirtualControls from "@/components/direct/VirtualControls";
import {
  actionForCode,
  isHoldAction,
  keyLabel,
  loadKeyMap,
  CONTROL_ACTIONS,
  type ControlActionId,
  type KeyMap,
} from "@/lib/direct/controls";
import {
  CAMERA_MODES,
  loadCameraSettings,
  saveCameraSettings,
  type CameraMode,
  type CameraSettings,
} from "@/lib/direct/camera";
import {
  buildDirectInput,
  deriveControlledPlayer,
  isHomeAttacking,
  nextSwitchTarget,
  type VirtualActionId,
} from "@/lib/direct/input";
import { pollGamepad } from "@/lib/direct/gamepad";

const PHASE_LABELS: Record<string, string> = {
  prematch: "Pra-pertandingan",
  playing: "Berlangsung",
  paused: "Jeda",
  halftime: "Istirahat babak",
  fulltime: "Full-time",
  extratime: "Perpanjangan waktu",
  penalties: "Adu penalti",
  ended: "Selesai",
};

const SPEEDS = [1, 2, 4, 8] as const;
type Speed = (typeof SPEEDS)[number];

export default function DirectMatchPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const matchId = params.id;

  const [config, setConfig] = useState<MatchConfig | null>(null);
  const [configMissing, setConfigMissing] = useState(false);
  const [liveState, setLiveState] = useState<MatchState | null>(null);
  const [matchReady, setMatchReady] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  // Konfirmasi keluar dua langkah (in-app): window.confirm tidak dapat
  // diandalkan — bisa mengembalikan false tanpa aksi user (auto-dismiss,
  // iframe tanpa allow-modals, dialog berulang) sehingga tombol Keluar
  // terlihat mati total.
  const [confirmExit, setConfirmExit] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [resultSaved, setResultSaved] = useState(false);
  // Kontrak dengan agen B2 (sama seperti layar laga Coach Mode):
  // dibuka dari Career Hub dengan `?return=hub` — tombol kembali di
  // layar hasil mengarah ke hub.
  const [returnToHub, setReturnToHub] = useState(false);
  const [hubShell, setHubShell] = useState(false);
  const [controlledId, setControlledId] = useState<string | null>(null);
  const [numbers, setNumbers] = useState<Map<string, number | null>>(
    new Map(),
  );
  const [keyMap, setKeyMap] = useState<KeyMap>(() => loadKeyMap());
  const [camera, setCamera] = useState<CameraSettings>(() =>
    loadCameraSettings(),
  );
  const [gamepadName, setGamepadName] = useState<string | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [showTouch, setShowTouch] = useState(false);

  // --- Integrasi AI lawan + stadion 3D (Gelombang 3, INTEGRASI-B) ---
  const [view, setView] = useState<MatchView>(() => loadMatchView());
  const [view3dError, setView3dError] = useState<string | null>(null);
  const [cameraMode, setCameraMode] = useState<MatchdayCameraMode>("broadcast");
  const [squads, setSquads] = useState<{
    home: Player[];
    away: Player[];
  } | null>(null);
  const [adaptationChip, setAdaptationChip] = useState<{
    key: string;
    minute: number;
    text: string;
  } | null>(null);
  const [lineupNames, setLineupNames] = useState<{
    home: string[];
    away: string[];
  }>({ home: [], away: [] });
  const viewRef = useRef(view);
  viewRef.current = view;
  const opponentAiRef = useRef<OpponentAi | null>(null);
  const overallByIdRef = useRef(new Map<string, number>());
  const replayHistoryRef = useRef<MatchState[]>([]);
  const opponent = useMemo(
    () => (config ? opponentTactics(config.away.clubId) : null),
    [config],
  );
  // Kontrak B2: baca `return`/`shell` dari URL. Dibaca dari
  // window.location (bukan useSearchParams) supaya tidak butuh Suspense
  // boundary saat prerender.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setReturnToHub(q.get("return") === "hub");
    setHubShell(q.get("shell") === "1");
  }, []);

  useEffect(() => {
    if (!opponent || opponentAiRef.current) return;
    opponentAiRef.current = {
      philosophy: opponent.philosophy,
      source: opponent.source,
      fallback: opponent.fallback,
      lastAdaptationMinute: 0,
      seenEventCount: 0,
      halftimeAdapted: false,
    };
  }, [opponent]);

  const runAdaptation = useCallback(
    (st: MatchState) => {
      const ai = opponentAiRef.current;
      const m = matchRef.current;
      if (!ai || !m || !config) return st;
      const { commands } = runOpponentAdaptation({
        match: m,
        state: st,
        ai,
        difficulty: config.difficulty,
        ourFormation: config.home.formation,
        bench: opponentBenchFromMatch(m, overallByIdRef.current),
        applyCommand: (mm, cmd) => applyOpponentCommand(mm, cmd),
      });
      if (commands.length > 0) {
        setAdaptationChip({
          key: `${st.clockSeconds}-${Date.now()}`,
          minute: Math.floor(st.clockSeconds / 60),
          text: describeOpponentCommands(commands),
        });
        return getState(m);
      }
      return st;
    },
    [config],
  );

  // Chip adaptasi lawan hilang sendiri setelah 10 detik nyata.
  useEffect(() => {
    if (!adaptationChip) return;
    const t = window.setTimeout(() => setAdaptationChip(null), 10_000);
    return () => window.clearTimeout(t);
  }, [adaptationChip]);

  const handleViewChange = useCallback((v: MatchView) => {
    setView(v);
    saveMatchView(v);
    if (v === "3d") setView3dError(null);
    // Batch B4: pindah ke 2D — kosongkan riwayat replay 3D supaya tombol
    // replay tidak memutar rekaman 3D lama yang membeku.
    if (v === "2d") replayHistoryRef.current = [];
  }, []);

  // Stadion 3D gagal (WebGL tidak tersedia): kembali otomatis ke 2D.
  const handle3dError = useCallback((msg: string) => {
    setView3dError(msg);
    setView("2d");
    saveMatchView("2d");
    // Batch B4: WebGL gagal → paksa 2D, riwayat 3D dibuang (lihat atas).
    replayHistoryRef.current = [];
  }, []);

  const matchRef = useRef<LiveMatch | null>(null);
  const stateRef = useRef<MatchState | null>(null);
  const savedRef = useRef(false);
  const keysRef = useRef<Set<ControlActionId>>(new Set());
  const edgeRef = useRef<Set<ControlActionId>>(new Set());
  const joyRef = useRef({ x: 0, y: 0 });
  const pressRef = useRef(false);
  const keyMapRef = useRef<KeyMap>(keyMap);
  const controlledIdRef = useRef<string | null>(null);
  const gamepadNameRef = useRef<string | null>(null);

  useEffect(() => {
    keyMapRef.current = keyMap;
  }, [keyMap]);

  // Deteksi perangkat sentuh (Android landscape → kontrol virtual).
  useEffect(() => {
    const touch =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    setIsTouch(touch);
    setShowTouch(touch);
  }, []);

  // Muat konfigurasi dari match-store.
  useEffect(() => {
    const cfg = loadMatchConfig(matchId);
    if (!cfg) {
      setConfigMissing(true);
      return;
    }
    setConfig(cfg);
  }, [matchId]);

  // Muat skuad nyata (untuk atribut engine + nomor punggung kanvas).
  // INTEGRATE-B: via loadMatchSquads — pemain eksplisit di config
  // (Legends / draft) dipakai apa adanya; bila tidak ada, per klub.
  useEffect(() => {
    if (!config) return;
    (async () => {
      try {
        const { home: homeSquad, away: awaySquad } =
          await loadMatchSquads(config);
        setSquads({ home: homeSquad, away: awaySquad });
        const nums = new Map<string, number | null>();
        for (const p of [...homeSquad, ...awaySquad]) nums.set(p.id, p.number);
        setNumbers(nums);
        for (const p of [...homeSquad, ...awaySquad]) {
          overallByIdRef.current.set(p.id, p.overall);
        }
        const namesOf = (squad: Player[], ids: string[]) => {
          const byId = new Map(squad.map((p) => [p.id, p]));
          return ids
            .map((id) => byId.get(id)?.name)
            .filter((n): n is string => n !== undefined);
        };
        setLineupNames({
          home: namesOf(homeSquad, config.home.lineup),
          away: namesOf(awaySquad, config.away.lineup),
        });
        const pick = (squad: Player[], ids: string[]): Player[] => {
          const byId = new Map(squad.map((p) => [p.id, p]));
          return ids
            .map((id) => byId.get(id))
            .filter((p): p is Player => p !== undefined);
        };
        // Taktik away = filosofi lawan (getPhilosophy), BUKAN default
        // generik; formasi away ikut filosofi agar slot awal konsisten.
        const awayFormation =
          opponent?.tactics.formation ?? config.away.formation;
        const engineConfig: EngineMatchConfig = {
          home: {
            ...config.home,
            players: pick(homeSquad, [
              ...config.home.lineup,
              ...config.home.bench,
            ]),
          },
          away: {
            ...config.away,
            formation: awayFormation,
            players: pick(awaySquad, [
              ...config.away.lineup,
              ...config.away.bench,
            ]),
          },
          tactics: config.tactics ?? defaultTactics(config.home.formation),
          awayTactics: opponent
            ? { ...opponent.tactics }
            : (config.awayTactics ?? defaultTactics(config.away.formation)),
          difficulty: config.difficulty,
          durationMinutes: config.durationMinutes,
          stadium: config.stadium,
          weather: config.weather,
          seed: config.seed,
          mode: "direct",
          // Real-time: 1 detik nyata = 1 detik pertandingan.
          timeScale: 1,
        };
        matchRef.current = createLiveMatch(engineConfig);
        const s = getState(matchRef.current);
        stateRef.current = s;
        setLiveState(s);
        controlledIdRef.current = deriveControlledPlayer(s, null);
        setControlledId(controlledIdRef.current);
        setMatchReady(true);
      } catch (err) {
        console.error("Gagal membuat pertandingan Direct Play:", err);
        setMatchError(
          "Match engine gagal membuat pertandingan ini. Coba buat Quick Match baru.",
        );
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  // --- Keyboard (remappable) ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Escape") {
        setPaused((p) => !p);
        return;
      }
      const action = actionForCode(keyMapRef.current, e.code);
      if (!action) return;
      if (
        e.code === "Tab" ||
        e.code === "Space" ||
        e.code.startsWith("Arrow")
      ) {
        e.preventDefault();
      }
      if (isHoldAction(action)) {
        keysRef.current.add(action);
      } else if (!e.repeat) {
        edgeRef.current.add(action);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const action = actionForCode(keyMapRef.current, e.code);
      if (action && isHoldAction(action)) keysRef.current.delete(action);
    };
    const onBlur = () => {
      keysRef.current.clear();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // --- Gamepad: status koneksi ---
  useEffect(() => {
    const onConnect = (e: GamepadEvent) => {
      gamepadNameRef.current = e.gamepad.id;
      setGamepadName(e.gamepad.id);
    };
    const onDisconnect = () => {
      gamepadNameRef.current = null;
      setGamepadName(null);
    };
    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);
    return () => {
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
    };
  }, []);

  // --- Loop real-time: rAF + liveStep(dt nyata) + DirectInput tiap tick ---
  useEffect(() => {
    if (!matchRef.current || !matchReady || paused) return;
    let raf = 0;
    let last = performance.now();
    let stopped = false;
    const tick = (now: number) => {
      if (stopped) return;
      const dtMs = Math.min(100, now - last);
      last = now;
      const m = matchRef.current;
      const prev = stateRef.current;
      if (prev && (prev.phase === "fulltime" || prev.phase === "ended")) {
        // LOOP-STOP (defense-in-depth, Des 2026): laga selesai —
        // hentikan rAF supaya tidak ada lagi tick pasca-laga yang
        // memanggil liveStep / mengubah skor final. Menangkap juga
        // kasus effect jalan ulang sesudah full-time (mis. jeda
        // dibuka-tutup). Adu penalti (phase "penalties") TIDAK
        // dihentikan; jeda tidak tersentuh (guard `paused` di effect).
        stopped = true;
        return;
      }
      if (m && prev) {
        // 1. Kumpulkan input dari semua sumber.
        const keys = keysRef.current;
        let mx = 0;
        let my = 0;
        if (keys.has("moveLeft")) mx -= 1;
        if (keys.has("moveRight")) mx += 1;
        if (keys.has("moveUp")) my -= 1;
        if (keys.has("moveDown")) my += 1;
        mx += joyRef.current.x;
        my += joyRef.current.y;
        const pad = pollGamepad();
        if (pad && pad.connected) {
          if (gamepadNameRef.current !== pad.name) {
            gamepadNameRef.current = pad.name;
            setGamepadName(pad.name);
          }
          mx += pad.moveX;
          my += pad.moveY;
        }
        const attacking = isHomeAttacking(prev);
        let sprint =
          keys.has("sprint") ||
          (pad?.sprint ?? false) ||
          Math.hypot(joyRef.current.x, joyRef.current.y) > 0.92;
        // PRESS (tombol bertahan): kejar pembawa bola lawan.
        if (pressRef.current && !attacking) {
          const carrier = prev.players.find(
            (p) => p.id === prev.ball.ownerId,
          );
          const me = prev.players.find(
            (p) => p.id === controlledIdRef.current,
          );
          if (carrier && me) {
            const dx = carrier.x - me.x;
            const dy = carrier.y - me.y;
            const d = Math.hypot(dx, dy) || 1;
            mx = dx / d;
            my = dy / d;
            sprint = true;
          }
        } else if (pressRef.current) {
          sprint = true;
        }
        const edges = new Set(edgeRef.current);
        if (pad) {
          for (const a of pad.edges) {
            if (a === "pause") {
              setPaused((p) => !p);
            } else {
              edges.add(a);
            }
          }
        }
        // SWITCH: samakan pilihan UI dengan engine (rekan terdekat bola).
        if (edges.has("switch")) {
          const target = nextSwitchTarget(prev, controlledIdRef.current);
          if (target) {
            controlledIdRef.current = target;
            setControlledId(target);
          }
        }
        const input: DirectInput = buildDirectInput({
          moveX: mx,
          moveY: my,
          sprint,
          edges,
        });
        edgeRef.current.clear();
        // 2. Step engine (dt nyata × kecepatan) + baca state.
        try {
          liveStep(m, dtMs * speed, { direct: input });
          let s = runAdaptation(getState(m));
          if (viewRef.current === "3d") {
            replayHistoryRef.current = [
              ...replayHistoryRef.current.slice(-99),
              s,
            ];
          }
          stateRef.current = s;
          setLiveState(s);
          const cid = deriveControlledPlayer(s, controlledIdRef.current);
          if (cid !== controlledIdRef.current) {
            controlledIdRef.current = cid;
            setControlledId(cid);
          }
          if (s.phase === "fulltime" || s.phase === "ended") {
            // Laga baru saja selesai pada tick ini: state final sudah
            // tersimpan di atas (save effect terpicu liveState) —
            // jangan jadwalkan frame berikutnya.
            stopped = true;
            return;
          }
        } catch (err) {
          console.error("liveStep gagal:", err);
          setMatchError("Match engine berhenti karena error. Muat ulang halaman untuk mencoba lagi.");
          stopped = true;
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, [matchReady, paused, speed, runAdaptation]);

  // Simpan hasil sekali saat full-time / ended (idempotent per matchId).
  useEffect(() => {
    if (
      !liveState ||
      !config ||
      savedRef.current ||
      (liveState.phase !== "fulltime" && liveState.phase !== "ended")
    ) {
      return;
    }
    savedRef.current = true;
    saveMatchResult({
      matchId,
      source: config.source,
      // Scope karier (perbaikan soft-lock lintas slot): lihat
      // src/app/match/[id]/page.tsx — stempel yang sama.
      careerId:
        config.source === "career" ? activeCareerId() ?? undefined : undefined,
      fixtureId: config.fixtureId,
      homeName: config.home.name,
      awayName: config.away.name,
      score: liveState.score,
      difficulty: config.difficulty,
      durationMinutes: config.durationMinutes,
      stadium: config.stadium,
      weather: config.weather,
      mode: "direct",
      engine: "live",
      playedAt: new Date().toISOString(),
      // Batch B4: simpan MatchState final + skor penalti terpisah
      // (seperti match shell coach mode) agar Watch Match bisa memakai
      // detail tersimpan dan riwayat menampilkan "1-1 (pen. 4-3)".
      detail: {
        matchId,
        source: "stored",
        state: liveState,
        capturedAt: new Date().toISOString(),
        ...(liveState.shootout
          ? {
              shootout: {
                score: liveState.shootout.score,
                kicks: liveState.shootout.kicks,
              },
            }
          : {}),
      },
    });
    setResultSaved(true);
  }, [liveState, config, matchId]);

  const activePlayer = liveState
    ? (liveState.players.find((p) => p.id === controlledId) ?? null)
    : null;
  const attacking = liveState ? isHomeAttacking(liveState) : true;

  // Pemain DB asli per ID (untuk rating live di panel statistik).
  const playersById = useMemo(() => {
    const m = new Map<string, Player>();
    if (!squads) return m;
    for (const p of [...squads.home, ...squads.away]) m.set(p.id, p);
    return m;
  }, [squads]);
  const score: [number, number] = liveState?.score ?? [0, 0];
  const clock = liveState ? formatClock(liveState.clockSeconds) : "00:00";
  const phase = liveState?.phase ?? "prematch";
  const isFinished = phase === "fulltime" || phase === "ended";
  // Arah serang home: +x di babak 1, -x di babak 2 (durasi = 2 babak).
  const attackDir: 1 | -1 =
    liveState && liveState.clockSeconds >= (config?.durationMinutes ?? 90) * 30
      ? -1
      : 1;

  function handleVirtualAction(action: VirtualActionId, active: boolean) {
    if (action === "press") {
      pressRef.current = active;
      return;
    }
    if (action === "sprint") {
      if (active) keysRef.current.add("sprint");
      else keysRef.current.delete("sprint");
      return;
    }
    if (active) edgeRef.current.add(action);
  }

  // Keluar dua langkah (in-app): klik pertama meminta konfirmasi
  // (tombol berubah jadi "Yakin keluar?"), klik kedua navigasi ke /play.
  function handleExit() {
    if (liveState && !isFinished && !confirmExit) {
      setConfirmExit(true);
      return;
    }
    router.push("/play");
  }

  function updateCamera(patch: Partial<CameraSettings>) {
    setCamera((c) => {
      const next = { ...c, ...patch };
      saveCameraSettings(next);
      return next;
    });
  }

  if (configMissing) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-black">Pertandingan tidak ditemukan</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Konfigurasi pertandingan {matchId} tidak tersimpan di perangkat ini.
        </p>
        <Link
          href="/play/quick"
          className="mt-4 inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Buat Quick Match baru →
        </Link>
      </main>
    );
  }

  if (!config) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <p className="text-zinc-400">Memuat pertandingan…</p>
      </main>
    );
  }

  return (
    <main
      className="mx-auto w-full max-w-[1560px] px-4 py-4"
      data-testid="direct-match-root"
      data-active-id={controlledId ?? ""}
      data-active-x={activePlayer ? activePlayer.x.toFixed(1) : ""}
      data-active-y={activePlayer ? activePlayer.y.toFixed(1) : ""}
      data-ball-owner={liveState?.ball.ownerId ?? ""}
      data-ball-x={liveState ? liveState.ball.x.toFixed(1) : ""}
      data-ball-y={liveState ? liveState.ball.y.toFixed(1) : ""}
      data-attacking={attacking ? "true" : "false"}
      data-shots={liveState ? liveState.stats.shots[0] : 0}
      data-sot={liveState ? liveState.stats.shotsOnTarget[0] : 0}
      data-score-home={score[0]}
      data-score-away={score[1]}
      data-phase={phase}
      data-clock-seconds={liveState ? Math.floor(liveState.clockSeconds) : 0}
    >
      {/* HUD siaran: crest + nama, skor besar, jam + fase */}
      <MatchHud
        homeName={config.home.name}
        awayName={config.away.name}
        score={score}
        clock={clock}
        phaseLabel={`${PHASE_LABELS[phase] ?? phase}${isFinished && resultSaved ? " · Hasil tersimpan" : ""}`}
        meta={joinWithSeparator(
          " · ",
          config.stadium,
          weatherLabel(config.weather),
          difficultyLabel(config.difficulty),
          formatDurationMinutes(config.durationMinutes),
          "Direct Play",
          "Kesulitan memengaruhi reaksi & keputusan AI, bukan boost statistik",
        )}
        homeTag="Kandang · kamu"
        awayTag="Tandang"
        scoreTestId="direct-score"
        clockTestId="direct-clock"
      >
        {opponent && (
          <p
            className="mt-1 text-center text-xs text-zinc-500"
            data-testid="opponent-philosophy"
          >
            Lawan: {opponent.philosophy.name} (
            {opponent.source === "riset" ? "riset" : "estimasi game"})
            {opponent.fallback
              ? " · klub belum dipetakan — filosofi diperkirakan dari reputasi"
              : ""}
          </p>
        )}
        {config.mode !== "direct" && (
          <p className="mt-2 text-center text-xs text-amber-300">
            Konfigurasi ini dibuat sebagai Coach Mode — rute ini memainkannya
            sebagai Direct Play.
          </p>
        )}
      </MatchHud>

      {/* Lawan mengubah pendekatan (adaptasi AI) */}
      {adaptationChip && (
        <div
          className="mt-4 rounded-2xl border border-amber-500/50 bg-amber-900/20 p-3 text-sm"
          data-testid="opponent-adaptation-chip"
        >
          <span className="font-bold text-amber-200">
            Lawan mengubah pendekatan
          </span>{" "}
          <span className="text-amber-100/80">
            (menit {adaptationChip.minute}′): {adaptationChip.text}
          </span>
        </div>
      )}

      {/* Stadion 3D gagal dimuat: kembali ke 2D */}
      {view3dError && (
        <div
          className="mt-4 rounded-2xl border border-amber-500/50 bg-amber-900/20 p-3 text-sm"
          data-testid="view-3d-error"
        >
          <span className="font-bold text-amber-200">
            Stadion 3D tidak tersedia di perangkat ini
          </span>{" "}
          <span className="text-amber-100/80">
            — kembali ke tampilan 2D. Pertandingan tetap berjalan normal.
          </span>
        </div>
      )}

      {matchError && (
        <div className="mt-4 rounded-2xl border border-red-500/50 bg-red-900/20 p-4">
          <p className="font-bold text-red-200">{matchError}</p>
        </div>
      )}

      {/* Pemain aktif + stamina */}
      <div className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-night-600 bg-night-800 px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs text-zinc-400">Pemain yang kamu kontrol</p>
          <p
            className="truncate text-base font-black"
            data-testid="direct-active-player"
          >
            {activePlayer
              ? `${activePlayer.name} · ${activePlayer.position}`
              : "—"}
          </p>
          <p className="text-xs text-zinc-400" data-testid="direct-mode-label">
            {attacking ? "Menyerang — kuasai bola" : "Bertahan — rebut bola"}
          </p>
        </div>
        <div className="min-w-40 flex-1">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Stamina</span>
            <span data-testid="direct-stamina">
              {activePlayer ? Math.round(activePlayer.stamina) : "—"}
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-night-700">
            <div
              className={`h-full rounded-full ${
                (activePlayer?.stamina ?? 100) < 30
                  ? "bg-red-500"
                  : "bg-pitch-500"
              }`}
              style={{ width: `${activePlayer?.stamina ?? 100}%` }}
            />
          </div>
        </div>
        <p className="text-xs text-zinc-400" data-testid="gamepad-status">
          {gamepadName
            ? `Controller terhubung: ${gamepadName}`
            : "Tidak ada controller — hubungkan controller Bluetooth lalu tekan tombol apa pun."}
        </p>
      </div>

      {/* Lapangan full-width + panel statistik live di samping (bentuk FM) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_370px]">
        <div className="min-w-0">
          <div className="relative">
            {view === "3d" ? (
              <MatchdayScene
                state={liveState}
                stadiumName={config.stadium}
                weather={config.weather}
                homeName={config.home.name}
                awayName={config.away.name}
                homeColor={clubColours(config.home.name).primary}
                awayColor={clubColours(config.away.name).primary}
                cameraMode={cameraMode}
                onError={handle3dError}
              />
            ) : (
              <DirectPitchCanvas
                state={liveState}
                controlledId={controlledId}
                numbers={numbers}
                camera={camera}
                attackDir={attackDir}
                homeName={config.home.name}
                awayName={config.away.name}
              />
            )}
            <MatchdayOverlay
              asPitchOverlay
              state={liveState}
              homeName={config.home.name}
              awayName={config.away.name}
              homeColor={clubColours(config.home.name).primary}
              awayColor={clubColours(config.away.name).primary}
              homeLineup={lineupNames.home}
              awayLineup={lineupNames.away}
              replayHistory={replayHistoryRef.current}
            />
          </div>

          {/* Adu penalti (Batch B4): panel dalam alur normal — di bawah
              lapangan, di atas kontrol; tidak menutupi tombol Keluar. */}
          {liveState?.phase === "penalties" && (
            <ShootoutPanel
              state={liveState}
              homeName={config.home.name}
              awayName={config.away.name}
            />
          )}
        </div>
        <aside className="min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:pr-1">
          <MatchdayStatsPanel
            state={liveState}
            homeName={config.home.name}
            awayName={config.away.name}
            homeColor={clubColours(config.home.name).primary}
            awayColor={clubColours(config.away.name).primary}
            playersById={playersById}
            lineupIds={{ home: config.home.lineup, away: config.away.lineup }}
          />
        </aside>
      </div>

      {/* Kontrol pertandingan */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          disabled={!matchReady || isFinished}
          className="rounded-xl bg-night-700 px-5 py-2.5 text-sm font-semibold disabled:opacity-40"
          data-testid="direct-pause"
        >
          {paused ? "▶ Lanjutkan" : "⏸ Pause"}
        </button>
        <div
          className="flex rounded-xl border border-night-600"
          role="group"
          aria-label="Kecepatan pertandingan"
        >
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              disabled={!matchReady || isFinished}
              aria-pressed={speed === s}
              className={`px-4 py-2.5 text-sm font-semibold first:rounded-l-xl last:rounded-r-xl disabled:opacity-40 ${
                speed === s ? "bg-pitch-600 text-white" : "bg-night-800"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
        <span className="text-xs text-zinc-500">
          1x = waktu nyata (Esc = pause)
        </span>
        <div
          className="flex rounded-xl border border-night-600"
          role="group"
          aria-label="Tampilan pertandingan"
        >
          <button
            type="button"
            onClick={() => handleViewChange("2d")}
            aria-pressed={view === "2d"}
            data-testid="view-2d"
            className={`px-4 py-2.5 text-sm font-semibold first:rounded-l-xl disabled:opacity-40 ${
              view === "2d" ? "bg-pitch-600 text-white" : "bg-night-800"
            }`}
          >
            2D
          </button>
          <button
            type="button"
            onClick={() => handleViewChange("3d")}
            aria-pressed={view === "3d"}
            data-testid="view-3d"
            className={`px-4 py-2.5 text-sm font-semibold last:rounded-r-xl disabled:opacity-40 ${
              view === "3d" ? "bg-pitch-600 text-white" : "bg-night-800"
            }`}
          >
            3D Stadion
          </button>
        </div>
        {view === "3d" && (
          <div className="w-48">
            <GameSelect
              label="Kamera 3D"
              options={MATCHDAY_CAMERA_MODES.map((m) => ({
                value: m.id,
                label: m.label,
              }))}
              value={cameraMode}
              onChange={(v) => setCameraMode(v as MatchdayCameraMode)}
              testId="matchday-camera"
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowTouch((v) => !v)}
          className="rounded-xl bg-night-700 px-4 py-2.5 text-sm font-semibold"
          aria-pressed={showTouch}
        >
          {showTouch ? "Sembunyikan kontrol sentuh" : "Tampilkan kontrol sentuh"}
        </button>
        <Link
          href="/play/controls"
          className="rounded-xl bg-night-700 px-4 py-2.5 text-sm font-semibold"
        >
          ⚙ Pengaturan kontrol
        </Link>
        <button
          type="button"
          onClick={handleExit}
          className={`ml-auto rounded-xl px-5 py-2.5 text-sm font-semibold text-red-100 ${confirmExit && !isFinished ? "bg-red-700 hover:bg-red-600" : "bg-red-900/60 hover:bg-red-900"}`}
        >
          {confirmExit && !isFinished ? "Yakin keluar?" : "Keluar"}
        </button>
      </div>

      {/* Kamera 2D — kontrol game (bukan kontrol browser bawaan) */}
      <div className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-4">
        <h2 className="font-bold">Kamera</h2>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <div className="w-52">
            <GameSelect
              label="Mode"
              options={CAMERA_MODES.map((m) => ({
                value: m.id,
                label: m.label,
              }))}
              value={camera.mode}
              onChange={(v) => updateCamera({ mode: v as CameraMode })}
              testId="direct-camera-mode"
            />
          </div>
          <div className="w-40">
            <GameSelect
              label="Zoom (mode Custom)"
              options={[
                { value: "0.8", label: "0,8x" },
                { value: "1", label: "1x" },
                { value: "1.5", label: "1,5x" },
                { value: "2", label: "2x" },
                { value: "2.5", label: "2,5x" },
                { value: "3", label: "3x" },
              ]}
              value={String(camera.zoom)}
              onChange={(v) => updateCamera({ zoom: Number(v) })}
              disabled={camera.mode !== "custom"}
              testId="direct-camera-zoom"
            />
          </div>
          <div className="w-52">
            <GameSelect
              label="Sensitivitas"
              options={[
                { value: "0.25", label: "Rendah (25%)" },
                { value: "0.5", label: "Sedang (50%)" },
                { value: "0.75", label: "Tinggi (75%)" },
                { value: "1", label: "Sangat tinggi (100%)" },
              ]}
              value={String(camera.sensitivity)}
              onChange={(v) => updateCamera({ sensitivity: Number(v) })}
              testId="direct-camera-sensitivity"
            />
          </div>
          <p className="text-xs text-zinc-400">
            {CAMERA_MODES.find((m) => m.id === camera.mode)?.description}
          </p>
        </div>
      </div>

      {/* Hasil akhir */}
      {isFinished && (
        <div className="mt-4 rounded-2xl border border-pitch-500 bg-pitch-600/10 p-4">
          <p className="font-bold">
            Pertandingan selesai: {formatFixture(config.home.name, config.away.name)}{" "}
            {score[0]} – {score[1]}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            {resultSaved
              ? "Hasil sudah tersimpan dan tidak bisa dimainkan ulang."
              : "Hasil sedang disimpan…"}
          </p>
          {resultSaved && (
            <p className="mt-1 text-sm text-zinc-300">
              Hasil tercatat di riwayat pertandingan.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {returnToHub && (
              <Link
                href={hubShell ? "/game/career/hub?shell=1" : "/game/career/hub"}
                className="inline-block rounded-xl bg-pitch-600 px-5 py-2.5 text-sm font-semibold text-white"
              >
                Kembali ke Career Hub →
              </Link>
            )}
            <Link
              href="/play"
              className={`inline-block rounded-xl px-5 py-2.5 text-sm font-semibold text-white ${
                returnToHub ? "bg-night-700" : "bg-pitch-600"
              }`}
            >
              Kembali ke Play Center →
            </Link>
          </div>
        </div>
      )}

      {/* Bantuan kontrol (statistik + kejadian kini di panel samping) */}
      {liveState && (
        <div className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-4">
          <h2 className="font-bold">Kontrol aktif</h2>
          <p className="mt-1 text-xs text-zinc-400">
            WASD/panah gerak · Spasi/Shift sprint · Tab ganti pemain · Esc
            pause. Ubah di{" "}
            <Link href="/play/controls" className="text-pitch-400 underline">
              Pengaturan kontrol
            </Link>
            .
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {CONTROL_ACTIONS.filter((a) => !a.id.startsWith("move")).map(
              (a) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <span>{a.label}</span>
                  <span className="font-mono font-bold text-pitch-400">
                    {keyMap[a.id].map(keyLabel).join(" / ")}
                  </span>
                </li>
              ),
            )}
          </ul>
          <p className="mt-3 text-xs text-zinc-400">
            Controller Bluetooth: stick kiri gerak · A pass · B shoot · X
            through · Y cross · RT sprint · Select switch · Start pause.
          </p>
        </div>
      )}

      {/* Kontrol sentuh (Android landscape) */}
      {showTouch && (
        <VirtualControls
          attacking={attacking}
          onMove={(x, y) => {
            joyRef.current = { x, y };
          }}
          onAction={handleVirtualAction}
        />
      )}
      {paused && !isFinished && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60">
          <div className="rounded-2xl border border-night-600 bg-night-800 p-6 text-center">
            <p className="text-xl font-black">Jeda</p>
            <p className="mt-1 text-sm text-zinc-400">
              {config.home.name} {score[0]} – {score[1]} {config.away.name} ·{" "}
              {clock}
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="rounded-xl bg-pitch-600 px-6 py-3 text-sm font-bold text-white"
              >
                ▶ Lanjutkan
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="rounded-xl bg-red-900/60 px-6 py-3 text-sm font-semibold text-red-100 hover:bg-red-900"
              >
                {confirmExit ? "Yakin keluar?" : "Keluar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
