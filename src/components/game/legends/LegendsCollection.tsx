// COACHLINE — Legends Collection: layar koleksi game (fullscreen, landscape).
//
// Browse + filter kategori/posisi/era/negara, detail legenda (prestasi +
// sumber + tahun), skuad historis, dan launcher Classic Match.
// Semua rating berlabel "Estimasi game" — bukan data resmi.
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
import { useRouter } from "next/navigation";
import { newMatchId, saveMatchConfig } from "@/lib/play/match-store";
import ClassicMatchArena from "./ClassicMatchArena";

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
  const selectedSquad = squads.find((s) => s.id === selectedSquadId) ?? null;
  const countries = useMemo(() => legendCountries(), []);
  const xi1 = useMemo(() => legendsXI(1), []);
  const xi2 = useMemo(() => legendsXI(2), []);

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
            <h1 className="text-2xl font-black tracking-tight text-white">Football Legends Collection</h1>
            <p className="mt-0.5 text-sm text-zinc-400">
              {legends.length} legenda · {squads.length} skuad historis · data bersumber, rating = estimasi game
            </p>
          </div>
          <a href="/" className="rounded-xl bg-night-700 px-4 py-2 text-sm font-semibold text-white hover:bg-night-600">
            ← Menu Utama
          </a>
        </div>
        <nav className="mx-auto mt-4 flex max-w-7xl gap-2" aria-label="Tab Legends">
          {(
            [
              ["legends", "Koleksi Legenda"],
              ["squads", "Skuad Historis"],
              ["classic", "Classic Match"],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              data-testid={`tab-${id}`}
              className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === id ? "bg-pitch-600 text-white" : "bg-night-700 text-zinc-300 hover:bg-night-600"}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {tab === "legends" && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section>
              {/* Filter */}
              <div className="flex flex-wrap gap-2">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari legenda… (mis. Pelé, Maradona)"
                  aria-label="Cari legenda"
                  data-testid="legend-search"
                  className="min-w-[220px] flex-1 rounded-xl border border-night-600 bg-night-800 px-3 py-2 text-sm text-white"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as LegendCategory | "")}
                  aria-label="Filter kategori"
                  data-testid="legend-category-filter"
                  className="rounded-xl border border-night-600 bg-night-800 px-3 py-2 text-sm"
                >
                  <option value="">Semua kategori</option>
                  {LEGEND_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value as Legend["position"] | "")}
                  aria-label="Filter posisi"
                  data-testid="legend-position-filter"
                  className="rounded-xl border border-night-600 bg-night-800 px-3 py-2 text-sm"
                >
                  <option value="">Semua posisi</option>
                  {Object.entries(POSITION_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  aria-label="Filter negara"
                  data-testid="legend-country-filter"
                  className="rounded-xl border border-night-600 bg-night-800 px-3 py-2 text-sm"
                >
                  <option value="">Semua negara</option>
                  {countries.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <p className="mt-3 text-sm text-zinc-400" data-testid="legend-count">
                {filtered.length} legenda ditemukan
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(l.id)}
                      data-testid={`legend-card-${l.id}`}
                      className={`w-full rounded-2xl border p-4 text-left ${selectedId === l.id ? "border-pitch-500 bg-pitch-600/20" : "border-night-600 bg-night-800 hover:border-night-500"}`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-base font-black text-white">{l.name}</span>
                        <span className="rounded-lg bg-night-900 px-2 py-1 text-xs font-black text-pitch-400" title="Overall — estimasi game, bukan data resmi">
                          {l.overall} OVR*
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-zinc-400">
                        {POSITION_LABEL[l.position]} · {l.detail} · {l.country} · {l.era}
                      </span>
                      <span className="mt-1 block text-xs text-zinc-400">{l.mainClub}</span>
                      <span className="mt-2 flex flex-wrap gap-1">
                        {l.categories.slice(0, 3).map((c) => (
                          <span key={c} className="rounded-full bg-night-700 px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
                            {LEGEND_CATEGORIES.find((x) => x.id === c)?.label ?? c}
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                ))}
                {filtered.length === 0 && (
                  <li className="text-sm text-zinc-400">Tidak ada legenda yang cocok dengan filter.</li>
                )}
              </ul>
              <p className="mt-3 text-xs text-zinc-500">* OVR = rating estimasi game, bukan data resmi.</p>
            </section>

            {/* Detail legenda */}
            <aside className="rounded-2xl border border-night-600 bg-night-800 p-5 lg:sticky lg:top-4 lg:self-start" data-testid="legend-detail">
              {selected ? (
                <>
                  <p className="text-xs font-bold uppercase tracking-wide text-pitch-400">{selected.country} · {selected.era}</p>
                  <h2 className="mt-1 text-2xl font-black text-white">{selected.name}</h2>
                  {selected.fullName && <p className="text-sm text-zinc-400">{selected.fullName}</p>}
                  <p className="mt-2 text-sm text-zinc-300">
                    {POSITION_LABEL[selected.position]} ({selected.detail}) · Klub utama: {selected.mainClub}
                  </p>
                  <p className="mt-1 text-sm">
                    <span className="font-black text-pitch-400">{selected.overall} OVR</span>{" "}
                    <span className="text-xs text-zinc-400">— estimasi game, bukan data resmi</span>
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-300">{selected.bio}</p>
                  <h3 className="mt-4 text-sm font-bold text-white">Prestasi (dengan tahun + sumber)</h3>
                  <ul className="mt-2 space-y-2">
                    {selected.achievements.map((a, i) => (
                      <li key={i} className="rounded-xl bg-night-900 p-3 text-sm">
                        <span className="font-bold text-white">{a.title}</span>{" "}
                        <span className="font-bold text-amber-400">{a.year}</span>
                        <a href={a.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 block text-xs text-pitch-400 underline">
                          Sumber: {a.source} ↗
                        </a>
                      </li>
                    ))}
                  </ul>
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
                {squads.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedSquadId(s.id)}
                      data-testid={`squad-card-${s.id}`}
                      className={`w-full rounded-2xl border p-4 text-left ${selectedSquadId === s.id ? "border-pitch-500 bg-pitch-600/20" : "border-night-600 bg-night-800 hover:border-night-500"}`}
                    >
                      <span className="block font-black text-white">{s.name}</span>
                      <span className="mt-1 block text-xs text-zinc-400">
                        {s.season} · Pelatih: {s.coach} · Formasi {s.formation}
                        {s.historicalFormation ? ` (historis ${s.historicalFormation})` : ""}
                      </span>
                      <span className="mt-1 block text-xs text-zinc-400">{s.competition}</span>
                    </button>
                  </li>
                ))}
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
                        <span className="font-bold text-white">{h.title}</span>{" "}
                        <span className="font-bold text-amber-400">{h.year}</span>{" "}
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
                    <label className="block text-sm font-bold text-white">
                      Tim Kandang
                      <select
                        value={homeSquadId}
                        onChange={(e) => setHomeSquadId(e.target.value)}
                        data-testid="classic-home-select"
                        className="mt-1 w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm font-normal"
                      >
                        {squads.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-sm font-bold text-white">
                      Tim Tandang
                      <select
                        value={awaySquadId}
                        onChange={(e) => setAwaySquadId(e.target.value)}
                        data-testid="classic-away-select"
                        className="mt-1 w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm font-normal"
                      >
                        {squads.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </label>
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

                <div className="mt-4 flex flex-wrap gap-3">
                  <label className="text-sm font-bold text-white">
                    Durasi
                    <select
                      value={duration}
                      onChange={(e) => setDuration(Number(e.target.value))}
                      data-testid="classic-duration-select"
                      className="ml-2 rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm font-normal"
                    >
                      <option value={10}>2 × 5 menit</option>
                      <option value={20}>2 × 10 menit</option>
                      <option value={90}>2 × 45 menit</option>
                    </select>
                  </label>
                  <label className="text-sm font-bold text-white">
                    Kesulitan
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as MatchConfig["difficulty"])}
                      data-testid="classic-difficulty-select"
                      className="ml-2 rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm font-normal"
                    >
                      <option value="beginner">Beginner</option>
                      <option value="amateur">Amateur</option>
                      <option value="semipro">Semi-Pro</option>
                      <option value="professional">Professional</option>
                      <option value="worldclass">World Class</option>
                      <option value="legendary">Legendary</option>
                    </select>
                  </label>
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
              <ClassicMatchArena key={arenaKey} config={arenaConfig} onExit={() => setArenaConfig(null)} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
