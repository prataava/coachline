// COACHLINE — Match shell + Coach Mode (spec §2A, §7).
//
// Memuat engine lewat kontrak (createLiveMatch/liveStep/getState) via
// src/lib/play/engine-bridge — engine live SUDAH terintegrasi
// (src/lib/engine/live/, agen ENGINE). Loop simulasi berjalan dengan
// pace dasar timeScale 10 (1 detik nyata = 10 detik pertandingan;
// tombol 1x/2x/4x mengalikan kecepatan). Kanvas menampilkan keadaan
// nyata dari MatchState; hasil full-time tersimpan sekali per matchId
// (anti double-counting). Bila engine gagal dimuat (defensif), halaman
// menampilkan state "engine tidak tersedia" yang jujur beserta susunan
// awal — tanpa skor acak atau animasi dekoratif pengganti pertandingan.
//
// COACH MODE (Gelombang 2, agen COACH-MODE):
// - Pra-pertandingan: konfirmasi Starting XI + team talk singkat; laga
//   baru berjalan setelah "Mulai Pertandingan" ditekan.
// - Panel pelatih (Taktik / Tweak & Shout / Susunan): semua kontrol
//   mengirim CoachCommand NYATA via applyCoachCommand (taktik, 12
//   Tactical Tweaks, 5 Shouts, pergantian maks 5, instruksi individu).
//   Satu pengecualian jujur: "Tukar winger" tidak didukung engine v1 dan
//   dinonaktifkan (lihat src/lib/coach/tweaks.ts).
// - Half-time: loop ditahan di dalam tick (bukan via React state, agar
//   jeda 6 detik sim tidak lewat) sampai team talk dipilih / dilewati.
// - Opponent Watch: perubahan perilaku lawan dideteksi dari statistik
//   live (engine v1 tidak melaporkan perubahan taktik lawan) + saran
//   respons satu klik.
// - Touchline: CoachAvatar + reaksi dari kejadian terakhir.
// - Feedback shout: delta statistik nyata 5 menit setelah shout.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import { loadMatchSquads } from "@/lib/play/match-squads";
import { getFormation } from "@/lib/engine/tactical-engine";
import type { Player } from "@/lib/data/types";
import PitchCanvas from "@/components/play/PitchCanvas";
import type { PrematchDot } from "@/components/play/PitchCanvas";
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
import { CAMERA_MODES } from "@/components/matchday/StadiumScene";
import type { CameraMode } from "@/components/matchday/StadiumScene";
import MatchdayStatsPanel from "@/components/matchday/MatchdayStatsPanel";
import ShootoutPanel from "@/components/matchday/ShootoutPanel";
import { MatchHud } from "@/components/matchday/MatchHud";
import { ConfirmDialog, GameSelect } from "@/components/game/ui-kit";
import { clubColours } from "@/lib/game/club-colours";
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
import {
  getLiveEngine,
  liveEngineReadyEvent,
} from "@/lib/play/engine-bridge";
import type { LiveEngineApi, LiveMatch } from "@/lib/play/engine-bridge";
import { defaultTactics } from "@/lib/engine/live/types";
import type {
  MatchConfig as EngineMatchConfig,
  Tactics,
} from "@/lib/engine/live/types";
import {
  loadMatchConfig,
  saveMatchConfig,
  saveMatchResult,
  activeCareerId,
} from "@/lib/play/match-store";
import { loadActiveGameCareer } from "@/lib/game/career-store";
import { buildSeasonFixtures, computeLeagueTable } from "@/lib/game/fixtures";
import {
  STADIUM_PHOTO_GENERIC,
  stadiumPhotoForClub,
} from "@/components/game/career/club-visual";
import { getClubs } from "@/lib/data/loader";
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
import type { MatchConfig, MatchState } from "@/app/play/types";
import type { RecordedOpponentCommand } from "@/lib/engine/live/types";
import CoachPanel from "@/components/coach/CoachPanel";
import Touchline from "@/components/coach/Touchline";
import TeamTalkModal from "@/components/coach/TeamTalkModal";
import OpponentAlerts from "@/components/coach/OpponentAlerts";
import type { ShoutRecord } from "@/components/coach/TweaksShoutsPanel";
import {
  SHOUT_DURATION_SECONDS,
  TACTICAL_TWEAKS,
  TEAM_TALKS,
  formationCommand,
  mentalityCommand,
  pressingCommand,
  shoutCommand,
  teamTalkCommand,
  tempoCommand,
} from "@/lib/coach/tweaks";
import type { ShoutKind, TeamTalkKind, TweakId } from "@/lib/coach/tweaks";
import {
  detectOpponentChanges,
  sampleFromStats,
  trailingPushSuggestion,
} from "@/lib/coach/opponent-watch";
import type {
  OpponentAlert,
  OpponentAlertKind,
  OpponentSample,
} from "@/lib/coach/opponent-watch";
import {
  describeShoutFeedback,
  snapshotHomeStats,
} from "@/lib/coach/shout-feedback";
import type { StatsSnapshot } from "@/lib/coach/shout-feedback";
import type { CoachCommand } from "@/lib/engine/live/types";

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

const MAX_SUBS = 5;

interface CoachLogEntry {
  clock: number;
  text: string;
}

export default function MatchPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const matchId = params.id;
  const [config, setConfig] = useState<MatchConfig | null>(null);
  const [configMissing, setConfigMissing] = useState(false);
  const [engine, setEngine] = useState<LiveEngineApi | null>(null);
  const [liveState, setLiveState] = useState<MatchState | null>(null);
  const [matchReady, setMatchReady] = useState(false);
  const [paused, setPaused] = useState(false);
  // Konfirmasi keluar (ConfirmDialog terpadu): window.confirm tidak dapat
  // diandalkan — bisa mengembalikan false tanpa aksi user (auto-dismiss,
  // iframe tanpa allow-modals, dialog berulang) sehingga tombol Keluar
  // terlihat mati total.
  const [exitOpen, setExitOpen] = useState(false);
  // Jeda karena replay gol terbuka (MatchdayOverlay melapor lewat
  // onReplayOpenChange): jam laga DIJEDA selama replay agar replay tidak
  // menutupi layar sementara pertandingan terus berjalan. Terpisah dari
  // `paused` (tombol pengguna) supaya menutup replay melanjutkan laga
  // — kecuali pengguna memang menekan Pause sendiri.
  const [replayPaused, setReplayPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [resultSaved, setResultSaved] = useState(false);
  // Kontrak dengan agen B2: layar laga dibuka dari Career Hub dengan
  // `?return=hub` — tombol kembali di layar hasil mengarah ke hub.
  const [returnToHub, setReturnToHub] = useState(false);
  const [hubShell, setHubShell] = useState(false);
  // Ringkasan pasca-laga (F3): posisi klasemen / pencatatan hasil.
  const [tableLine, setTableLine] = useState<string | null>(null);
  // Foto stadion kandang (hero pra-pertandingan + papan skor full-time).
  // Hanya presentasi: gagal muat -> foto aerial generik, tanpa label salah.
  const [heroFailed, setHeroFailed] = useState(false);
  const heroPhoto = heroFailed
    ? STADIUM_PHOTO_GENERIC
    : stadiumPhotoForClub(config?.home.name);
  const [prematchDots, setPrematchDots] = useState<PrematchDot[]>([]);
  const [squads, setSquads] = useState<{
    home: Player[];
    away: Player[];
  } | null>(null);
  const matchRef = useRef<LiveMatch | null>(null);
  const savedRef = useRef(false);

  // --- Coach Mode state ---
  const [started, setStarted] = useState(false);
  const [prematchTalk, setPrematchTalk] = useState<TeamTalkKind | null>(null);
  const [tactics, setTactics] = useState<Tactics | null>(null);
  const [activeTweaks, setActiveTweaks] = useState<Record<TweakId, boolean>>(
    {} as Record<TweakId, boolean>,
  );
  const [shouts, setShouts] = useState<
    (ShoutRecord & { snapshot: StatsSnapshot })[]
  >([]);
  const [xiPlayers, setXiPlayers] = useState<Player[]>([]);
  const [benchPlayers, setBenchPlayers] = useState<Player[]>([]);
  const [subsUsed, setSubsUsed] = useState(0);
  const [coachLog, setCoachLog] = useState<CoachLogEntry[]>([]);
  const [opponentAlerts, setOpponentAlerts] = useState<OpponentAlert[]>([]);
  const [halftimeOpen, setHalftimeOpen] = useState(false);
  const halftimeDoneRef = useRef(false);
  const samplesRef = useRef<OpponentSample[]>([]);
  const lastSampleClockRef = useRef(-1);
  const raisedAlertsRef = useRef<Set<OpponentAlertKind>>(new Set());
  const trailingSuggestedRef = useRef(false);

  // --- Integrasi AI lawan + stadion 3D (Gelombang 3, INTEGRASI-B) ---
  const [view, setView] = useState<MatchView>(() => loadMatchView());
  const [view3dError, setView3dError] = useState<string | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>("broadcast");
  const [talkReaction, setTalkReaction] = useState<string | null>(null);
  const [adaptationChip, setAdaptationChip] = useState<{
    key: string;
    minute: number;
    text: string;
  } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const opponentAiRef = useRef<OpponentAi | null>(null);
  const overallByIdRef = useRef(new Map<string, number>());
  // Perintah adaptasi lawan yang tercatat selama laga (jam internal
  // engine + perintah) — ditulis ke konfigurasi tersimpan saat
  // full-time agar replay deterministik bisa mengulanginya persis.
  const opponentCommandsRef = useRef<RecordedOpponentCommand[]>([]);
  // Perintah PELATIH yang tercatat selama laga (jam internal engine +
  // perintah) — ditulis ke konfigurasi tersimpan saat full-time agar
  // replay deterministik bisa mengulanginya persis (sama seperti
  // opponentCommandsRef di atas, hanya sisi yang beda).
  const coachCommandsRef = useRef<RecordedOpponentCommand[]>([]);
  const replayHistoryRef = useRef<MatchState[]>([]);
  // Filosofi lawan (memo — dipakai taktik away + dots prematch + info UI).
  const opponent = useMemo(
    () => (config ? opponentTactics(config.away.clubId) : null),
    [config],
  );
  useEffect(() => {
    if (!opponent || opponentAiRef.current) return;
    // Dibangun dari memo (yang sudah memanggil getPhilosophy + mencatat
    // fallback sekali) — jangan panggil createOpponentAi lagi di sini.
    opponentAiRef.current = {
      philosophy: opponent.philosophy,
      source: opponent.source,
      fallback: opponent.fallback,
      lastAdaptationMinute: 0,
      seenEventCount: 0,
      halftimeAdapted: false,
    };
  }, [opponent]);
  const awayLineupNames = useMemo(() => {
    if (!squads || !config) return [];
    const byId = new Map(squads.away.map((p) => [p.id, p]));
    return config.away.lineup
      .map((id) => byId.get(id)?.name)
      .filter((n): n is string => n !== undefined);
  }, [squads, config]);

  // Satu evaluasi adaptasi lawan; kembalikan state terbaru (bila ada
  // perintah yang diterapkan, baca ulang state dari engine).
  const runAdaptation = useCallback(
    (st: MatchState) => {
      const ai = opponentAiRef.current;
      const m = matchRef.current;
      if (!ai || !m || !engine || !config) return st;
      const { commands } = runOpponentAdaptation({
        match: m,
        state: st,
        ai,
        difficulty: config.difficulty,
        ourFormation: config.home.formation,
        bench: opponentBenchFromMatch(m, overallByIdRef.current),
        applyCommand: (mm, cmd) => engine.applyOpponentCommand(mm, cmd),
        // Rekam perintah yang berhasil diterapkan — replay analisis
        // membutuhkannya agar tidak menyimpang dari laga asli.
        record: opponentCommandsRef.current,
      });
      if (commands.length > 0) {
        setAdaptationChip({
          key: `${st.clockSeconds}-${Date.now()}`,
          minute: Math.floor(st.clockSeconds / 60),
          text: describeOpponentCommands(commands),
        });
        return engine.getState(m);
      }
      return st;
    },
    [engine, config],
  );

  // Chip adaptasi lawan hilang sendiri setelah 10 detik nyata.
  useEffect(() => {
    if (!adaptationChip) return;
    const t = window.setTimeout(() => setAdaptationChip(null), 10_000);
    return () => window.clearTimeout(t);
  }, [adaptationChip]);

  // Chip reaksi team talk hilang sendiri setelah 12 detik nyata.
  useEffect(() => {
    if (!talkReaction) return;
    const t = window.setTimeout(() => setTalkReaction(null), 12_000);
    return () => window.clearTimeout(t);
  }, [talkReaction]);

  const handleViewChange = useCallback((v: MatchView) => {
    setView(v);
    saveMatchView(v);
    if (v === "3d") setView3dError(null);
    // Batch B4: pindah ke 2D — kosongkan riwayat replay 3D supaya tombol
    // replay tidak memutar rekaman 3D lama yang membeku. (Set state di
    // atas memicu render ulang; overlay membaca ref ini saat render.)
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

  // Kontrak B2: baca `return`/`shell` dari URL. Dibaca dari
  // window.location (bukan useSearchParams) supaya tidak butuh Suspense
  // boundary saat prerender.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setReturnToHub(q.get("return") === "hub");
    setHubShell(q.get("shell") === "1");
  }, []);

  useEffect(() => {
    const cfg = loadMatchConfig(matchId);
    if (!cfg) {
      setConfigMissing(true);
      return;
    }
    setConfig(cfg);
    setTactics(cfg.tactics);
    setEngine(getLiveEngine());
    const onReady = () => setEngine(getLiveEngine());
    window.addEventListener(liveEngineReadyEvent(), onReady);
    return () => window.removeEventListener(liveEngineReadyEvent(), onReady);
  }, [matchId]);

  // Susunan awal untuk tampilan prematch (dari formasi + skuad nyata).
  // INTEGRATE-B: skuad dimuat via loadMatchSquads — bila config membawa
  // pemain eksplisit (Legends / draft lintas-klub), pemain itu dipakai
  // apa adanya; bila tidak, perilaku lama (per klub) dipertahankan.
  useEffect(() => {
    if (!config) return;
    (async () => {
      try {
        const squads = await loadMatchSquads(config);
        const homeSquad = squads.home;
        const awaySquad = squads.away;
        setSquads(squads);
        const byId = new Map(homeSquad.map((p) => [p.id, p]));
        setXiPlayers(
          config.home.lineup
            .map((id) => byId.get(id))
            .filter((p): p is Player => p !== undefined),
        );
        setBenchPlayers(
          config.home.bench
            .map((id) => byId.get(id))
            .filter((p): p is Player => p !== undefined),
        );
        const formation = getFormation(config.home.formation);
        const slots = formation?.slots ?? [];
        // Formasi away mengikuti filosofi lawan (sama seperti engine).
        const awayFormation = getFormation(
          opponent?.tactics.formation ?? config.away.formation,
        );
        const awaySlots = awayFormation?.slots ?? slots;
        const dots: PrematchDot[] = [];
        const push = (
          squad: Player[],
          ids: string[],
          team: 0 | 1,
        ) => {
          const teamSlots = team === 0 ? slots : awaySlots;
          ids.forEach((id, i) => {
            const slot = teamSlots[i];
            const p = squad.find((x) => x.id === id);
            if (!slot || !p) return;
            // Slot: x = kiri→kanan (lebar), y = belakang→depan (panjang).
            // Kanvas horizontal: home menyerang +x.
            const x105 = (slot.y / 100) * 105;
            const y68 = (slot.x / 100) * 68;
            dots.push({
              x: team === 0 ? x105 : 105 - x105,
              y: team === 0 ? y68 : 68 - y68,
              team,
              label: p.detail,
              number: p.number,
            });
          });
        };
        push(homeSquad, config.home.lineup, 0);
        push(awaySquad, config.away.lineup, 1);
        setPrematchDots(dots);
      } catch {
        setPrematchDots([]);
      }
    })();
  }, [config, opponent]);

  // Buat pertandingan live begitu engine + config + skuad tersedia.
  // Pemain DB asli disertakan (engine memakai atribut estimasi mereka;
  // tanpa `players`, engine memakai pemain sintetis dari hash ID).
  // Taktik away = filosofi lawan (getPhilosophy), BUKAN default generik:
  // formasi away ikut filosofi agar slot awal engine konsisten.
  useEffect(() => {
    if (!engine || !config || !squads || matchRef.current) return;
    try {
      const pick = (squad: Player[], ids: string[]): Player[] => {
        const byId = new Map(squad.map((p) => [p.id, p]));
        return ids
          .map((id) => byId.get(id))
          .filter((p): p is Player => p !== undefined);
      };
      for (const p of [...squads.home, ...squads.away]) {
        overallByIdRef.current.set(p.id, p.overall);
      }
      const awayFormation =
        opponent?.tactics.formation ?? config.away.formation;
      const engineConfig: EngineMatchConfig = {
        home: {
          ...config.home,
          players: pick(squads.home, [
            ...config.home.lineup,
            ...config.home.bench,
          ]),
        },
        away: {
          ...config.away,
          formation: awayFormation,
          players: pick(squads.away, [
            ...config.away.lineup,
            ...config.away.bench,
          ]),
        },
        tactics: config.tactics,
        awayTactics: opponent
          ? { ...opponent.tactics }
          : (config.awayTactics ?? defaultTactics(config.away.formation)),
        difficulty: config.difficulty,
        durationMinutes: config.durationMinutes,
        stadium: config.stadium,
        weather: config.weather,
        seed: config.seed,
        mode: config.mode ?? "coach",
        // Pace dasar Coach Mode: 1 detik nyata = 10 detik pertandingan.
        // Tombol 1x/2x/4x mengalikan dtMs di loop di bawah.
        timeScale: 10,
      };
      matchRef.current = engine.createLiveMatch(engineConfig);
      setLiveState(engine.getState(matchRef.current));
      setMatchReady(true);
    } catch (err) {
      console.error("Gagal membuat pertandingan live:", err);
      matchRef.current = null;
    }
  }, [engine, config, squads, opponent]);

  // --- Coach command: satu jalur ke engine + log ---
  const sendCommand = useCallback(
    (cmd: CoachCommand, label: string) => {
      if (!engine || !matchRef.current) return false;
      try {
        engine.applyCoachCommand(matchRef.current, cmd);
        const clock = engine.getState(matchRef.current).clockSeconds;
        // Rekam perintah pelatih yang berhasil diterapkan — replay
        // analisis membutuhkannya agar tidak menyimpang dari laga asli.
        // Jam dibaca sesudah apply (jam tidak maju saat apply, jadi sama
        // dengan jam saat perintah dikeluarkan).
        coachCommandsRef.current.push({ clockSeconds: clock, command: cmd });
        setCoachLog((log) => [
          ...log.slice(-19),
          { clock, text: label },
        ]);
        // Segarkan state agar UI (mis. event pergantian) langsung tampil.
        setLiveState(engine.getState(matchRef.current));
        return true;
      } catch (err) {
        console.error("applyCoachCommand gagal:", err);
        return false;
      }
    },
    [engine],
  );

  // Loop simulasi: step engine tiap 100 ms (dikalikan kecepatan).
  // Baru berjalan setelah prematch dikonfirmasi (started). Jeda half-time
  // ditahan DI DALAM tick: begitu phase == "halftime" dan team talk belum
  // dipilih, liveStep tidak dipanggil — jeda 6 detik sim tidak akan lewat
  // sebelum pengguna sempat membaca modal (efek React saja terlalu lambat
  // pada kecepatan 4x).
  useEffect(() => {
    if (!engine || !matchRef.current || !matchReady || paused || replayPaused || !started)
      return;
    const match = matchRef.current;
    const timer = window.setInterval(() => {
      try {
        const st = engine.getState(match);
        if (st.phase === "fulltime" || st.phase === "ended") {
          // LOOP-STOP (defense-in-depth, Des 2026): laga selesai —
          // hentikan interval supaya tidak ada lagi tick pasca-laga
          // yang memanggil liveStep / mengubah skor final. Hasil
          // sudah tersimpan oleh efek save di bawah (terpicu
          // liveState fulltime). Adu penalti (phase "penalties")
          // TIDAK dihentikan; jeda & replay tidak tersentuh (dijeda
          // lewat `paused` / `replayPaused` di guard effect).
          window.clearInterval(timer);
          return;
        }
        if (st.phase === "halftime" && !halftimeDoneRef.current) {
          // Team talk lawan (halftime) tetap diterapkan meski loop
          // ditahan menunggu team talk kita.
          const after = runAdaptation(st);
          setHalftimeOpen(true);
          setLiveState(after);
          return;
        }
        engine.liveStep(match, 100 * speed);
        let next = runAdaptation(engine.getState(match));
        if (viewRef.current === "3d") {
          replayHistoryRef.current = [
            ...replayHistoryRef.current.slice(-99),
            next,
          ];
        }
        setLiveState(next);
      } catch (err) {
        // Engine gagal step: hentikan loop dan tampilkan error di console.
        console.error("liveStep gagal:", err);
        window.clearInterval(timer);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [engine, paused, replayPaused, speed, matchReady, started, runAdaptation]);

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
    // Tulis balik konfigurasi EFEKTIF yang benar-benar dimainkan — replay
    // deterministik harus memakai setup yang sama dengan laga live:
    // formasi + taktik away dari filosofi lawan (bukan default yang
    // tersimpan saat Quick Match dibuat) dan perintah adaptasi lawan
    // yang tercatat selama laga. Tanpa ini replay menyimpang dari laga
    // asli dan laporan analisis jatuh ke score-only (regresi 30 Nov 2026).
    const effectiveAwayFormation =
      opponent?.tactics.formation ?? config.away.formation;
    saveMatchConfig(matchId, {
      ...config,
      away: { ...config.away, formation: effectiveAwayFormation },
      awayTactics: opponent
        ? { ...opponent.tactics }
        : config.awayTactics,
      opponentCommands: opponentCommandsRef.current,
      coachCommands: coachCommandsRef.current,
    });
    saveMatchResult({
      matchId,
      source: config.source,
      // Scope karier (perbaikan soft-lock lintas slot): laga karier
      // distempel ID karier aktif agar hasilnya tidak mengunci fixture
      // karier lain dengan fixtureId yang sama. Laga non-karier
      // tidak distempel. saveMatchResult juga mengisi otomatis bila
      // kosong — ini sabuk ganda di titik pemanggil.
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
      mode: config.mode ?? "coach",
      engine: "live",
      playedAt: new Date().toISOString(),
      // W1: simpan MatchState final bersama hasil — Watch Match bisa
      // langsung memakai detail tersimpan ("stored") tanpa replay.
      detail: {
        matchId,
        source: "stored",
        state: liveState,
        capturedAt: new Date().toISOString(),
        // Batch B4: skor penalti terpisah — riwayat bisa menampilkan
        // "1-1 (pen. 4-3)" dari detail.shootout (skor regulasi =
        // state.score − shootout.score). Settlement tidak berubah:
        // pemenang tetap dari skor agregat.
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

  // Feedback shout: saat efek 5 menit berakhir, bandingkan statistik.
  // PENTING: jangan panggil setShouts bila tidak ada shout yang jatuh
  // tempo — memanggil setState dari effect di tiap tick (liveState
  // berubah 10×/detik) memicu "Maximum update depth exceeded" di React
  // meski updater mengembalikan state yang sama.
  useEffect(() => {
    if (!liveState) return;
    const due = shouts.some(
      (s) => !s.feedback && liveState.clockSeconds >= s.untilClock,
    );
    if (!due) return;
    setShouts((prev) =>
      prev.map((s) => {
        if (s.feedback || liveState.clockSeconds < s.untilClock) return s;
        return {
          ...s,
          feedback: describeShoutFeedback(
            s.kind,
            s.snapshot,
            snapshotHomeStats(liveState.clockSeconds, liveState.stats),
          ),
        };
      }),
    );
  }, [liveState, shouts]);

  const score: [number, number] = liveState?.score ?? [0, 0];
  // Sisi tim pengguna untuk saran Team Talk DAN Opponent Watch
  // (Des 2026): saran/insight harus dibaca dari sisi tim pengguna —
  // bila klub karier aktif adalah tim tandang, skor dibalik di
  // TeamTalkModal dan alert lawan memakai statistik kandang.
  // Hanya untuk laga karier; Quick/Classic memakai konvensi lama
  // (tim pengguna = kandang). Didefinisikan SEBELUM effect Opponent
  // Watch di bawah karena effect itu memakainya.
  const userSide: 0 | 1 = useMemo(() => {
    if (!config || config.source !== "career") return 0;
    try {
      const game = loadActiveGameCareer();
      if (game?.clubId && game.clubId === config.away.clubId) return 1;
    } catch {
      // Abaikan — fallback kandang.
    }
    return 0;
  }, [config]);

  // Opponent Watch: sampel statistik lawan tiap >=30 detik sim.
  useEffect(() => {
    if (!liveState || !config) return;
    const clock = liveState.clockSeconds;
    if (clock - lastSampleClockRef.current < 30 && lastSampleClockRef.current >= 0)
      return;
    lastSampleClockRef.current = clock;
    samplesRef.current = [
      ...samplesRef.current.slice(-120),
      // Orientasi lawan dari sisi tim pengguna: bila pengguna tandang,
      // lawan = kandang (indeks 0), bukan tandang.
      sampleFromStats(clock, liveState.stats, (1 - userSide) as 0 | 1),
    ];
    const found = detectOpponentChanges(
      samplesRef.current,
      clock,
      raisedAlertsRef.current,
    );
    for (const a of found) raisedAlertsRef.current.add(a.kind);
    const half = clock >= (config.durationMinutes * 60) / 2 ? 2 : 1;
    const trailing =
      !trailingSuggestedRef.current
        ? trailingPushSuggestion(
            clock,
            config.durationMinutes,
            liveState.score[0],
            liveState.score[1],
            half as 1 | 2,
            userSide,
          )
        : null;
    if (trailing) {
      trailingSuggestedRef.current = true;
      raisedAlertsRef.current.add(trailing.kind);
    }
    const fresh = [...found, ...(trailing ? [trailing] : [])];
    if (fresh.length > 0) {
      setOpponentAlerts((prev) => [...prev, ...fresh]);
    }
  }, [liveState, config, userSide]);

  const clock = liveState ? formatClock(liveState.clockSeconds) : "00:00";
  const phase = liveState?.phase ?? "prematch";
  const isFinished = phase === "fulltime" || phase === "ended";

  // F3: ringkasan pasca-laga — posisi klasemen sesudah vs sebelum laga
  // ini (bila karier), atau pencatatan hasil (bila bukan karier).
  // Hasil sudah di-settlement ke karier game oleh saveMatchResult
  // (trySettleCareerMatch), jadi game.results sudah memuat laga ini
  // saat resultSaved true. Perhitungan memakai computeLeagueTable yang
  // sama dengan Career Hub, jadi angkanya konsisten dengan hub.
  useEffect(() => {
    if (!isFinished || !resultSaved || !config) return;
    if (config.source !== "career" || !config.fixtureId) {
      setTableLine("Hasil tercatat di riwayat pertandingan.");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const game = loadActiveGameCareer();
        if (!game || !game.clubId) {
          if (!cancelled)
            setTableLine(
              "Klasemen diperbarui — buka Career Hub untuk melihat posisi terbaru.",
            );
          return;
        }
        const allClubs = await getClubs();
        const leagueClubs = allClubs.filter((c) =>
          game.leagueIds.includes(c.leagueId),
        );
        if (leagueClubs.length < 2) {
          if (!cancelled)
            setTableLine(
              "Klasemen diperbarui — buka Career Hub untuk melihat posisi terbaru.",
            );
          return;
        }
        const fixtures =
          game.fixtures ?? buildSeasonFixtures(leagueClubs, game.season);
        const results = game.results ?? [];
        const after = computeLeagueTable(
          leagueClubs,
          fixtures,
          results,
          game.currentDate,
          game.clubId,
          game.legacyLeagueTable,
        );
        const before = computeLeagueTable(
          leagueClubs,
          fixtures,
          results.filter((r) => r.fixtureId !== config.fixtureId),
          game.currentDate,
          game.clubId,
          game.legacyLeagueTable,
        );
        const posAfter =
          after.findIndex((r) => r.clubId === game.clubId) + 1;
        const posBefore =
          before.findIndex((r) => r.clubId === game.clubId) + 1;
        if (cancelled || posAfter === 0) return;
        const clubName = game.clubName ?? config.home.name;
        const move =
          posBefore > 0 && posAfter < posBefore
            ? "naik"
            : posBefore > 0 && posAfter > posBefore
              ? "turun"
              : "tetap";
        const posText =
          move === "tetap"
            ? `tetap di posisi ${posAfter}`
            : `${move} ke posisi ${posAfter}`;
        if (!cancelled)
          setTableLine(`Klasemen diperbarui: ${clubName} ${posText}.`);
      } catch {
        if (!cancelled)
          setTableLine(
            "Klasemen diperbarui — buka Career Hub untuk melihat posisi terbaru.",
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isFinished, resultSaved, config]);

  // V3 (V2 must-fix #10, lanjutan F3): laga live harus mendarat di atas
  // (pitch terlihat). Transisi prematch → live TIDAK mengganti rute dan
  // TIDAK mengganti `phase` engine (live match dibuat dengan phase
  // "playing"; layar pra-pertandingan hanya digerbangi `!started`) — jadi
  // reset dipicu transisi `started` false → true. Tombol "Mulai" di layar
  // pendek (844×390) berada di bawah fold (y≈1447), sehingga jendela sudah
  // tergulir saat laga dimulai. Reset hanya pada transisi kickoff, bukan
  // tiap render, supaya scroll pengguna selama laga tidak diganggu.
  const startedRef = useRef(started);
  useEffect(() => {
    if (!startedRef.current && started) {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
    startedRef.current = started;
  }, [started]);

  const starters = useMemo(() => {
    if (!squads || !config) return [];
    const byId = new Map(squads.home.map((p) => [p.id, p]));
    return config.home.lineup
      .map((id) => byId.get(id))
      .filter((p): p is Player => p !== undefined);
  }, [squads, config]);

  // Nomor punggung per ID pemain (kedua tim) untuk token kit di kanvas 2D.
  const numbers = useMemo(() => {
    const m = new Map<string, number | null>();
    if (!squads) return m;
    for (const p of [...squads.home, ...squads.away]) m.set(p.id, p.number);
    return m;
  }, [squads]);

  // Pemain DB asli per ID (untuk rating live di panel statistik).
  const playersById = useMemo(() => {
    const m = new Map<string, Player>();
    if (!squads) return m;
    for (const p of [...squads.home, ...squads.away]) m.set(p.id, p);
    return m;
  }, [squads]);

  // Keluar laga — navigasi langsung; konfirmasi ditangani ConfirmDialog
  // (tombol Keluar membuka dialog, "Ya, keluar" menavigasi ke /play).
  const handleExit = useCallback(() => {
    router.push("/play");
  }, [router]);

  // --- Handler Coach Mode ---
  const handleStartMatch = useCallback(() => {
    if (prematchTalk && engine && matchRef.current) {
      sendCommand(
        teamTalkCommand(prematchTalk),
        `Team talk pra-pertandingan: ${TEAM_TALKS.find((t) => t.kind === prematchTalk)?.label}`,
      );
    }
    setStarted(true);
  }, [prematchTalk, engine, sendCommand]);

  const handleHalftimeTalk = useCallback(
    (kind: TeamTalkKind | null) => {
      if (kind) {
        const talk = TEAM_TALKS.find((t) => t.kind === kind);
        sendCommand(
          teamTalkCommand(kind),
          `Team talk jeda babak: ${talk?.label}`,
        );
        // Reaksi tim: efek perintah yang baru dikirim (bukan tebakan) —
        // tampil sebagai chip sementara di bawah HUD.
        setTalkReaction(
          `Team talk: ${talk?.label ?? kind} — ${talk?.engineEffect ?? ""}`,
        );
      }
      halftimeDoneRef.current = true;
      setHalftimeOpen(false);
    },
    [sendCommand],
  );

  const handleTacticValue = useCallback(
    (patch: Partial<Tactics>, cmd: CoachCommand, label: string) => {
      setTactics((t) => (t ? { ...t, ...patch } : t));
      sendCommand(cmd, label);
    },
    [sendCommand],
  );

  const handleToggleTweak = useCallback(
    (id: TweakId) => {
      const def = TACTICAL_TWEAKS.find((t) => t.id === id);
      if (!def?.supported) return;
      const turningOn = !activeTweaks[id];
      const cmd = turningOn ? def.onCommand : def.offCommand;
      if (!cmd) return;
      if (sendCommand(cmd, `Tweak ${turningOn ? "aktif" : "dimatikan"}: ${def.label}`)) {
        setActiveTweaks((prev) => ({ ...prev, [id]: turningOn }));
      }
    },
    [activeTweaks, sendCommand],
  );

  const handleInstruction = useCallback(
    (tweakId: TweakId, playerName: string) => {
      const def = TACTICAL_TWEAKS.find((t) => t.id === tweakId);
      if (!def?.supported || !def.onCommand) return;
      if (
        sendCommand(
          def.onCommand,
          `Instruksi ${playerName}: ${def.label}`,
        )
      ) {
        setActiveTweaks((prev) => ({ ...prev, [tweakId]: true }));
      }
    },
    [sendCommand],
  );

  const handleShout = useCallback(
    (kind: ShoutKind) => {
      if (!engine || !matchRef.current) return;
      const st = engine.getState(matchRef.current);
      if (
        sendCommand(shoutCommand(kind), `Shout: ${kind}`)
      ) {
        setShouts((prev) => [
          ...prev,
          {
            kind,
            atClock: st.clockSeconds,
            untilClock: st.clockSeconds + SHOUT_DURATION_SECONDS,
            snapshot: snapshotHomeStats(st.clockSeconds, st.stats),
          },
        ]);
      }
    },
    [engine, sendCommand],
  );

  const handleSubstitute = useCallback(
    (outId: string, inId: string) => {
      if (!engine || !matchRef.current || subsUsed >= MAX_SUBS) return;
      const outPlayer = xiPlayers.find((p) => p.id === outId);
      const inPlayer = benchPlayers.find((p) => p.id === inId);
      if (!outPlayer || !inPlayer) return;
      if (
        sendCommand(
          { type: "substitution", payload: { outId, inId } },
          `Pergantian: ${outPlayer.name} keluar, ${inPlayer.name} masuk`,
        )
      ) {
        // Verifikasi ke engine: pemain masuk benar-benar di lapangan.
        const st = engine.getState(matchRef.current);
        const ok =
          st.players.some((p) => p.id === inId && p.team === 0) &&
          !st.players.some((p) => p.id === outId);
        if (!ok) return;
        setXiPlayers((xi) =>
          xi.map((p) => (p.id === outId ? inPlayer : p)),
        );
        setBenchPlayers((b) => [
          ...b.filter((p) => p.id !== inId),
          outPlayer,
        ]);
        setSubsUsed((n) => n + 1);
      }
    },
    [engine, sendCommand, xiPlayers, benchPlayers, subsUsed],
  );

  const handleOpponentSuggestion = useCallback(
    (alert: OpponentAlert) => {
      // Saran harus MENYALAKAN tweak, bukan toggle: bila sudah aktif,
      // jangan dimatikan.
      if (!activeTweaks[alert.suggestionTweakId]) {
        handleToggleTweak(alert.suggestionTweakId);
      }
      setCoachLog((log) => [
        ...log.slice(-19),
        {
          clock: liveState?.clockSeconds ?? 0,
          text: `Respons alert lawan: ${alert.suggestionLabel}`,
        },
      ]);
    },
    [handleToggleTweak, activeTweaks, liveState],
  );

  if (configMissing) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-black">Pertandingan tidak ditemukan</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Konfigurasi pertandingan {matchId} tidak tersimpan di perangkat ini
          (mungkin dibuat di tab/perangkat lain, atau penyimpanan dibersihkan).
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

  // --- Pra-pertandingan: lapangan susunan + team talk, dua kolom ---
  if (!started) {
    return (
      <main className="mx-auto w-full max-w-[1560px] px-4 py-6" data-testid="prematch-screen">
        <section className="cl2-hero" aria-label="Pra-pertandingan">
          <img
            src={heroPhoto.src}
            alt={
              heroPhoto.stadiumName
                ? `Foto ${heroPhoto.stadiumName}`
                : "Foto stadion generik"
            }
            onError={() => setHeroFailed(true)}
          />
          <div className="cl2-hero-content">
            <p className="cl2-kicker">Pra-pertandingan · {config.stadium}</p>
            <h1 className="cl2-hero-title">
              {formatFixture(config.home.name, config.away.name)}
            </h1>
            <p className="cl2-hero-meta">
              {joinWithSeparator(
                " · ",
                weatherLabel(config.weather),
                difficultyLabel(config.difficulty),
                formatDurationMinutes(config.durationMinutes),
                "Coach Mode",
              )}
            </p>
          </div>
          {heroPhoto.stadiumName ? (
            <span className="cl2-hero-credit">Foto: {heroPhoto.stadiumName}</span>
          ) : null}
        </section>

        {!engine && (
          <div
            className="mt-4 rounded-2xl border border-amber-500/50 bg-amber-900/20 p-4"
            data-testid="engine-pending"
          >
            <p className="font-bold text-amber-200">
              Match engine tidak dapat dimuat
            </p>
            <p className="mt-1 text-sm text-amber-100/80">
              Pertandingan ini belum bisa dimainkan: match engine live gagal
              dimuat di sesi ini. Konfigurasi tersimpan, jadi kamu bisa
              kembali ke pertandingan ini setelah memuat ulang halaman.
            </p>
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <PitchCanvas
              state={liveState}
              prematch={liveState ? undefined : prematchDots}
              homeName={config.home.name}
              awayName={config.away.name}
              numbers={numbers}
            />
            <div className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-4">
              <h2 className="font-bold">
                Starting XI — {config.home.name} · {config.home.formation}
              </h2>
              {starters.length === 0 ? (
                <p className="mt-2 text-sm text-zinc-400">Memuat skuad…</p>
              ) : (
                <ol className="mt-2 grid gap-x-4 sm:grid-cols-2">
                  {starters.map((p, i) => {
                    const slot = getFormation(config.home.formation)?.slots[i];
                    return (
                      <li key={p.id} className="flex gap-2 text-sm">
                        <span className="w-10 shrink-0 font-mono text-zinc-400">
                          {slot?.detail ?? p.detail}
                        </span>
                        <span className="font-semibold">{p.name}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
              <h3 className="mt-4 font-bold">Cadangan</h3>
              <ul className="mt-1 space-y-1 text-sm text-zinc-300">
                {benchPlayers.map((p) => (
                  <li key={p.id}>
                    {p.name} <span className="text-zinc-500">({p.detail})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-night-600 bg-night-800 p-4">
            <h2 className="font-bold">Team Talk — Pra-pertandingan</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Pilih satu pesan sebelum pemain keluar dari terowongan.
            </p>
            <div className="mt-3 space-y-2">
              {TEAM_TALKS.map((t) => (
                <button
                  key={t.kind}
                  type="button"
                  onClick={() =>
                    setPrematchTalk(prematchTalk === t.kind ? null : t.kind)
                  }
                  aria-pressed={prematchTalk === t.kind}
                  data-testid={`prematch-talk-${t.kind}`}
                  className={`w-full rounded-xl border px-4 py-3 text-left ${
                    prematchTalk === t.kind
                      ? "border-pitch-500 bg-pitch-600/20"
                      : "border-night-600 bg-night-700"
                  }`}
                >
                  <span className="block font-bold">{t.label}</span>
                  <span className="block text-sm text-zinc-400">
                    {t.description} ({t.engineEffect})
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleStartMatch}
              disabled={!engine || !matchReady}
              data-testid="prematch-start"
              className="mt-4 w-full rounded-xl bg-pitch-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-40"
            >
              Mulai Pertandingan
            </button>
            <p className="mt-2 text-center text-xs text-zinc-500">
              Pertandingan berjalan otomatis berdasarkan match engine; kamu
              memimpin lewat taktik, tweak, shout, dan pergantian.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1560px] px-4 py-4">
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
          "Coach Mode",
        )}
        scoreTestId="match-score"
        clockTestId="match-clock"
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
      </MatchHud>

      {/* Reaksi team talk jeda babak (efek perintah yang dikirim). */}
      {talkReaction && (
        <div
          className="mt-4 rounded-2xl border border-pitch-500/50 bg-pitch-600/10 p-3 text-sm"
          data-testid="team-talk-reaction"
        >
          <span className="font-bold text-emerald-200">{talkReaction}</span>
        </div>
      )}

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

      {/* Status engine — fallback defensif bila engine gagal dimuat */}
      {!engine && (
        <div
          className="mt-4 rounded-2xl border border-amber-500/50 bg-amber-900/20 p-4"
          data-testid="engine-pending"
        >
          <p className="font-bold text-amber-200">
            Match engine tidak dapat dimuat
          </p>
          <p className="mt-1 text-sm text-amber-100/80">
            Pertandingan ini belum bisa dimainkan: match engine live gagal
            dimuat di sesi ini. Yang ditampilkan di bawah ini adalah susunan
            awal nyata dari konfigurasimu — bukan pertandingan yang sedang
            berjalan. Konfigurasi tersimpan, jadi kamu bisa kembali ke
            pertandingan ini setelah memuat ulang halaman.
          </p>
        </div>
      )}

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
              <PitchCanvas
                state={liveState}
                prematch={liveState ? undefined : prematchDots}
                homeName={config.home.name}
                awayName={config.away.name}
                numbers={numbers}
              />
            )}
            <MatchdayOverlay
              asPitchOverlay
              state={liveState}
              homeName={config.home.name}
              awayName={config.away.name}
              homeColor={clubColours(config.home.name).primary}
              awayColor={clubColours(config.away.name).primary}
              homeLineup={xiPlayers.map((p) => p.name)}
              awayLineup={awayLineupNames}
              replayHistory={replayHistoryRef.current}
              // Jeda jam laga selama replay gol terbuka (Batch 12).
              onReplayOpenChange={setReplayPaused}
            />
          </div>

          {/* Adu penalti (Batch B4): panel dalam alur normal — di atas
              kontrol, tidak pernah menutupi tombol Keluar. */}
          {liveState?.phase === "penalties" && (
            <ShootoutPanel
              state={liveState}
              homeName={config.home.name}
              awayName={config.away.name}
            />
          )}

          {/* Kontrol */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              disabled={!engine || isFinished}
              title={replayPaused ? "Dijeda otomatis — replay gol sedang terbuka" : undefined}
              className="rounded-xl bg-night-700 px-5 py-2.5 text-sm font-semibold disabled:opacity-40"
            >
              {paused || replayPaused ? "▶ Lanjutkan" : "⏸ Pause"}
            </button>
            <div
              className="flex rounded-xl border border-night-600"
              role="group"
              aria-label="Kecepatan simulasi"
            >
              {([1, 2, 4] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  disabled={!engine || isFinished}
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
              1x = 10 detik pertandingan per detik nyata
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
                  label="Kamera"
                  options={CAMERA_MODES.map((m) => ({
                    value: m.id,
                    label: m.label,
                  }))}
                  value={cameraMode}
                  onChange={(v) => setCameraMode(v as CameraMode)}
                  testId="matchday-camera"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => setExitOpen(true)}
              className="ml-auto rounded-xl bg-red-900/60 px-5 py-2.5 text-sm font-semibold text-red-100 hover:bg-red-900"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Kolom samping: statistik live + panel pelatih + touchline.
            Di landscape kolom menempel dan menggulir sendiri — lapangan
            tetap terlihat saat memakai panel pelatih (tanpa pindah layar). */}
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
          {tactics && (
            <div className="mt-4">
              <CoachPanel
                tactics={tactics}
                formation={tactics.formation}
                homeName={config.home.name}
                players={xiPlayers}
                bench={benchPlayers}
                livePlayers={liveState?.players ?? []}
                subsUsed={subsUsed}
                maxSubs={MAX_SUBS}
                activeTweaks={activeTweaks}
                shouts={shouts}
                clockSeconds={liveState?.clockSeconds ?? 0}
                disabled={!engine || isFinished}
                onMentality={(v) =>
                  handleTacticValue(
                    { mentality: v },
                    mentalityCommand(v),
                    `Mentalitas: ${v}`,
                  )
                }
                onTempo={(v) =>
                  handleTacticValue({ tempo: v }, tempoCommand(v), `Tempo ${Math.round(v * 100)}%`)
                }
                onPressing={(v) =>
                  handleTacticValue(
                    { pressing: v },
                    pressingCommand(v),
                    `Pressing ${Math.round(v * 100)}%`,
                  )
                }
                onWidth={(v) =>
                  handleTacticValue(
                    { width: v },
                    { type: "tweak", payload: { width: v } },
                    `Lebar ${Math.round(v * 100)}%`,
                  )
                }
                onDirectness={(v) =>
                  handleTacticValue(
                    { passingDirectness: v },
                    { type: "tweak", payload: { passingDirectness: v } },
                    `Kelangsungan umpan ${Math.round(v * 100)}%`,
                  )
                }
                onDefensiveLine={(v) =>
                  handleTacticValue(
                    { defensiveLine: v },
                    { type: "tweak", payload: { defensiveLine: v } },
                    `Garis bertahan ${Math.round(v * 100)}%`,
                  )
                }
                onFormation={(f) =>
                  handleTacticValue(
                    { formation: f },
                    formationCommand(f),
                    `Formasi: ${f}`,
                  )
                }
                onToggleTweak={handleToggleTweak}
                onShout={handleShout}
                onSubstitute={handleSubstitute}
                onInstruction={handleInstruction}
              />
            </div>
          )}
          <div className="mt-4">
            <Touchline
              events={liveState?.events ?? []}
              clockSeconds={liveState?.clockSeconds ?? 0}
            />
          </div>
        </aside>
      </div>

      {/* Alert perubahan lawan */}
      <div className="mt-4">
        <OpponentAlerts
          alerts={opponentAlerts}
          onApplySuggestion={handleOpponentSuggestion}
          onDismiss={(kind) =>
            setOpponentAlerts((prev) => prev.filter((a) => a.kind !== kind))
          }
        />
      </div>

      {/* Log pelatih */}
      {coachLog.length > 0 && (
        <div className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-4">
          <h2 className="font-bold">Log pelatih</h2>
          <ul
            className="mt-2 max-h-32 space-y-1 overflow-y-auto text-sm"
            data-testid="coach-log"
          >
            {[...coachLog].reverse().map((e, i) => (
              <li key={`${e.clock}-${i}`} className="flex gap-2">
                <span className="w-10 shrink-0 font-mono text-zinc-400">
                  {formatClock(e.clock)}
                </span>
                <span>{e.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Hasil akhir */}
      {isFinished && (
        <div className="cl2-scorebug mt-4">
          <img src={heroPhoto.src} alt="" aria-hidden onError={() => setHeroFailed(true)} />
          <div className="cl2-scorebug-inner">
            <p className="cl2-kicker">Full-time · {config.stadium}</p>
            <p className="cl2-scorebug-teams mt-1">
              {formatFixture(config.home.name, config.away.name)}
            </p>
            <p className="cl2-scorebug-score mt-1">
              {score[0]} – {score[1]}
            </p>
            <p className="mt-1 text-sm text-zinc-300">
              Pertandingan selesai.{" "}
              {resultSaved
                ? "Hasil sudah tersimpan dan tidak bisa dimainkan ulang."
                : "Hasil sedang disimpan…"}
            </p>
          {tableLine && (
            <p className="mt-1 text-sm text-zinc-300" data-testid="match-post-table">
              {tableLine}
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
        </div>
      )}

      {/* Konfirmasi keluar laga */}
      <ConfirmDialog
        open={exitOpen}
        onConfirm={handleExit}
        onCancel={() => setExitOpen(false)}
        title="Keluar dari Laga?"
        message="Laga yang sedang berjalan akan ditinggalkan. Kamu bisa memulai laga baru dari Play Center."
        confirmLabel="Ya, keluar"
        testId="exit-confirm"
      />

      {/* Team talk half-time — panel samping (lapangan tetap terlihat) */}
      <TeamTalkModal
        open={halftimeOpen}
        moment="halftime"
        homeName={config.home.name}
        awayName={config.away.name}
        score={score}
        userSide={userSide}
        summary={
          liveState
            ? {
                shots: liveState.stats.shots,
                xG: liveState.stats.xG,
                possession: liveState.stats.possession,
                clockSeconds: liveState.clockSeconds,
              }
            : undefined
        }
        livePlayers={liveState?.players ?? []}
        onChoose={(kind) => handleHalftimeTalk(kind)}
        onSkip={() => handleHalftimeTalk(null)}
      />
    </main>
  );
}
