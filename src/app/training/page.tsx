"use client";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";


import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadCareer, saveCareer } from "@/lib/store/career-store";
import { getPlayersByClub } from "@/lib/data/loader";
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

function TrainingPageInner() {
  const [loading, setLoading] = useState(true);
  const [career, setCareer] = useState<CareerState | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [squadNote, setSquadNote] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<TrainingSchedule>(() => defaultSchedule());
  const [report, setReport] = useState<TrainingWeekReport | null>(null);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const c = loadCareer();
        setCareer(c ?? null);
        if (c) {
          setSchedule(c.trainingSchedule ?? defaultSchedule());
          try {
            const squad = await getPlayersByClub(c.contract.clubId);
            if (Array.isArray(squad) && squad.length > 0) {
              setPlayers(squad);
            } else {
              setSquadNote(
                "Data skuad belum tersedia — loader pemain (Impl-1) belum siap atau klub ini belum punya pemain di database. Jadwal tetap bisa disusun; minggu latihan membutuhkan skuad.",
              );
            }
          } catch {
            setSquadNote(
              "Data skuad belum bisa dimuat — loader pemain (Impl-1) belum siap. Jadwal tetap bisa disusun; minggu latihan membutuhkan skuad.",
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
    setSchedule((prev) => ({
      ...prev,
      [day]: [
        ...prev[day],
        {
          id: newSessionId(),
          category: "technical",
          focus: first.name,
          intensity: 2,
          durationMin: 60,
        },
      ],
    }));
    setReport(null);
  };

  const removeSession = (day: WeekDay, id: string) => {
    setSchedule((prev) => ({
      ...prev,
      [day]: prev[day].filter((s) => s.id !== id),
    }));
    setReport(null);
  };

  const resetSchedule = () => {
    setSchedule(defaultSchedule());
    setReport(null);
    setMessage("Jadwal direset ke jadwal default (Senin Recovery … Minggu Recovery).");
  };

  const saveSchedule = () => {
    if (!career) return;
    const next: CareerState = { ...career, trainingSchedule: schedule };
    saveCareer(next);
    setCareer(next);
    setMessage("Jadwal latihan tersimpan ke karier aktif.");
  };

  const runWeek = async () => {
    if (!career || players.length === 0 || running) return;
    setRunning(true);
    setMessage(null);
    try {
      // Seed deterministik per minggu: minggu yang sama + jadwal yang sama
      // selalu memberi hasil yang sama.
      const seed = career.week * 7919 + 17;
      // Teruskan state perkembangan tersimpan supaya kelelahan, cedera, dan
      // kebugaran/moral/ketajaman menumpuk antar minggu, bukan dihitung ulang
      // dari data dasar pemain setiap minggu.
      const result = applyTrainingWeek(
        schedule,
        players,
        seed,
        career.playerDevelopment ?? {},
      );

      // Persist hasil minggu ini ke career.playerDevelopment per pemain:
      // fitness, morale, sharpness, fatigue, dan sisa minggu cedera ditulis
      // dari hasil minggu ini; attributeGains bersifat KUMULATIF — kenaikan
      // minggu ini ditambahkan ke nilai yang sudah ada, bukan ditimpa dari nol.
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
      const nextWeek = Math.min(career.week + 1, 52);
      const next: CareerState = {
        ...career,
        trainingSchedule: schedule,
        playerDevelopment,
        week: nextWeek,
        log,
      };
      saveCareer(next);
      setCareer(next);
      setReport(result);
      setMessage(
        `Minggu latihan ${career.week} selesai dan tersimpan. Karier kini di minggu ${nextWeek}.`,
      );
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <main className="cl-fade-up mx-auto max-w-6xl px-4 py-10">
        <div className="cl-card-static p-8 text-center">
          <p className="text-lg font-bold">Memuat data latihan…</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">Jadwal dan skuad klubmu sedang dimuat.</p>
        </div>
      </main>
    );
  }

  if (!career) {
    return (
      <main className="cl-fade-up mx-auto max-w-4xl px-4 py-10">
        <p className="cl-eyebrow">Latihan Mingguan</p>
        <h1 className="cl-display mt-2 text-4xl sm:text-[2.75rem]">Latihan</h1>
        <p className="mt-2 text-[var(--cl-text-2)]">
          Belum ada karier aktif. Buat pelatih dan pilih klub dulu, lalu susun
          jadwal latihan mingguan untuk skuadmu — latihan yang diatur di sini
          benar-benar memengaruhi atribut, kebugaran, kelelahan, dan risiko
          cedera pemain.
        </p>
        <Link
          href="/creator"
          className="cl-btn-primary mt-6"
        >
          Buat Pelatih
        </Link>
      </main>
    );
  }

  return (
    <main className="cl-fade-up mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="cl-eyebrow">Latihan Mingguan · Minggu {career.week}</p>
          <h1 className="cl-display text-4xl sm:text-[2.75rem]">Latihan</h1>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            {career.manager.name} · Minggu {career.week} · {players.length}{" "}
            pemain di skuad · Semua angka latihan adalah mekanik game, bukan
            data medis.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={resetSchedule}
            className="cl-btn-ghost"
          >
            Reset ke Default
          </button>
          <button
            onClick={saveSchedule}
            className="cl-btn-ghost"
          >
            Simpan Jadwal
          </button>
          <button
            onClick={runWeek}
            disabled={players.length === 0 || running}
            title={
              players.length === 0
                ? "Skuad belum tersedia — minggu latihan membutuhkan data pemain"
                : undefined
            }
            className="cl-btn-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {running ? "Menjalankan…" : "Jalankan Minggu Latihan"}
          </button>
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

      {/* Ringkasan beban mingguan */}
      <section className="cl-card-static mt-6 p-4">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="text-lg font-bold">Ringkasan Minggu Ini</h2>
          {riskBadge(assessment.riskLevel)}
          <span className="text-sm text-[var(--cl-text-2)]">
            Beban: <strong className="text-white">{assessment.totalLoad}</strong>
          </span>
          <span className="text-sm text-[var(--cl-text-2)]">
            Recovery:{" "}
            <strong className="text-white">{assessment.recoveryMinutes} mnt</strong>
          </span>
          <span className="text-sm text-[var(--cl-text-2)]">
            Sesi: <strong className="text-white">{assessment.sessionCount}</strong>
          </span>
          <span className="text-sm text-[var(--cl-text-2)]">
            Variasi drill:{" "}
            <strong className="text-white">{assessment.distinctDrills}</strong>
          </span>
        </div>
        {assessment.warnings.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-amber-200">
            {assessment.warnings.map((w) => (
              <li key={w}>⚠ {w}</li>
            ))}
          </ul>
        )}
        {assessment.warnings.length === 0 && (
          <p className="mt-3 text-sm text-[var(--cl-pitch-bright)]">
            Jadwal terlihat seimbang — beban dan recovery terjaga.
          </p>
        )}
      </section>

      {/* Editor jadwal mingguan */}
      <section className="mt-6 grid gap-4 md:grid-cols-2">
        {WEEK_DAYS.map((day) => (
          <article key={day} className="cl-card-static p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-bold">{day}</h3>
                <p className="text-xs text-[var(--cl-text-2)]">{DAY_NOTES[day]}</p>
              </div>
              <button
                onClick={() => addSession(day)}
                className="rounded-md bg-[var(--cl-pitch)] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#28c465]"
              >
                + Tambah Sesi
              </button>
            </div>
            {schedule[day].length === 0 ? (
              <p className="mt-3 text-sm text-[var(--cl-text-3)]">
                {day === "Sabtu"
                  ? "Matchday — tidak ada sesi latihan."
                  : "Tidak ada sesi — hari libur latihan."}
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {schedule[day].map((s) => (
                  <li
                    key={s.id}
                    className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] p-3"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-[var(--cl-text-2)]">
                        Kategori
                        <select
                          value={s.category}
                          onChange={(e) =>
                            changeCategory(
                              day,
                              s.id,
                              e.target.value as TrainingCategory,
                            )
                          }
                          className="cl-input mt-1 w-full"
                        >
                          {(Object.keys(CATEGORY_LABELS) as TrainingCategory[]).map(
                            (c) => (
                              <option key={c} value={c}>
                                {CATEGORY_LABELS[c]}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <label className="text-xs text-[var(--cl-text-2)]">
                        Fokus drill
                        <select
                          value={s.focus}
                          onChange={(e) =>
                            updateSession(day, s.id, { focus: e.target.value })
                          }
                          className="cl-input mt-1 w-full"
                        >
                          {DRILLS_BY_CATEGORY[s.category].map((d) => (
                            <option key={d.id} value={d.name}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs text-[var(--cl-text-2)]">
                        Intensitas
                        <select
                          value={s.intensity}
                          onChange={(e) =>
                            updateSession(day, s.id, {
                              intensity: Number(e.target.value) as 1 | 2 | 3,
                            })
                          }
                          className="cl-input mt-1 w-full"
                        >
                          {INTENSITY_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs text-[var(--cl-text-2)]">
                        Durasi (menit)
                        <select
                          value={s.durationMin}
                          onChange={(e) =>
                            updateSession(day, s.id, {
                              durationMin: Number(e.target.value),
                            })
                          }
                          className="cl-input mt-1 w-full"
                        >
                          {DURATION_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m} menit
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs text-[var(--cl-text-2)]">
                        Intensitas: {INTENSITY_LABELS[s.intensity]} ·{" "}
                        {s.durationMin} mnt
                      </span>
                      <button
                        onClick={() => removeSession(day, s.id)}
                        className="rounded-lg border border-red-500/40 px-2.5 py-1 text-xs font-bold text-red-300 hover:bg-red-500/10"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </section>

      {/* Laporan hasil minggu latihan */}
      {report && (
        <section className="cl-card-static mt-6 p-4">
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
                  <th className="py-2 pr-2">Fitness</th>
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
                  <li key={w}>⚠ {w}</li>
                ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}

// INTEGRATE-A: bungkus halaman legacy di dalam shell game — tombol
// "Back to Title" konsisten. Logika halaman TIDAK diubah.
export default function TrainingPage() {
  return (
    <GameLegacyWrapper title="Latihan">
      <TrainingPageInner />
    </GameLegacyWrapper>
  );
}
