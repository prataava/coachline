// COACHLINE — Legends Collection: layar koleksi game (fullscreen, landscape).
// Wave B2-F rebuild: kartu Legends premium EMAS (bentuk kartu EA FC —
// hanya bentuk, aset original), filter = komponen UI game (GameSelect /
// GameTabs), detail dengan gambar + SATU tautan sumber, satu tombol
// kembali (global shell saja). Semua rating berlabel "Estimasi game" —
// bukan data resmi. Data legenda tidak diubah (hanya format tampilan).
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildClassicMatchConfig,
  buildLegendsXIClassicConfig,
  filterLegends,
  getSquad,
  legendCountries,
  legendsXI,
} from "@/lib/data/legends";
import type { MatchConfig } from "@/lib/engine/live/types";
import type {
  HistoricalSquad,
  Legend,
  LegendCategory,
} from "@/lib/data/legends/types";
import { LEGEND_CATEGORIES } from "@/lib/data/legends/types";
import { formatAchievement, joinWithSpaces } from "@/lib/game/format";
import { useRouter } from "next/navigation";
import { newMatchId, saveMatchConfig } from "@/lib/play/match-store";
import ClassicMatchArena from "./ClassicMatchArena";
import { LegendGoldCard } from "./LegendGoldCard";
import { ClubCrest } from "@/components/game/identity";
import PlayerAvatar from "@/components/PlayerAvatar";
import { clubColours, clubCrestStyle } from "@/lib/game/club-colours";
import { GameSelect, GameTabs } from "@/components/game/ui-kit";
import "./legends.css";

type Tab = "legends" | "squads" | "classic";

const POSITION_LABEL: Record<string, string> = {
  GK: "Kiper",
  DF: "Bek",
  MF: "Gelandang",
  FW: "Penyerang",
};

export default function LegendsCollection({
  legends,
  squads,
}: {
  legends: Legend[];
  squads: HistoricalSquad[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("legends");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<LegendCategory | "">("");
  const [position, setPosition] = useState<Legend["position"] | "">("");
  const [country, setCountry] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(legends[0]?.id ?? null);
  const [selectedSquadId, setSelectedSquadId] = useState<string>(squads[0]?.id ?? "");
  const [classicMode, setClassicMode] = useState<"squads" | "legends-xi">("squads");
  const [homeSquadId, setHomeSquadId] = useState(squads[0]?.id ?? "");
  const [awaySquadId, setAwaySquadId] = useState(squads[1]?.id ?? "");
  const [duration, setDuration] = useState(20);
  const [difficulty, setDifficulty] = useState<MatchConfig["difficulty"]>("semipro");
  const [arenaConfig, setArenaConfig] = useState<MatchConfig | null>(null);
  const [arenaKey, setArenaKey] = useState(0);
  /** ID hasil untuk arena yang sedang berjalan (L1: hasil disimpan per ID ini). */
  const [arenaMatchId, setArenaMatchId] = useState<string | null>(null);

  // Penanda hidrasi untuk E2E: tombol tab tidak merespons sebelum React
  // terhidrasi (SSR), jadi test menunggu atribut ini sebelum mengklik.
  useEffect(() => {
    document.documentElement.setAttribute("data-legends-hydrated", "1");
  }, []);

  const filtered = useMemo(
    () => filterLegends({ category, position, country, query }),
    [category, position, country, query],
  );
  const selected = legends.find((l) => l.id === selectedId) ?? null;
  // Bila file foto legenda terpilih gagal dimuat, kembali ke avatar
  // pengganti (jangan biarkan <img> rusak); reset tiap ganti pilihan.
  const [detailImgFailed, setDetailImgFailed] = useState(false);
  useEffect(() => {
    setDetailImgFailed(false);
  }, [selectedId]);
  const selectedSquad = squads.find((s) => s.id === selectedSquadId) ?? null;
  const countries = useMemo(() => legendCountries(), []);
  const xi1 = useMemo(() => legendsXI(1), []);
  const xi2 = useMemo(() => legendsXI(2), []);

  /** SATU tautan sumber untuk detail legenda (deduplikasi URL prestasi). */
  const detailSource = useMemo(() => {
    if (!selected) return null;
    const wiki = selected.achievements.find((a) =>
      a.sourceUrl.includes("wikipedia.org"),
    );
    const first = wiki ?? selected.achievements[0];
    return first ? { url: first.sourceUrl, label: first.source } : null;
  }, [selected]);

  /** Bangun konfigurasi Classic Match dari pilihan saat ini (atau null bila belum valid). */
  function buildClassicConfig(): MatchConfig | null {
    if (classicMode === "legends-xi") {
      return buildLegendsXIClassicConfig({ durationMinutes: duration, difficulty });
    }
    const home = getSquad(homeSquadId);
    const away = getSquad(awaySquadId);
    if (!home || !away || home.id === away.id) return null;
    return buildClassicMatchConfig(home, away, { durationMinutes: duration, difficulty });
  }

  function startClassic() {
    const cfg = buildClassicConfig();
    if (!cfg) return;
    // L1: tiap arena baru dapat matchId sendiri + config tersimpan, agar
    // hasil full-time bisa disimpan (dan di-replay) oleh arena.
    const matchId = newMatchId();
    saveMatchConfig(matchId, { ...cfg, source: "classic" });
    setArenaMatchId(matchId);
    setArenaConfig(cfg);
    setArenaKey((k) => k + 1);
  }

  /**
   * Mainkan Classic Match di match shell utama (/match/[id], Coach Mode).
   * INTEGRATE-B: config membawa `players` eksplisit (legenda/historis),
   * jadi match shell memakainya apa adanya — nama benar, tanpa pemain
   * sintetis bernama ID.
   */
  function playClassicInShell() {
    const cfg = buildClassicConfig();
    if (!cfg) return;
    const matchId = newMatchId();
    saveMatchConfig(matchId, { ...cfg, source: "quick" });
    router.push(`/match/${matchId}`);
  }

  return (
    <div className="min-h-screen bg-night-900 text-zinc-100" data-testid="legends-page">
      <header className="border-b border-night-600 bg-night-800 px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            {/* <a> biasa (bukan Next Link): koleksi ini juga hidup di dalam
                shell game di URL "/" — Link ke URL yang sama tidak
                me-remount shell sehingga klik tidak terlihat hasilnya. */}
            <a href="/" className="text-sm font-bold text-pitch-400 hover:underline" data-testid="legends-back">
              ← Kembali
            </a>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-white">Football Legends Collection</h1>
            <p className="mt-0.5 text-sm text-zinc-400">
              {legends.length} legenda · {squads.length} skuad historis · data bersumber, rating = estimasi game
            </p>
          </div>
        </div>
        <nav className="mx-auto mt-4 flex max-w-7xl gap-2" aria-label="Tab Legends">
          <GameTabs
            tabs={[
              { id: "legends", label: "Koleksi Legenda" },
              { id: "squads", label: "Skuad Historis" },
              { id: "classic", label: "Classic Match" },
            ]}
            active={tab}
            onChange={(id) => setTab(id as Tab)}
            testId="tab"
          />
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {tab === "legends" && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section>
              {/* Filter */}
              <div className="flex flex-wrap items-end gap-2">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari legenda… (mis. Pelé, Maradona)"
                  aria-label="Cari legenda"
                  data-testid="legend-search"
                  className="min-w-[220px] flex-1 rounded-xl border border-night-600 bg-night-800 px-3 py-2 text-sm text-white"
                />
                <GameSelect
                  label="Kategori"
                  options={[
                    { value: "", label: "Semua kategori" },
                    ...LEGEND_CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
                  ]}
                  value={category}
                  onChange={(v) => setCategory(v as LegendCategory | "")}
                  testId="legend-category-filter"
                />
                <GameSelect
                  label="Posisi"
                  options={[
                    { value: "", label: "Semua posisi" },
                    ...Object.entries(POSITION_LABEL).map(([v, l]) => ({ value: v, label: l })),
                  ]}
                  value={position}
                  onChange={(v) => setPosition(v as Legend["position"] | "")}
                  testId="legend-position-filter"
                />
                <GameSelect
                  label="Negara"
                  options={[
                    { value: "", label: "Semua negara" },
                    ...countries.map((c) => ({ value: c, label: c })),
                  ]}
                  value={country}
                  onChange={setCountry}
                  testId="legend-country-filter"
                />
              </div>
              <p className="mt-3 text-sm text-zinc-400" data-testid="legend-count">
                {filtered.length} legenda ditemukan
              </p>
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((l) => (
                  <li key={l.id}>
                    <LegendGoldCard
                      legend={l}
                      selected={selectedId === l.id}
                      onSelect={() => setSelectedId(l.id)}
                    />
                  </li>
                ))}
                {filtered.length === 0 && (
                  <li className="text-sm text-zinc-400">Tidak ada legenda yang cocok dengan filter.</li>
                )}
              </ul>
              <p className="mt-3 text-xs text-zinc-500">OVR = rating estimasi game, bukan data resmi. Legenda berfoto memakai foto asli berlisensi (kredit tercantum di kartu dan panel detail); legenda tanpa foto memakai avatar pengganti (ilustrasi prosedural), bukan foto.</p>
            </section>

            {/* Detail legenda */}
            <aside className="rounded-2xl border border-night-600 bg-night-800 p-5 lg:sticky lg:top-4 lg:self-start" data-testid="legend-detail">
              {selected ? (
                <>
                  <div className="flex gap-4">
                    {selected.photoUrl && !detailImgFailed ? (
                      <div className="shrink-0">
                        <img
                          src={selected.photoUrl}
                          alt={`Foto ${selected.name}`}
                          width={112}
                          height={140}
                          loading="lazy"
                          decoding="async"
                          onError={() => setDetailImgFailed(true)}
                          style={{
                            width: 112,
                            height: 140,
                            objectFit: "cover",
                            objectPosition: "top",
                            display: "block",
                            borderRadius: 12,
                          }}
                        />
                        {selected.photoCredit ? (
                          <p className="mt-1 max-w-[112px] text-center text-[10px] leading-snug text-zinc-500">
                            {selected.photoCredit}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <div className="shrink-0">
                        <PlayerAvatar
                          name={selected.name}
                          position={selected.position}
                          size={112}
                          showNote={false}
                        />
                        <p className="mt-1 max-w-[112px] text-center text-[10px] leading-snug text-zinc-500">
                          Foto belum tersedia — avatar pengganti
                        </p>
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-pitch-400">{selected.country} · {selected.era}</p>
                      <h2 className="mt-1 text-2xl font-black text-white">{selected.name}</h2>
                      {selected.fullName && <p className="text-sm text-zinc-400">{selected.fullName}</p>}
                      <p className="mt-2 text-sm text-zinc-300">
                        {POSITION_LABEL[selected.position]} ({selected.detail}) · Klub utama: {selected.mainClub}
                      </p>
                      <p className="mt-1 text-sm">
                        <span className="font-black text-amber-400">{selected.overall} OVR</span>{" "}
                        <span className="text-xs text-zinc-400">— estimasi game, bukan data resmi</span>
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 flex flex-wrap gap-1">
                    {selected.categories.map((c) => (
                      <span key={c} className="rounded-full bg-night-700 px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
                        {LEGEND_CATEGORIES.find((x) => x.id === c)?.label ?? c}
                      </span>
                    ))}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-300">{selected.bio}</p>
                  <h3 className="mt-4 text-sm font-bold text-white">Prestasi (dengan tahun + sumber)</h3>
                  <ul className="mt-2 space-y-2">
                    {selected.achievements.map((a, i) => (
                      <li key={i} className="rounded-xl bg-night-900 p-3 text-sm">
                        <span className="font-bold text-white">{formatAchievement(a.title, a.year)}</span>
                      </li>
                    ))}
                  </ul>
                  {detailSource && (
                    <p className="mt-3 text-sm">
                      <a href={detailSource.url} target="_blank" rel="noreferrer" className="text-pitch-400 underline">
                        {joinWithSpaces("Sumber:", detailSource.label)} ↗
                      </a>
                    </p>
                  )}
                  <p className="mt-3 text-xs text-zinc-500">
                    Status verifikasi: {selected.verification === "verified" ? "Terverifikasi" : selected.verification}.
                  </p>
                </>
              ) : (
                <p className="text-sm text-zinc-400">Pilih legenda untuk melihat detail.</p>
              )}
            </aside>
          </div>
        )}

        {tab === "squads" && (
          <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
            <section>
              <h2 className="text-lg font-bold text-white">Skuad Historis</h2>
              <ul className="mt-3 space-y-2">
                {squads.map((s) => {
                  const colours = clubColours(s.team);
                  const style = clubCrestStyle(s.team);
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedSquadId(s.id)}
                        data-testid={`squad-card-${s.id}`}
                        className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left ${selectedSquadId === s.id ? "border-pitch-500 bg-pitch-600/20" : "border-night-600 bg-night-800 hover:border-night-500"}`}
                      >
                        <ClubCrest
                          name={s.team}
                          primary={colours.primary}
                          secondary={colours.secondary}
                          shape={style.shape}
                          pattern={style.pattern}
                          size={40}
                        />
                        <span className="min-w-0">
                          <span className="block font-black text-white">{s.name}</span>
                          <span className="mt-1 block text-xs text-zinc-400">
                            {s.season} · Pelatih: {s.coach} · Formasi {s.formation}
                            {s.historicalFormation ? ` (historis ${s.historicalFormation})` : ""}
                          </span>
                          <span className="mt-1 block text-xs text-zinc-400">{s.competition}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="rounded-2xl border border-night-600 bg-night-800 p-5" data-testid="squad-detail">
              {selectedSquad ? (
                <>
                  <h2 className="text-xl font-black text-white">{selectedSquad.name}</h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    {selectedSquad.team} · {selectedSquad.season} · Pelatih {selectedSquad.coach} · Formasi {selectedSquad.formation}
                    {selectedSquad.historicalFormation ? ` (bentuk historis ${selectedSquad.historicalFormation})` : ""} · {selectedSquad.competition}
                  </p>
                  <h3 className="mt-4 text-sm font-bold text-white">Prestasi</h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {selectedSquad.honours.map((h, i) => (
                      <li key={i} className="text-zinc-300">
                        <span className="font-bold text-white">{formatAchievement(h.title, h.year)}</span>{" "}
                        <a href={h.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-pitch-400 underline">
                          {h.source} ↗
                        </a>
                      </li>
                    ))}
                  </ul>
                  <h3 className="mt-4 text-sm font-bold text-white">Starting XI</h3>
                  <ol className="mt-2 space-y-1 text-sm">
                    {selectedSquad.players.slice(0, 11).map((sp, i) => (
                      <li key={i} className="flex justify-between gap-2 rounded-lg bg-night-900 px-3 py-2">
                        <span className="text-zinc-200">
                          {sp.number ? `#${sp.number} ` : ""}{sp.name}
                          {sp.captain ? " (C)" : ""} <span className="text-zinc-500">— {sp.detail}</span>
                        </span>
                        <span className="font-bold text-pitch-400">{sp.position}</span>
                      </li>
                    ))}
                  </ol>
                  <h3 className="mt-4 text-sm font-bold text-white">Cadangan</h3>
                  <ol className="mt-2 space-y-1 text-sm">
                    {selectedSquad.players.slice(11).map((sp, i) => (
                      <li key={i} className="flex justify-between gap-2 rounded-lg bg-night-900 px-3 py-2">
                        <span className="text-zinc-200">
                          {sp.number ? `#${sp.number} ` : ""}{sp.name} <span className="text-zinc-500">— {sp.detail}</span>
                        </span>
                        <span className="font-bold text-pitch-400">{sp.position}</span>
                      </li>
                    ))}
                  </ol>
                  <h3 className="mt-4 text-sm font-bold text-white">Sumber arsip</h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {selectedSquad.sources.map((s, i) => (
                      <li key={i}>
                        <a href={s.url} target="_blank" rel="noreferrer" className="text-pitch-400 underline">{s.label} ↗</a>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-zinc-500">
                    Pemain historis tidak masuk skuad modern — data terpisah dari database musim 2026/27.
                  </p>
                </>
              ) : (
                <p className="text-sm text-zinc-400">Pilih skuad untuk melihat detail.</p>
              )}
            </section>
          </div>
        )}

        {tab === "classic" && (
          <div>
            {!arenaConfig ? (
              <section className="rounded-2xl border border-night-600 bg-night-800 p-5" data-testid="classic-setup">
                <h2 className="text-xl font-black text-white">Classic Match</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Pertandingan skuad historis vs skuad historis dengan match engine live COACHLINE.
                  Nama, posisi, dan rating estimasi legenda dipakai apa adanya.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setClassicMode("squads")}
                    data-testid="classic-mode-squads"
                    className={`rounded-xl px-4 py-2 text-sm font-bold ${classicMode === "squads" ? "bg-pitch-600 text-white" : "bg-night-700 text-zinc-300"}`}
                  >
                    Skuad Historis vs Skuad Historis
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassicMode("legends-xi")}
                    data-testid="classic-mode-legends-xi"
                    className={`rounded-xl px-4 py-2 text-sm font-bold ${classicMode === "legends-xi" ? "bg-pitch-600 text-white" : "bg-night-700 text-zinc-300"}`}
                  >
                    Legends XI vs Legends XI
                  </button>
                </div>

                {classicMode === "squads" ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <GameSelect
                      label="Tim Kandang"
                      options={squads.map((s) => ({ value: s.id, label: s.name }))}
                      value={homeSquadId}
                      onChange={setHomeSquadId}
                      testId="classic-home-select"
                    />
                    <GameSelect
                      label="Tim Tandang"
                      options={squads.map((s) => ({ value: s.id, label: s.name }))}
                      value={awaySquadId}
                      onChange={setAwaySquadId}
                      testId="classic-away-select"
                    />
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-night-900 p-4">
                      <p className="font-bold text-white">Legends XI</p>
                      <p className="mt-1 text-sm text-zinc-400">{xi1.players.map((l) => l.name).join(", ")}</p>
                    </div>
                    <div className="rounded-xl bg-night-900 p-4">
                      <p className="font-bold text-white">Legends XI II</p>
                      <p className="mt-1 text-sm text-zinc-400">{xi2.players.map((l) => l.name).join(", ")}</p>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <GameSelect
                    label="Durasi"
                    options={[
                      { value: "10", label: "2 × 5 menit" },
                      { value: "20", label: "2 × 10 menit" },
                      { value: "90", label: "2 × 45 menit" },
                    ]}
                    value={String(duration)}
                    onChange={(v) => setDuration(Number(v))}
                    testId="classic-duration-select"
                  />
                  <GameSelect
                    label="Kesulitan"
                    options={[
                      { value: "beginner", label: "Beginner" },
                      { value: "amateur", label: "Amateur" },
                      { value: "semipro", label: "Semi-Pro" },
                      { value: "professional", label: "Professional" },
                      { value: "worldclass", label: "World Class" },
                      { value: "legendary", label: "Legendary" },
                    ]}
                    value={difficulty}
                    onChange={(v) => setDifficulty(v as MatchConfig["difficulty"])}
                    testId="classic-difficulty-select"
                  />
                </div>
                {classicMode === "squads" && homeSquadId === awaySquadId && (
                  <p className="mt-3 text-sm font-bold text-amber-400">Pilih dua skuad yang berbeda.</p>
                )}
                <button
                  type="button"
                  onClick={startClassic}
                  disabled={classicMode === "squads" && homeSquadId === awaySquadId}
                  data-testid="start-classic"
                  className="mt-5 w-full rounded-xl bg-pitch-600 px-6 py-4 text-lg font-black text-white hover:bg-pitch-500 disabled:opacity-40"
                >
                  ▶ MULAI CLASSIC MATCH
                </button>
                <button
                  type="button"
                  onClick={playClassicInShell}
                  disabled={classicMode === "squads" && homeSquadId === awaySquadId}
                  data-testid="start-classic-shell"
                  className="mt-3 w-full rounded-xl border border-pitch-500 bg-pitch-600/10 px-6 py-3 text-base font-bold text-white hover:bg-pitch-600/20 disabled:opacity-40"
                >
                  Main di Match Shell (Coach Mode) →
                </button>
                <p className="mt-3 text-xs text-zinc-500">
                  Classic Match dimainkan di arena ini dengan engine live yang sama.
                  Tombol &ldquo;Main di Match Shell&rdquo; membuka pertandingan yang sama
                  di match shell utama (/match) — Coach Mode lengkap (taktik, tweak,
                  shout, pergantian) dengan nama legenda yang benar.
                </p>
              </section>
            ) : (
              <ClassicMatchArena
                key={arenaKey}
                config={arenaConfig}
                matchId={arenaMatchId ?? undefined}
                onExit={() => setArenaConfig(null)}
                onReplay={startClassic}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
