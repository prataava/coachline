// COACHLINE — Skuad (Impl-3).
// Lineup 11 starter di atas lapangan hijau (formasi dari taktik aktif,
// default 4-3-3 bila belum ada taktik), bangku cadangan, dan kondisi
// tiap pemain (atribut EFEKTIF = dasar + kenaikan latihan).
// Perubahan disimpan ke career store via saveCareer.

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getClub, getPlayersByClub } from "@/lib/data/loader";
import { loadCareer, saveCareer } from "@/lib/store/career-store";
import type { CareerState, Club, Player, PositionCode } from "@/lib/data/types";
import PlayerAvatar from "@/components/PlayerAvatar";
import {
  ATTRIBUTE_LABELS,
  POSITION_LABELS,
  effectiveAttributes,
  effectiveCondition,
} from "@/lib/data/player-query";
import {
  FORMATIONS,
  getRole,
  tacticSlots,
} from "@/lib/engine/tactical-engine";

type LineupDraft = Record<number, string | null>;

function emptyLineup(): LineupDraft {
  const l: LineupDraft = {};
  for (let i = 0; i < 11; i++) l[i] = null;
  return l;
}

function conditionTone(value: number): string {
  if (value >= 70) return "text-pitch-400";
  if (value >= 45) return "text-amber-400";
  return "text-red-400";
}

const btnPrimary =
  "rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400 disabled:cursor-not-allowed disabled:opacity-40";
const btnSecondary =
  "rounded-lg border border-night-600 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-night-700 disabled:cursor-not-allowed disabled:opacity-40";
const btnSmall =
  "rounded-md bg-pitch-500 px-2.5 py-1.5 text-xs font-bold text-night-900 transition hover:bg-pitch-400 disabled:cursor-not-allowed disabled:opacity-40";
const btnSmallGhost =
  "rounded-md border border-night-600 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-night-700 disabled:cursor-not-allowed disabled:opacity-40";

export default function SquadPage() {
  // Karier dimuat di useEffect (bukan di initializer useState) supaya render
  // server dan render klien pertama identik — menghindari hydration mismatch
  // (server tidak punya localStorage, klien punya).
  const [career, setCareer] = useState<CareerState | null>(null);
  const [mounted, setMounted] = useState(false);
  const [lineup, setLineup] = useState<LineupDraft>(() => emptyLineup());
  const [bench, setBench] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [squadFilter, setSquadFilter] = useState<PositionCode | "">("");
  const [squadQuery, setSquadQuery] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Skuad dimuat lazy (fetch file liga klub) — bukan impor statis.
  const [club, setClub] = useState<Club | undefined>(undefined);
  const [squad, setSquad] = useState<Player[]>([]);
  const [squadLoading, setSquadLoading] = useState(false);

  useEffect(() => {
    const c = loadCareer();
    setCareer(c);
    if (c) {
      setLineup(c.lineup);
      setBench(c.bench);
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!career) return;
    let cancelled = false;
    setSquadLoading(true);
    (async () => {
      try {
        const [foundClub, players] = await Promise.all([
          getClub(career.contract.clubId),
          getPlayersByClub(career.contract.clubId),
        ]);
        if (!cancelled) {
          setClub(foundClub);
          setSquad(players);
        }
      } catch {
        if (!cancelled) {
          setClub(undefined);
          setSquad([]);
          setNotice(
            "Data skuad gagal dimuat — periksa koneksi lalu muat ulang halaman.",
          );
        }
      } finally {
        if (!cancelled) setSquadLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [career]);
  const squadById = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);

  const activeTactic = useMemo(
    () =>
      career?.tactics.find((t) => t.id === career.activeTacticId) ??
      career?.tactics[0],
    [career],
  );
  const formation = useMemo(() => {
    if (!activeTactic) return FORMATIONS[0];
    const found = FORMATIONS.find((f) => f.id === activeTactic.formationId);
    return found ?? FORMATIONS[0];
  }, [activeTactic]);
  const slots = useMemo(
    () => (activeTactic ? tacticSlots(activeTactic) : FORMATIONS[0].slots),
    [activeTactic],
  );

  const isDirty = useMemo(() => {
    if (!career) return false;
    if (JSON.stringify(lineup) !== JSON.stringify(career.lineup)) return true;
    return JSON.stringify([...bench].sort()) !== JSON.stringify([...career.bench].sort());
  }, [career, lineup, bench]);

  if (!mounted) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-black text-white">Memuat Skuad…</h1>
        <p className="mt-3 text-zinc-300">
          Memuat data karier dan skuad klub Anda.
        </p>
      </main>
    );
  }

  if (!career) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-black text-white">Belum Ada Karier</h1>
        <p className="mt-3 text-zinc-300">
          Anda belum memulai karier sebagai pelatih, jadi belum ada skuad yang
          bisa dikelola. Skuad muncul setelah Anda membuat pelatih dan
          menandatangani kontrak dengan sebuah klub.
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          Langkahnya: buat identitas pelatih di Manager Creator, pilih liga
          dan klub, lalu tanda tangani kontrak. Setelah itu skuad klub Anda
          tampil di halaman ini.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/creator"
            className="rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400"
          >
            Buat Pelatih &amp; Mulai Karier
          </Link>
          <Link
            href="/players"
            className="rounded-lg border border-night-600 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-night-700"
          >
            Jelajahi Database Pemain
          </Link>
        </div>
      </main>
    );
  }

  const starters = Object.values(lineup).filter((id): id is string => id !== null);
  const starterSet = new Set(starters);
  const benchSet = new Set(bench);
  const unassigned = squad.filter((p) => !starterSet.has(p.id) && !benchSet.has(p.id));
  const avgOverall =
    starters.length > 0
      ? Math.round(
          starters.reduce((sum, id) => sum + (squadById.get(id)?.overall ?? 0), 0) /
            starters.length,
        )
      : 0;
  const lowFitness = starters.filter((id) => {
    const p = squadById.get(id);
    if (!p) return false;
    const dev = career.playerDevelopment[id];
    return effectiveCondition(p, dev).fitness < 60;
  }).length;

  const filteredSquad = squad.filter((p) => {
    if (squadFilter && p.position !== squadFilter) return false;
    if (squadQuery.trim() && !p.name.toLowerCase().includes(squadQuery.trim().toLowerCase())) return false;
    return true;
  });

  const selectedPlayer = selectedPlayerId ? squadById.get(selectedPlayerId) : undefined;
  const selectedDev = selectedPlayer ? career.playerDevelopment[selectedPlayer.id] : undefined;
  const selectedAttrs = selectedPlayer ? effectiveAttributes(selectedPlayer, selectedDev) : null;
  const selectedCondition = selectedPlayer ? effectiveCondition(selectedPlayer, selectedDev) : null;
  const selectedGains = selectedDev?.attributeGains ?? {};

  function assignToSlot(slotIndex: number, playerId: string) {
    const next: LineupDraft = { ...lineup };
    // Satu pemain hanya boleh di satu slot: pindahkan bila sudah starter.
    for (const key of Object.keys(next)) {
      if (next[Number(key)] === playerId) next[Number(key)] = null;
    }
    next[slotIndex] = playerId;
    setLineup(next);
    setBench((b) => b.filter((id) => id !== playerId));
    setNotice(null);
    setSavedAt(null);
  }

  function removeFromSlot(slotIndex: number) {
    const next = { ...lineup, [slotIndex]: null };
    setLineup(next);
    setSavedAt(null);
  }

  function toggleBench(playerId: string) {
    if (starterSet.has(playerId)) return;
    setBench((b) =>
      b.includes(playerId) ? b.filter((id) => id !== playerId) : [...b, playerId],
    );
    setSavedAt(null);
  }

  function autoFill() {
    const used = new Set<string>();
    const next: LineupDraft = {};
    const byOverall = [...squad].sort((a, b) => b.overall - a.overall);
    slots.forEach((slot, i) => {
      const pick =
        byOverall.find((p) => !used.has(p.id) && p.position === slot.position) ??
        byOverall.find((p) => !used.has(p.id));
      if (pick) {
        used.add(pick.id);
        next[i] = pick.id;
      } else {
        next[i] = null;
      }
    });
    setLineup(next);
    setBench((b) => b.filter((id) => !used.has(id)));
    setNotice("Lineup terisi otomatis dengan pemain rating tertinggi per posisi. Periksa lalu simpan.");
    setSavedAt(null);
  }

  function save() {
    if (!career) return;
    const updated: CareerState = { ...career, lineup: { ...lineup }, bench: [...bench] };
    saveCareer(updated);
    setCareer(updated);
    setSavedAt(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    setNotice(null);
  }

  function resetDraft() {
    if (!career) return;
    setLineup({ ...career.lineup });
    setBench([...career.bench]);
    setSelectedSlot(null);
    setNotice(null);
    setSavedAt(null);
  }

  const slotPlayer = (i: number) =>
    lineup[i] ? squadById.get(lineup[i] as string) : undefined;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-white">Skuad — {club?.name ?? "Klub tidak ditemukan"}</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {club
              ? `${formation.name} · Taktik aktif: ${activeTactic?.name ?? "—"} · Musim ${career.season} · Minggu ${career.week}`
              : "Klub di kontrak Anda tidak ditemukan di database. Pilih klub lain lewat menu Karier."}
            {activeTactic?.customSlots && " · Formasi kustom"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={autoFill} className={btnSecondary} disabled={squad.length === 0}>
            Isi Otomatis (Rating Tertinggi)
          </button>
          <button type="button" onClick={resetDraft} className={btnSecondary} disabled={!isDirty}>
            Batalkan Perubahan
          </button>
          <button type="button" onClick={save} className={btnPrimary} disabled={!isDirty}>
            Simpan Lineup &amp; Cadangan
          </button>
        </div>
      </div>

      {savedAt && (
        <p className="mt-3 rounded-lg bg-pitch-500/15 px-4 py-2 text-sm font-semibold text-pitch-300" role="status">
          Lineup &amp; cadangan tersimpan pukul {savedAt}.
        </p>
      )}
      {notice && (
        <p className="mt-3 rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-200" role="status">
          {notice}
        </p>
      )}
      {isDirty && (
        <p className="mt-3 text-sm text-amber-300">
          Ada perubahan yang belum disimpan. Klik “Simpan Lineup &amp; Cadangan” agar tersimpan di karier Anda.
        </p>
      )}

      {/* Ringkasan */}
      <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Starter terisi", `${starters.length}/11`],
          ["Rating rata-rata XI", starters.length > 0 ? String(avgOverall) : "—"],
          ["Cadangan", String(bench.length)],
          ["Starter kebugaran rendah", lowFitness > 0 ? `${lowFitness} pemain` : "Tidak ada"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-night-600 bg-night-800 px-4 py-3">
            <p className="text-xs text-zinc-400">{label}</p>
            <p className="mt-0.5 text-xl font-black tabular-nums text-white">{value}</p>
          </div>
        ))}
      </section>
      <p className="mt-2 text-xs text-zinc-500">
        Rating adalah estimasi game. “Kebugaran rendah” = kebugaran di bawah 60 — pertimbangkan istirahat atau ganti pemain lewat menu Latihan.
      </p>

      {squadLoading ? (
        <div className="mt-5 rounded-xl border border-night-600 bg-night-800 p-8 text-center">
          <p className="text-lg font-bold text-white">Memuat skuad…</p>
          <p className="mt-2 text-sm text-zinc-400">
            Data pemain {club?.name ?? "klub Anda"} sedang dimuat dari database
            musim 2026/27.
          </p>
        </div>
      ) : squad.length === 0 ? (
        <div className="mt-5 rounded-xl border border-night-600 bg-night-800 p-8 text-center">
          <p className="text-lg font-bold text-white">Skuad klub ini kosong di database</p>
          <p className="mt-2 text-sm text-zinc-400">
            Klub {club?.name ?? "ini"} belum memiliki data pemain terverifikasi
            musim 2026/27. Pilih klub lain lewat menu Karier, atau tunggu
            pembaruan data riset — kekurangan data tidak diisi dengan pemain
            karangan.
          </p>
          <Link href="/career" className="mt-4 inline-block rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900">
            Pilih Klub Lain
          </Link>
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-5">
          {/* Lapangan + lineup */}
          <section className="lg:col-span-3">
            <div className="rounded-xl border border-night-600 bg-night-800 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-white">Starting XI — {formation.name}</h2>
                <p className="text-xs text-zinc-400">
                  {selectedSlot === null
                    ? "Klik slot di lapangan untuk memilihnya, lalu pilih pemain dari daftar."
                    : `Slot ${selectedSlot + 1} (${slots[selectedSlot].detail}) dipilih — pilih pemain dari daftar untuk memasangnya.`}
                </p>
              </div>
              {/* Lapangan hijau */}
              <div
                className="relative mt-3 aspect-[4/5] w-full overflow-hidden rounded-2xl border border-pitch-700"
                style={{
                  background:
                    "repeating-linear-gradient(0deg, #15803d 0 12.5%, #16a34a 12.5% 25%)",
                }}
                role="group"
                aria-label={`Lapangan formasi ${formation.name}`}
              >
                {/* Garis lapangan */}
                <div className="pointer-events-none absolute inset-3 rounded-lg border-2 border-white/70" />
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70" />
                <div className="pointer-events-none absolute left-1/2 top-3 h-px w-full -translate-x-1/2 bg-white/70" />
                <div className="pointer-events-none absolute bottom-[12%] left-1/2 h-16 w-40 -translate-x-1/2 border-2 border-b-0 border-white/70" />
                <div className="pointer-events-none absolute left-1/2 top-[12%] h-16 w-40 -translate-x-1/2 border-2 border-t-0 border-white/70" />
                {slots.map((slot, i) => {
                  const p = slotPlayer(i);
                  const role = activeTactic?.roles[i] ? getRole(activeTactic.roles[i]) : undefined;
                  const isSelected = selectedSlot === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedSlot(isSelected ? null : i)}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-xl px-2 py-1.5 text-center shadow-lg transition ${
                        isSelected
                          ? "bg-amber-400 text-night-900 ring-2 ring-white"
                          : p
                            ? "bg-night-900/90 text-white ring-1 ring-pitch-400 hover:ring-2 hover:ring-pitch-300"
                            : "bg-night-900/70 text-zinc-300 ring-1 ring-dashed ring-white/60 hover:bg-night-900"
                      }`}
                      style={{ left: `${slot.x}%`, top: `${100 - slot.y}%`, minWidth: 76 }}
                      aria-label={`Slot ${i + 1} ${slot.detail}${p ? `: ${p.name}` : " (kosong)"}`}
                    >
                      <span className="block text-[10px] font-bold uppercase tracking-wide opacity-80">
                        {slot.detail}{role ? ` · ${role.name}` : ""}
                      </span>
                      <span className="block max-w-[110px] truncate text-xs font-bold">
                        {p ? p.name : "Kosong"}
                      </span>
                      {p && (
                        <span className="block text-[11px] font-semibold tabular-nums opacity-90">
                          OVR {p.overall}
                          {(() => {
                            const dev = career.playerDevelopment[p.id];
                            const fit = effectiveCondition(p, dev).fitness;
                            return ` · Fit ${fit}`;
                          })()}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Slot terpilih */}
              {selectedSlot !== null && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-night-700 px-3 py-2">
                  <p className="text-sm text-zinc-200">
                    Slot {selectedSlot + 1} — {slots[selectedSlot].detail} (
                    {POSITION_LABELS[slots[selectedSlot].position]})
                    {slotPlayer(selectedSlot)
                      ? `: ${slotPlayer(selectedSlot)?.name}`
                      : ": kosong"}
                  </p>
                  {slotPlayer(selectedSlot) && (
                    <button type="button" onClick={() => removeFromSlot(selectedSlot)} className={btnSmallGhost}>
                      Lepas dari Slot
                    </button>
                  )}
                  <button type="button" onClick={() => setSelectedSlot(null)} className={btnSmallGhost}>
                    Tutup
                  </button>
                </div>
              )}
              {starters.length < 11 && (
                <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                  Lineup belum lengkap ({starters.length}/11 starter). Slot
                  kosong tidak bisa dimainkan — isi dengan pemain dari daftar
                  atau gunakan “Isi Otomatis”.
                </p>
              )}
            </div>

            {/* Bangku cadangan */}
            <div className="mt-5 rounded-xl border border-night-600 bg-night-800 p-4">
              <h2 className="text-lg font-bold text-white">
                Bangku Cadangan ({bench.length})
              </h2>
              {bench.length === 0 ? (
                <p className="mt-2 text-sm text-zinc-400">
                  Belum ada pemain cadangan. Cadangan dipilih dari daftar
                  skuad di kanan — klik “Cadangkan” pada pemain yang tidak
                  masuk starting XI.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {bench.map((id) => {
                    const p = squadById.get(id);
                    if (!p) return null;
                    const cond = effectiveCondition(p, career.playerDevelopment[id]);
                    return (
                      <li key={id} className="flex items-center gap-3 rounded-lg bg-night-700 px-3 py-2">
                        <PlayerAvatar name={p.name} position={p.position} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-white">
                            {p.name} · {p.detail}
                          </p>
                          <p className="text-xs text-zinc-400">
                            OVR {p.overall} · Kebugaran {cond.fitness} · Moral {cond.morale}
                          </p>
                        </div>
                        <button type="button" onClick={() => toggleBench(id)} className={btnSmallGhost}>
                          Hapus dari Cadangan
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* Daftar skuad */}
          <section className="lg:col-span-2">
            <div className="rounded-xl border border-night-600 bg-night-800 p-4">
              <h2 className="text-lg font-bold text-white">
                Daftar Skuad ({filteredSquad.length} dari {squad.length})
              </h2>
              <div className="mt-3 flex gap-2">
                <input
                  type="search"
                  className="min-w-0 flex-1 rounded-lg border border-night-600 bg-night-700 px-3 py-2 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-pitch-500"
                  placeholder="Cari nama pemain…"
                  value={squadQuery}
                  onChange={(e) => setSquadQuery(e.target.value)}
                />
                <select
                  className="rounded-lg border border-night-600 bg-night-700 px-2 py-2 text-sm text-white outline-none focus:border-pitch-500"
                  value={squadFilter}
                  onChange={(e) => setSquadFilter(e.target.value as PositionCode | "")}
                  aria-label="Filter posisi"
                >
                  <option value="">Semua</option>
                  <option value="GK">GK</option>
                  <option value="DF">DF</option>
                  <option value="MF">MF</option>
                  <option value="FW">FW</option>
                </select>
              </div>
              {filteredSquad.length === 0 ? (
                <p className="mt-4 text-sm text-zinc-400">
                  Tidak ada pemain skuad yang cocok dengan pencarian/filter ini.
                  Hapus kata kunci atau ubah filter posisi.
                </p>
              ) : (
                <ul className="mt-3 max-h-[560px] space-y-2 overflow-y-auto pr-1">
                  {filteredSquad.map((p) => {
                    const cond = effectiveCondition(p, career.playerDevelopment[p.id]);
                    const isStarter = starterSet.has(p.id);
                    const isBench = benchSet.has(p.id);
                    const slotIndex = Object.entries(lineup).find(([, id]) => id === p.id);
                    return (
                      <li
                        key={p.id}
                        className={`rounded-lg border px-3 py-2 ${
                          selectedPlayerId === p.id
                            ? "border-pitch-500 bg-night-700"
                            : "border-night-600 bg-night-700/60"
                        }`}
                      >
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 text-left"
                          onClick={() => setSelectedPlayerId(selectedPlayerId === p.id ? null : p.id)}
                        >
                          <PlayerAvatar name={p.name} position={p.position} size={40} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-white">
                              {p.name}
                              {p.number !== null ? ` #${p.number}` : ""}
                            </span>
                            <span className="block text-xs text-zinc-400">
                              {p.detail} · OVR {p.overall} · Pot {p.potential} · {formatAge(p.age)}
                            </span>
                            <span className="block text-xs">
                              <span className={conditionTone(cond.fitness)}>Fit {cond.fitness}</span>
                              <span className="text-zinc-500"> · </span>
                              <span className={conditionTone(cond.morale)}>Mor {cond.morale}</span>
                              <span className="text-zinc-500"> · </span>
                              <span className={conditionTone(cond.sharpness)}>Tajam {cond.sharpness}</span>
                            </span>
                          </span>
                          <span className="shrink-0 rounded-md bg-night-600 px-2 py-1 text-xs font-bold text-pitch-300">
                            {isStarter
                              ? `Starter S${slotIndex ? Number(slotIndex[0]) + 1 : ""}`
                              : isBench
                                ? "Cadangan"
                                : "Tidak main"}
                          </span>
                        </button>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={btnSmall}
                            disabled={selectedSlot === null}
                            onClick={() => selectedSlot !== null && assignToSlot(selectedSlot, p.id)}
                            title={selectedSlot === null ? "Pilih dulu slot di lapangan" : `Pasang ke slot ${selectedSlot + 1}`}
                          >
                            {selectedSlot === null
                              ? "Pilih Slot Dulu"
                              : `Pasang ke Slot ${selectedSlot + 1}`}
                          </button>
                          <button
                            type="button"
                            className={btnSmallGhost}
                            disabled={isStarter}
                            onClick={() => toggleBench(p.id)}
                          >
                            {isBench ? "Hapus dari Cadangan" : "Cadangkan"}
                          </button>
                          <Link
                            href={`/players/${encodeURIComponent(p.id)}`}
                            className="rounded-md border border-night-600 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-night-700"
                          >
                            Profil Lengkap
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Detail pemain terpilih */}
            {selectedPlayer && selectedAttrs && selectedCondition && (
              <div className="mt-5 rounded-xl border border-night-600 bg-night-800 p-4">
                <h3 className="text-base font-bold text-white">
                  {selectedPlayer.name} — Atribut Efektif
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Atribut efektif = dasar + kenaikan latihan. Nilai adalah
                  estimasi game; angka +hijau adalah kenaikan dari latihan.
                </p>
                <div className="mt-3 space-y-2">
                  {(
                    ["passing", "finishing", "tackling", "pace", "stamina", "decisions"] as const
                  ).map((k) => (
                    <div key={k} className="flex items-center gap-3">
                      <span className="w-36 truncate text-sm text-zinc-300">{ATTRIBUTE_LABELS[k]}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-night-600">
                        <div className="h-full rounded-full bg-pitch-500" style={{ width: `${selectedAttrs[k]}%` }} />
                      </div>
                      <span className="w-8 text-right text-sm font-bold tabular-nums text-white">{selectedAttrs[k]}</span>
                      {selectedGains[k] ? (
                        <span className="w-8 text-right text-xs font-bold text-pitch-400">+{selectedGains[k]}</span>
                      ) : (
                        <span className="w-8" />
                      )}
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-sm text-zinc-300">
                  Kebugaran {selectedCondition.fitness} · Moral {selectedCondition.morale} · Ketajaman {selectedCondition.sharpness}
                  {selectedDev?.injuryWeeksLeft ? ` · Cedera ${selectedDev.injuryWeeksLeft} minggu lagi` : " · Fit"}
                </p>
                <Link
                  href={`/players/${encodeURIComponent(selectedPlayer.id)}`}
                  className="mt-3 inline-block rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-pitch-400"
                >
                  Lihat Profil &amp; Rekomendasi Latihan
                </Link>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function formatAge(age: number | null): string {
  return age === null ? "umur tdk tersedia" : `${age} thn`;
}
