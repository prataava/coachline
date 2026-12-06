// COACHLINE — Latihan Mingguan (Wave B2-E, FM VIDEO REBUILD).
// Kalender mingguan 7 kolom ala FM (V01): tiap sesi berupa tile berwarna
// (Passing biru, Build Up hijau, Recovery merah, Free Kicks/Set Pieces ungu,
// Match kuning) lengkap dengan indikator dampak (beban, risiko cedera,
// kelelahan, ketajaman, moral — perkiraan mekanik game); panel samping
// berisi editor sesi + Persiapan Laga + salin/tempel seminggu penuh +
// bilah beban mingguan. 26 drill + kenaikan atribut + persistensi ke
// career store TIDAK berubah (logika runWeek/save sama seperti sebelumnya).
"use client";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import "@/components/game/b2/b2.css";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadCareer, saveCareer } from "@/lib/store/career-store";
import { getClubs, getPlayersByClub } from "@/lib/data/loader";
import { deriveFixtures } from "@/lib/play/fixtures";
import { playedFixtureIdsForLegacyCareer } from "@/lib/play/match-store";
import {
  CATEGORY_LABELS,
  DAY_NOTES,
  DRILLS_BY_CATEGORY,
  DURATION_OPTIONS,
  INTENSITY_LABELS,
  INTENSITY_OPTIONS,
  WEEK_DAYS,
  applyTrainingWeek,
  assessSchedule,
  defaultSchedule,
  getDrillByName,
  sessionLoad,
} from "@/lib/engine/training-engine";
import type { TrainingWeekReport } from "@/lib/engine/training-engine";
import type {
  CareerState,
  Player,
  PlayerAttributes,
  TrainingCategory,
  TrainingSchedule,
  TrainingSession,
  WeekDay,
} from "@/lib/data/types";
import { GameButton, GameSelect, StatBar } from "@/components/game/ui-kit";
import { RWarning } from "@/components/game/r-icons";
import {
  SCHEDULE_TEMPLATES,
  buildScheduleFromTemplate,
  getScheduleTemplate,
} from "@/components/play/training-templates";

const ATTRIBUTE_LABELS: Record<string, string> = {
  passing: "Passing",
  shortPassing: "Umpan Pendek",
  longPassing: "Umpan Panjang",
  vision: "Visi",
  ballControl: "Kontrol Bola",
  dribbling: "Dribel",
  finishing: "Finishing",
  firstTouch: "Sentuhan Pertama",
  crossing: "Umpan Silang",
  heading: "Sundulan",
  tackling: "Tackling",
  marking: "Marking",
  positioning: "Positioning",
  shooting: "Tembakan",
  setPieces: "Bola Mati",
  pace: "Kecepatan",
  acceleration: "Akselerasi",
  sprintSpeed: "Sprint",
  stamina: "Stamina",
  strength: "Kekuatan",
  agility: "Agilitas",
  balance: "Keseimbangan",
  jumping: "Lompatan",
  naturalFitness: "Kebugaran Alami",
  leadership: "Kepemimpinan",
  decisions: "Keputusan",
  concentration: "Konsentrasi",
  composure: "Ketenangan",
  anticipation: "Antisipasi",
  workRate: "Etos Kerja",
  teamwork: "Kerja Sama",
  determination: "Determinasi",
  aggression: "Agresivitas",
  professionalism: "Profesionalisme",
  reflexes: "Refleks",
  handling: "Handling",
  diving: "Diving",
  oneOnOne: "Satu lawan Satu",
  aerialAbility: "Bola Udara",
  distribution: "Distribusi",
  communication: "Komunikasi",
};

function labelAttr(key: string): string {
  return ATTRIBUTE_LABELS[key] ?? key;
}

function riskBadge(level: "Rendah" | "Sedang" | "Tinggi") {
  const cls =
    level === "Tinggi"
      ? "bg-red-500/15 text-red-300 border-red-500/40"
      : level === "Sedang"
        ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
        : "bg-pitch-500/15 text-[var(--cl-pitch-bright)] border-pitch-500/40";
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${cls}`}>
      Risiko {level}
    </span>
  );
}

let sessionCounter = 0;
function newSessionId(): string {
  sessionCounter += 1;
  return `ui-${Date.now()}-${sessionCounter}`;
}

const CLIPBOARD_KEY = "coachline:training:week-clipboard";

/**
 * Batch 7 — pekan latihan dicatat TERPISAH dari pekan karier
 * ("Pekan 49, laga 0": dulu tiap runWeek menaikkan career.week+1 tanpa
 * settlement, jadi pekan karier melompat melewati fixture yang belum
 * dimainkan). Counter ini dipakai sebagai seed + label minggu latihan;
 * pekan karier hanya maju lewat gate settlement di runWeek.
 */
function trainingWeekKey(clubId: string): string {
  return `coachline:training:week:${clubId}`;
}

function loadTrainingWeek(clubId: string): number {
  if (typeof window === "undefined") return 1;
  try {
    const raw = localStorage.getItem(trainingWeekKey(clubId));
    const n = raw ? Number.parseInt(raw, 10) : NaN;
    return Number.isInteger(n) && n >= 1 ? n : 1;
  } catch {
    return 1;
  }
}

function saveTrainingWeek(clubId: string, week: number): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(trainingWeekKey(clubId), String(week));
  } catch {
    // Abaikan — counter hanya untuk seed/label.
  }
}

/** Warna tile sesi ala FM V01 (dari nama drill + kategori). */
function sessionKind(s: TrainingSession): string {
  const f = s.focus.toLowerCase();
  if (f.includes("passing")) return "passing";
  if (f.includes("build-up") || f.includes("build up")) return "buildup";
  if (f.includes("recovery")) return "recovery";
  if (f.includes("set pieces")) return "freekick";
  if (s.category === "recovery") return "recovery";
  if (s.category === "physical") return "physical";
  if (s.category === "specialized") return "specialized";
  if (s.category === "tactical") return "tactical";
  return "technical";
}

/** Dampak perkiraan satu sesi (mekanik game — bukan data medis). */
function sessionImpact(s: TrainingSession): string {
  const load = Math.round(sessionLoad(s));
  const base =
    s.category === "recovery"
      ? "Kelelahan ↓ · Risiko cedera ↓ · Moral ↑"
      : s.intensity === 3
        ? "Ketajaman ↑↑ · Kelelahan ↑↑ · Risiko cedera ↑"
        : s.category === "physical"
          ? "Kebugaran ↑ · Kelelahan ↑ · Risiko cedera ↑"
          : "Ketajaman ↑ · Kelelahan ↑ · Moral ↑";
  return `${base} · Beban ${load}`;
}

const MATCH_PREP_OPTIONS = [
  { value: "", label: "Tanpa persiapan khusus" },
  { value: "Attacking Patterns", label: "Pola Serangan (Attacking Patterns)" },
  { value: "Defensive Shape", label: "Bentuk Bertahan (Defensive Shape)" },
  { value: "Set Pieces", label: "Bola Mati (Set Pieces)" },
  { value: "Build-up Play", label: "Build-up Play" },
  { value: "Pressing", label: "Pressing" },
  { value: "Counter Pressing", label: "Counter Pressing" },
  { value: "Recovery", label: "Recovery (istirahat jelang laga)" },
];

function TrainingPageInner() {
  const [loading, setLoading] = useState(true);
  const [career, setCareer] = useState<CareerState | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [squadNote, setSquadNote] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<TrainingSchedule>(() => defaultSchedule());
  const [report, setReport] = useState<TrainingWeekReport | null>(null);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ day: WeekDay; id: string } | null>(null);
  const [matchPrep, setMatchPrep] = useState("");
  const [clipboardNote, setClipboardNote] = useState<string | null>(null);
  /** Batch 7: minggu latihan ke-N untuk klub ini (terpisah dari pekan karier). */
  const [trainingWeek, setTrainingWeek] = useState(1);
  const [templateId, setTemplateId] = useState("umum");

  useEffect(() => {
    (async () => {
      try {
        const c = loadCareer();
        setCareer(c ?? null);
        if (c) {
          setSchedule(c.trainingSchedule ?? defaultSchedule());
          setTrainingWeek(loadTrainingWeek(c.contract.clubId));
          try {
            const squad = await getPlayersByClub(c.contract.clubId);
            if (Array.isArray(squad) && squad.length > 0) {
              setPlayers(squad);
            } else {
              setSquadNote(
                "Data skuad belum tersedia — klub ini belum punya pemain di database. Jadwal tetap bisa disusun; minggu latihan membutuhkan skuad.",
              );
            }
          } catch {
            setSquadNote(
              "Data skuad belum bisa dimuat — periksa koneksi lalu coba lagi. Jadwal tetap bisa disusun; minggu latihan membutuhkan skuad.",
            );
          }
        }
      } catch {
        setCareer(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const assessment = useMemo(() => assessSchedule(schedule), [schedule]);

  const selectedSession = useMemo(() => {
    if (!selected) return null;
    return schedule[selected.day]?.find((s) => s.id === selected.id) ?? null;
  }, [selected, schedule]);

  const updateSession = (
    day: WeekDay,
    id: string,
    patch: Partial<TrainingSession>,
  ) => {
    setSchedule((prev) => ({
      ...prev,
      [day]: prev[day].map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    setReport(null);
  };

  const changeCategory = (day: WeekDay, id: string, category: TrainingCategory) => {
    const first = DRILLS_BY_CATEGORY[category][0];
    updateSession(day, id, {
      category,
      focus: first ? first.name : "Recovery",
    });
  };

  const addSession = (day: WeekDay) => {
    const first = DRILLS_BY_CATEGORY.technical[0];
    const id = newSessionId();
    setSchedule((prev) => ({
      ...prev,
      [day]: [
        ...prev[day],
        {
          id,
          category: "technical",
          focus: first.name,
          intensity: 2,
          durationMin: 60,
        },
      ],
    }));
    setSelected({ day, id });
    setReport(null);
  };

  const removeSession = (day: WeekDay, id: string) => {
    setSchedule((prev) => ({
      ...prev,
      [day]: prev[day].filter((s) => s.id !== id),
    }));
    setSelected((cur) => (cur && cur.id === id ? null : cur));
    setReport(null);
  };

  const resetSchedule = () => {
    setSchedule(defaultSchedule());
    setSelected(null);
    setReport(null);
    setMatchPrep("");
    setMessage("Jadwal direset ke jadwal default (Senin Recovery … Minggu Recovery).");
  };

  const saveSchedule = () => {
    if (!career) return;
    const next: CareerState = { ...career, trainingSchedule: schedule };
    saveCareer(next);
    setCareer(next);
    setMessage("Jadwal latihan tersimpan ke karier aktif.");
  };

  const copyWeek = () => {
    try {
      localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(schedule));
      setClipboardNote("Minggu ini disalin — bisa ditempel ke minggu lain (tersimpan di perangkat ini).");
    } catch {
      setClipboardNote("Gagal menyalin minggu — penyimpanan perangkat tidak tersedia.");
    }
  };

  const pasteWeek = () => {
    try {
      const raw = localStorage.getItem(CLIPBOARD_KEY);
      if (!raw) {
        setClipboardNote("Belum ada minggu yang disalin — salin dulu satu minggu.");
        return;
      }
      const pasted = JSON.parse(raw) as TrainingSchedule;
      if (!pasted || typeof pasted !== "object") {
        setClipboardNote("Salinan minggu rusak — salin ulang.");
        return;
      }
      setSchedule(pasted);
      setSelected(null);
      setReport(null);
      setClipboardNote("Minggu yang disalin sudah ditempel — periksa lalu simpan.");
    } catch {
      setClipboardNote("Gagal menempel minggu — salinan tidak bisa dibaca.");
    }
  };

  /** Terapkan tipe jadwal (ala FM27 t-025) ke kalender minggu ini.
      Memakai drill yang sudah ada + setSchedule yang sudah ada;
      penyimpanan tetap lewat tombol "Simpan Jadwal". */
  const applyTemplate = (id: string) => {
    const tpl = getScheduleTemplate(id);
    if (!tpl) return;
    setTemplateId(id);
    setSchedule(buildScheduleFromTemplate(tpl, newSessionId));
    setSelected(null);
    setReport(null);
    setMessage(
      `Tipe jadwal "${tpl.label}" diterapkan — periksa kalender, lalu klik "Simpan Jadwal" untuk menyimpan.`,
    );
  };

  const applyMatchPrep = (focus: string) => {
    setMatchPrep(focus);
    if (!focus) return;
    const drill = getDrillByName(focus);
    if (!drill) return;
    const thursday = schedule["Kamis"] ?? [];
    if (thursday.length > 0) {
      updateSession("Kamis", thursday[0].id, { category: drill.category, focus: drill.name });
      setSelected({ day: "Kamis", id: thursday[0].id });
    } else {
      const id = newSessionId();
      setSchedule((prev) => ({
        ...prev,
        Kamis: [{ id, category: drill.category, focus: drill.name, intensity: 2, durationMin: 90 }],
      }));
      setSelected({ day: "Kamis", id });
    }
    setReport(null);
    setMessage(`Persiapan laga diatur: ${drill.name} pada Kamis (persiapan pertandingan).`);
  };

  const runWeek = async () => {
    if (!career || players.length === 0 || running) return;
    setRunning(true);
    setMessage(null);
    try {
      // Seed dari minggu LATIHAN (counter terpisah), bukan pekan karier —
      // supaya dua minggu latihan di pekan karier yang sama tidak
      // menghasilkan laporan yang identik.
      const seed = trainingWeek * 7919 + 17;
      const result = applyTrainingWeek(
        schedule,
        players,
        seed,
        career.playerDevelopment ?? {},
      );
      const playerDevelopment = { ...(career.playerDevelopment ?? {}) };
      for (const r of result.results) {
        const prevDev = career.playerDevelopment?.[r.playerId];
        const attributeGains: Partial<Record<keyof PlayerAttributes, number>> =
          { ...(prevDev?.attributeGains ?? {}) };
        for (const [key, gain] of Object.entries(r.attributeGains)) {
          const attr = key as keyof PlayerAttributes;
          attributeGains[attr] =
            Math.round(((attributeGains[attr] ?? 0) + (gain ?? 0)) * 100) / 100;
        }
        playerDevelopment[r.playerId] = {
          fitness: r.fitness,
          morale: r.morale,
          sharpness: r.sharpness,
          fatigue: r.fatigue,
          injuryWeeksLeft: r.injuredWeeksRemaining,
          attributeGains,
        };
      }
      const log = [...career.log];
      log.push({ week: career.week, text: result.summary });
      for (const r of result.results) {
        const top = Object.entries(r.attributeGains)
          .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
          .slice(0, 3)
          .map(([k, v]) => `${labelAttr(k)} +${v}`)
          .join(", ");
        if (top) {
          log.push({
            week: career.week,
            text: `${r.playerName}: ${top} (fitness ${r.fitness}, kelelahan ${r.fatigue}).`,
          });
        }
        if (r.injury) {
          log.push({
            week: career.week,
            text: `${r.playerName} cedera (${r.injury.type}) — absen ${r.injury.weeks} minggu.`,
          });
        }
      }
      // Batch 7 — GATE SETTLEMENT: pekan karier HANYA maju bila laga
      // pekan berjalan sudah dimainkan (hasil tersimpan dengan fixtureId
      // pekan itu, turunan yang sama dengan /play/career). Dulu runWeek
      // menaikkan week+1 tanpa syarat — sumber "Pekan 49, laga 0".
      // Bila pekan ini tidak punya fixture (di luar jadwal liga), tidak
      // ada laga yang terlewat sehingga pekan boleh maju.
      let mayAdvanceWeek = false;
      let weekBlockLabel: string | null = null;
      try {
        const clubs = await getClubs();
        const mine = clubs.find((c) => c.id === career.contract.clubId);
        if (!mine) {
          mayAdvanceWeek = true;
        } else {
          const sameLeague = clubs.filter(
            (x) => x.leagueId === mine.leagueId,
          );
          const fixtures = deriveFixtures(mine, sameLeague, career.week);
          const current = fixtures.find((f) => f.week === career.week);
          if (!current) {
            mayAdvanceWeek = true;
          } else {
            // SCOPE KARIR (Des 2026): pekan HANYA maju bila laga pekan
            // ini dimainkan KARIR LEGACY INI — bukti = ledger settlement
            // karier ini + hasil berstempel key legacy. Store global
            // mentah TIDAK BOLEH dipakai (hasil karier lain / hasil
            // lama tanpa careerId bisa memajukan pekan yang belum
            // dimainkan karier ini).
            const played = playedFixtureIdsForLegacyCareer(
              career.settledMatchIds,
            );
            mayAdvanceWeek = played.has(current.id);
            if (!mayAdvanceWeek) {
              weekBlockLabel = `${current.homeName} vs ${current.awayName}`;
            }
          }
        }
      } catch {
        // Gagal memeriksa settlement — jangan majukan pekan tanpa bukti.
        mayAdvanceWeek = false;
      }
      const nextWeek = mayAdvanceWeek
        ? Math.min(career.week + 1, 52)
        : career.week;
      const next: CareerState = {
        ...career,
        trainingSchedule: schedule,
        playerDevelopment,
        week: nextWeek,
        log,
      };
      saveCareer(next);
      setCareer(next);
      const nextTrainingWeek = trainingWeek + 1;
      saveTrainingWeek(career.contract.clubId, nextTrainingWeek);
      setTrainingWeek(nextTrainingWeek);
      setReport(result);
      setMessage(
        mayAdvanceWeek
          ? `Minggu latihan ${trainingWeek} selesai dan tersimpan. Pekan karier maju ke ${nextWeek} (laga pekan ${career.week} sudah dimainkan).`
          : `Minggu latihan ${trainingWeek} selesai dan tersimpan. Pekan karier tetap ${career.week} — mainkan dulu laga pekan ${career.week}${weekBlockLabel ? ` (${weekBlockLabel})` : ""} sebelum pekan maju; latihan tidak lagi memajukan pekan tanpa laga.`,
      );
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <main className="cl-legacy-page b2-wrap">
        <div className="b2-card p-8 text-center">
          <p className="text-lg font-bold">Memuat data latihan…</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">Jadwal dan skuad klubmu sedang dimuat.</p>
        </div>
      </main>
    );
  }

  if (!career) {
    return (
      <main className="cl-legacy-page b2-wrap">
        <p className="b2-eyebrow">Latihan Mingguan</p>
        <h1 className="b2-title">Latihan</h1>
        <p className="b2-sub">
          Belum ada karier aktif. Buat pelatih dan pilih klub dulu, lalu susun jadwal latihan mingguan untuk skuadmu — latihan yang diatur di sini benar-benar memengaruhi atribut, kebugaran, kelelahan, dan risiko cedera pemain.
        </p>
        <Link href="/creator" className="cl-btn-primary mt-6 inline-block">
          Buat Pelatih
        </Link>
      </main>
    );
  }

  const loadPct = Math.min(100, Math.round((assessment.totalLoad / 900) * 100));
  const loadTone = assessment.riskLevel === "Tinggi" ? "bad" : assessment.riskLevel === "Sedang" ? "warn" : "good";

  return (
    <main className="cl-legacy-page b2-wrap">
      <div className="cl-topbar">
        <div>
          <p className="b2-eyebrow">Latihan Mingguan · Minggu latihan ke-{trainingWeek} · Pekan karier {career.week}</p>
          <h1 className="b2-title">Latihan</h1>
          <p className="b2-sub">
            {career.manager.name} · Minggu latihan ke-{trainingWeek} (pekan karier {career.week}) · {players.length}{" "}
            pemain di skuad · Semua angka latihan adalah mekanik game, bukan data medis.
          </p>
          <p className="mt-1 text-xs text-[var(--cl-text-3)]">
            Pekan karier hanya maju bila laga pekan berjalan sudah dimainkan — latihan tidak lagi memajukan pekan tanpa laga.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <GameButton variant="ghost" onClick={copyWeek}>Salin Minggu</GameButton>
          <GameButton variant="ghost" onClick={pasteWeek}>Tempel Minggu</GameButton>
          <GameButton variant="ghost" onClick={resetSchedule}>Reset ke Default</GameButton>
          <GameButton variant="ghost" onClick={saveSchedule}>Simpan Jadwal</GameButton>
          <GameButton
            variant="primary"
            onClick={runWeek}
            disabled={players.length === 0 || running}
          >
            {running ? "Menjalankan…" : "Jalankan Minggu Latihan"}
          </GameButton>
        </div>
      </div>

      {squadNote && (
        <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {squadNote}
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-xl border border-pitch-500/40 bg-pitch-500/10 px-4 py-3 text-sm text-[var(--cl-pitch-bright)]">
          {message}
        </p>
      )}
      {clipboardNote && (
        <p className="mt-4 rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-sm text-[var(--cl-text)]">
          {clipboardNote}
        </p>
      )}

      {/* Ringkasan beban mingguan */}
      <section className="b2-card mt-5">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="text-lg font-bold">Ringkasan Minggu Ini</h2>
          {riskBadge(assessment.riskLevel)}
          <span className="text-sm text-[var(--cl-text-2)]">
            Beban: <strong className="text-white">{assessment.totalLoad}</strong>
          </span>
          <span className="text-sm text-[var(--cl-text-2)]">
            Recovery: <strong className="text-white">{assessment.recoveryMinutes} mnt</strong>
          </span>
          <span className="text-sm text-[var(--cl-text-2)]">
            Sesi: <strong className="text-white">{assessment.sessionCount}</strong>
          </span>
          <span className="text-sm text-[var(--cl-text-2)]">
            Variasi drill: <strong className="text-white">{assessment.distinctDrills}</strong>
          </span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <span className="w-36 shrink-0 text-sm text-[var(--cl-text-2)]">Beban mingguan</span>
          <div className="b2-loadbar flex-1">
            <span style={{ width: `${loadPct}%` }} />
          </div>
          <span className="b2-num shrink-0 text-sm text-white">{assessment.totalLoad} / 900</span>
          <span className={`shrink-0 text-xs font-bold ${loadTone === "bad" ? "text-red-300" : loadTone === "warn" ? "text-amber-300" : "text-[var(--cl-pitch-bright)]"}`}>
            {assessment.riskLevel === "Tinggi" ? "Beban berat" : assessment.riskLevel === "Sedang" ? "Beban sedang" : "Beban ringan"}
          </span>
        </div>
        {assessment.warnings.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-amber-200">
            {assessment.warnings.map((w) => (
              <li key={w}><RWarning size={14} /> {w}</li>
            ))}
          </ul>
        )}
        {assessment.warnings.length === 0 && (
          <p className="mt-3 text-sm text-[var(--cl-pitch-bright)]">
            Jadwal terlihat seimbang — beban dan recovery terjaga.
          </p>
        )}
      </section>

      {/* Tipe Jadwal ala FM27 (frame t-025): pilih tipe, lihat fokus per
          lini (KIPER/BEK/PENYERANG), lalu terapkan ke kalender minggu ini. */}
      <section className="cl-glass-card mt-5" aria-label="Tipe Jadwal">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Tipe Jadwal</h2>
          <span className="cl-section-label">Rekomendasi Jadwal</span>
        </div>
        <div
          className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-5"
          role="group"
          aria-label="Pilih tipe jadwal"
        >
          {SCHEDULE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.id)}
              aria-pressed={templateId === tpl.id}
              className={`rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition ${
                templateId === tpl.id
                  ? "border-[var(--cl-accent)] bg-[var(--cl-accent-soft)] text-white"
                  : "border-[var(--cl-border)] bg-[rgba(14,25,48,0.55)] text-[var(--cl-text-2)] hover:text-white"
              }`}
            >
              {tpl.label}
            </button>
          ))}
        </div>
        {(() => {
          const tpl = getScheduleTemplate(templateId);
          if (!tpl) return null;
          return (
            <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <p className="font-bold">{tpl.label}</p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--cl-text-2)]">
                  {tpl.description}
                </p>
                <p className="mt-2 text-xs text-[var(--cl-text-3)]">
                  Sabtu = Matchday (tidak ada sesi). Menerapkan tipe jadwal
                  mengisi ulang kalender minggu ini — jadwal lama diganti.
                </p>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 font-bold text-[var(--cl-text-2)]">KIPER</dt>
                  <dd className="min-w-0">{tpl.lineFocus.kiper}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 font-bold text-[var(--cl-text-2)]">BEK</dt>
                  <dd className="min-w-0">{tpl.lineFocus.bek}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 font-bold text-[var(--cl-text-2)]">PENYERANG</dt>
                  <dd className="min-w-0">{tpl.lineFocus.penyerang}</dd>
                </div>
              </dl>
            </div>
          );
        })()}
      </section>

      {/* Kalender + panel samping */}
      <div className="b2-landscape mt-5">
        <section className="b2-card min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Jadwal Latihan — Minggu latihan ke-{trainingWeek} (pekan karier {career.week})</h2>
            <p className="text-xs text-[var(--cl-text-2)]">Klik sesi untuk mengedit · Sabtu = Matchday</p>
          </div>
          <div className="b2-cal-scroll mt-3">
            <div className="b2-cal">
              {WEEK_DAYS.map((day) => {
                const isMatchday = day === "Sabtu";
                return (
                  <div key={day} className="b2-cal-day" data-today={false}>
                    <h3>{day}</h3>
                    <p className="b2-day-note">{DAY_NOTES[day]}</p>
                    {isMatchday ? (
                      <div className="b2-session" data-kind="match">
                        <span className="b2-sess-name">LAGA</span>
                        <span className="b2-sess-meta">Matchday — tidak ada sesi latihan.</span>
                      </div>
                    ) : schedule[day].length === 0 ? (
                      <div className="b2-session" data-kind="rest">
                        <span className="b2-sess-name">Libur</span>
                        <span className="b2-sess-meta">Tidak ada sesi — hari libur latihan.</span>
                      </div>
                    ) : (
                      schedule[day].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className="b2-session"
                          data-kind={sessionKind(s)}
                          data-selected={selected?.id === s.id}
                          onClick={() => setSelected({ day, id: s.id })}
                          aria-label={`${day}: ${s.focus}, ${INTENSITY_LABELS[s.intensity]}, ${s.durationMin} menit`}
                        >
                          <span className="b2-sess-name">{s.focus}</span>
                          <span className="b2-sess-meta">
                            {CATEGORY_LABELS[s.category]} · {INTENSITY_LABELS[s.intensity]} · {s.durationMin} mnt
                          </span>
                          <span className="b2-sess-meta">{sessionImpact(s)}</span>
                        </button>
                      ))
                    )}
                    {!isMatchday && (
                      <button
                        type="button"
                        onClick={() => addSession(day)}
                        className="rounded-md border border-dashed border-[var(--cl-line-strong)] px-2 py-1.5 text-xs font-bold text-[var(--cl-text-2)] hover:bg-[var(--cl-surface-2)]"
                      >
                        + Tambah Sesi
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <p className="mt-3 text-xs text-[var(--cl-text-3)]">
            Warna sesi: Passing biru · Build Up hijau · Recovery merah · Set Pieces ungu · Laga kuning. Dampak sesi adalah perkiraan mekanik game (beban = intensitas × durasi × faktor drill), bukan data medis.
          </p>
        </section>

        {/* Panel samping: editor sesi + persiapan laga */}
        <aside className="b2-rail">
          <section className="b2-card">
            <h2>Persiapan Laga</h2>
            <p className="mt-1 text-xs text-[var(--cl-text-2)]">
              Fokus persiapan untuk laga berikut — diterapkan sebagai sesi Kamis (persiapan pertandingan).
            </p>
            <div className="mt-3">
              <GameSelect
                label="Fokus persiapan laga"
                options={MATCH_PREP_OPTIONS}
                value={matchPrep}
                onChange={applyMatchPrep}
              />
            </div>
          </section>

          <section className="b2-card">
            <h2>{selectedSession ? "Edit Sesi" : "Sesi Latihan"}</h2>
            {!selectedSession || !selected ? (
              <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                Klik satu sesi di kalender untuk mengedit kategori, drill, intensitas, dan durasinya — atau tambah sesi baru dari kolom hari.
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                  {selected.day} · {selectedSession.focus}
                </p>
                <div className="mt-3 space-y-3">
                  <GameSelect
                    label="Kategori"
                    options={(Object.keys(CATEGORY_LABELS) as TrainingCategory[]).map((c) => ({
                      value: c,
                      label: CATEGORY_LABELS[c],
                    }))}
                    value={selectedSession.category}
                    onChange={(v) => changeCategory(selected.day, selectedSession.id, v as TrainingCategory)}
                  />
                  <GameSelect
                    label="Fokus drill"
                    options={DRILLS_BY_CATEGORY[selectedSession.category].map((d) => ({
                      value: d.name,
                      label: d.name,
                    }))}
                    value={selectedSession.focus}
                    onChange={(v) => updateSession(selected.day, selectedSession.id, { focus: v })}
                  />
                  <GameSelect
                    label="Intensitas"
                    options={INTENSITY_OPTIONS.map((o) => ({
                      value: String(o.value),
                      label: o.label,
                    }))}
                    value={String(selectedSession.intensity)}
                    onChange={(v) => updateSession(selected.day, selectedSession.id, { intensity: Number(v) as 1 | 2 | 3 })}
                  />
                  <GameSelect
                    label="Durasi"
                    options={DURATION_OPTIONS.map((m) => ({
                      value: String(m),
                      label: `${m} menit`,
                    }))}
                    value={String(selectedSession.durationMin)}
                    onChange={(v) => updateSession(selected.day, selectedSession.id, { durationMin: Number(v) })}
                  />
                </div>
                <div className="mt-4 rounded-lg bg-[var(--cl-surface-2)] p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">Dampak perkiraan</p>
                  <p className="mt-1 text-sm text-[var(--cl-text)]">{sessionImpact(selectedSession)}</p>
                  {(() => {
                    const drill = getDrillByName(selectedSession.focus);
                    if (!drill) return null;
                    return (
                      <p className="mt-2 text-xs text-[var(--cl-text-2)]">
                        Melatih: {[...drill.primaryAttributes, ...drill.secondaryAttributes].map(labelAttr).join(", ")}
                      </p>
                    );
                  })()}
                </div>
                <div className="mt-4 flex gap-2">
                  <GameButton
                    variant="danger"
                    size="sm"
                    onClick={() => removeSession(selected.day, selectedSession.id)}
                  >
                    Hapus Sesi
                  </GameButton>
                  <GameButton variant="ghost" size="sm" onClick={() => setSelected(null)}>
                    Tutup
                  </GameButton>
                </div>
              </>
            )}
          </section>

          <section className="b2-card">
            <h2>Beban Sesi</h2>
            <div className="mt-3 space-y-3">
              <StatBar label="Total beban minggu" value={assessment.totalLoad} max={900} display={String(assessment.totalLoad)} />
              <StatBar label="Menit recovery" value={assessment.recoveryMinutes} max={300} display={`${assessment.recoveryMinutes} mnt`} />
              <StatBar label="Sesi berat (intensitas 3)" value={schedule ? WEEK_DAYS.reduce((n, d) => n + schedule[d].filter((s) => s.intensity === 3).length, 0) : 0} max={7} display={String(WEEK_DAYS.reduce((n, d) => n + schedule[d].filter((s) => s.intensity === 3).length, 0))} />
            </div>
            <p className="mt-3 text-xs text-[var(--cl-text-3)]">
              Beban dihitung training engine (intensitas × durasi × faktor drill). Ambang 900 = beban sangat berat menurut penilaian jadwal.
            </p>
          </section>
        </aside>
      </div>

      {/* Laporan hasil minggu latihan */}
      {report && (
        <section className="b2-card mt-6">
          <h2 className="text-lg font-bold">Laporan Minggu Latihan</h2>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">{report.summary}</p>
          <p className="mt-1 text-xs text-[var(--cl-text-3)]">
            Beban {report.weekLoad} · Recovery {report.recoveryMinutes} menit ·
            Risiko {report.riskLevel} · Kenaikan atribut, kelelahan, dan cedera
            kini tersimpan di perkembangan pemain dan dicatat di log karier.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="cl-num w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--cl-line)] text-xs uppercase tracking-wide text-[var(--cl-text-3)]">
                  <th className="py-2 pr-2">Pemain</th>
                  <th className="py-2 pr-2">Atribut Naik</th>
                  <th className="py-2 pr-2">Kebugaran</th>
                  <th className="py-2 pr-2">Kelelahan</th>
                  <th className="py-2 pr-2">Risiko Cedera</th>
                  <th className="py-2 pr-2">Moral</th>
                  <th className="py-2">Sharpness</th>
                </tr>
              </thead>
              <tbody>
                {report.results.map((r) => (
                  <tr key={r.playerId} className="border-b border-[var(--cl-line)] transition hover:bg-[var(--cl-surface-2)]">
                    <td className="py-2 pr-2">
                      <span className="font-bold text-white">{r.playerName}</span>
                      <span className="block text-xs text-[var(--cl-text-2)]">
                        {r.detail} · {r.age ?? "?"} thn
                      </span>
                      {r.injury && (
                        <span className="mt-1 inline-block rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-bold text-red-300">
                          Cedera {r.injury.type} ({r.injury.weeks} mgg)
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-2 text-xs">
                      {Object.entries(r.attributeGains).length === 0 ? (
                        <span className="text-[var(--cl-text-3)]">—</span>
                      ) : (
                        Object.entries(r.attributeGains)
                          .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
                          .slice(0, 4)
                          .map(([k, v]) => (
                            <span key={k} className="mr-2 inline-block text-[var(--cl-pitch-bright)]">
                              {labelAttr(k)} +{v}
                            </span>
                          ))
                      )}
                    </td>
                    <td className="py-2 pr-2">{r.fitness}</td>
                    <td className="py-2 pr-2">
                      <span className={r.fatigue > 75 ? "font-bold text-red-300" : ""}>
                        {r.fatigue}
                      </span>
                    </td>
                    <td className="py-2 pr-2">
                      <span className={r.injuryRisk > 50 ? "font-bold text-red-300" : ""}>
                        {r.injuryRisk}
                      </span>
                    </td>
                    <td className="py-2 pr-2">{r.morale}</td>
                    <td className="py-2">{r.sharpness}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.results.some((r) => r.warnings.length > 0) && (
            <ul className="mt-3 space-y-1 text-sm text-amber-200">
              {report.results
                .flatMap((r) => r.warnings.map((w) => `${r.playerName}: ${w}`))
                .map((w) => (
                  <li key={w}><RWarning size={14} /> {w}</li>
                ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}

export default function TrainingPage() {
  return (
    <GameLegacyWrapper title="Latihan">
      <TrainingPageInner />
    </GameLegacyWrapper>
  );
}
