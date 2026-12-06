// COACHLINE Phase 3 — Layar Online di dalam shell game (ONLINE-HONEST).
//
// Daftar mode online yang JUJUR: semua mode vs pemain nyata tampil
// "Segera Hadir — Butuh Server" dengan penjelasan kenapa + apa yang
// dibutuhkan. TIDAK ADA tombol "Main" palsu yang pura-pura matchmaking,
// TIDAK ADA bot yang disamarkan sebagai pemain online.
//
// Yang benar-benar berfungsi LOKAL di layar ini:
//   - Draft Arena: draft pemain dari database nyata vs Rival AI LOKAL.
//   - Private Room: pratinjau format kode room CL-XXXXXX (bukan room aktif).
//
// View terakhir diingat di localStorage (coachline:game:online:view)
// agar refresh di tengah draft / pratinjau room kembali ke layar yang
// sama — bukan ke daftar mode (draft aktif + skuad tersimpan sendiri
// sudah persisten lewat coachline:game:draft:*).
//
// Rute: /game/online. Wiring ke state machine GameScreen ("online"
// masih placeholder milik INTRO-MENU) menunggu INTEGRATE-A — layar ini
// sudah bisa dibuka langsung lewat rute ini dan lewat tautan dari
// skeleton lama /play/online.
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DraftArena from "./DraftArena";
import PrivateRoom from "./PrivateRoom";
import { GameTabs } from "@/components/game/ui-kit";

type OnlineView = "modes" | "draft" | "room";
type ModeStatus = "soon" | "local" | "preview";
type LobbyTab = "all" | "ranked" | "lobby" | "matchmaking" | "friends" | "leaderboard";

const LOBBY_TABS: { id: LobbyTab; label: string }[] = [
  { id: "all", label: "Semua Mode" },
  { id: "ranked", label: "Ranked" },
  { id: "lobby", label: "Lobby" },
  { id: "matchmaking", label: "Matchmaking" },
  { id: "friends", label: "Teman" },
  { id: "leaderboard", label: "Peringkat" },
];

const VIEW_KEY = "coachline:game:online:view";

function loadView(): OnlineView {
  if (typeof window === "undefined") return "modes";
  try {
    const v = window.localStorage.getItem(VIEW_KEY);
    return v === "draft" || v === "room" ? v : "modes";
  } catch {
    return "modes";
  }
}

interface OnlineMode {
  slug: string;
  name: string;
  desc: string;
  why: string;
  needed: string;
  status: ModeStatus;
  /** Kategori lobby tempat mode ini muncul. */
  tabs: LobbyTab[];
}

const MODES: OnlineMode[] = [
  {
    slug: "friendly",
    name: "Online Friendly",
    desc: "Undang teman, room code, pilih klub/formasi, hasil tersimpan.",
    why: "Untuk mempertemukan dua pemain lewat internet, perlu server yang mendaftarkan room dan menjaga koneksi tetap hidup.",
    needed: "Server lobby — belum tersedia.",
    status: "soon",
    tabs: ["lobby", "friends"],
  },
  {
    slug: "versus",
    name: "Online Versus",
    desc: "Real-time 1v1, ranking Elo, match history, win/loss.",
    why: "Mode ranking harus dihitung di server agar hasilnya adil dan tidak bisa diubah dari perangkat pemain.",
    needed: "Server pertandingan khusus — belum tersedia.",
    status: "soon",
    tabs: ["ranked", "matchmaking"],
  },
  {
    slug: "league",
    name: "Online Manager League",
    desc: "Tiap manajer memegang satu klub: taktik, transfer, liga bersama, jadwal.",
    why: "Jadwal liga, transfer antar manajer, dan klasemen harus konsisten untuk semua peserta — wajib dihitung di server.",
    needed: "Server liga bersama — menunggu server pertandingan tersedia dulu.",
    status: "soon",
    tabs: ["ranked", "lobby"],
  },
  {
    slug: "career",
    name: "Online Career",
    desc: "Beberapa orang dalam satu dunia karier, klub berbeda, transfer antar klub, hasil tersinkronisasi.",
    why: "Satu dunia karier bersama = satu data bersama; sinkronisasi hasil + transfer antar klub tidak bisa dipercaya bila hanya dari perangkat pemain.",
    needed: "Server karier bersama — menunggu server pertandingan tersedia.",
    status: "soon",
    tabs: ["lobby", "friends"],
  },
  {
    slug: "draft",
    name: "Draft Arena",
    desc: "Pool pemain, pick bergiliran, team building. Turnamen s.d. 32 peserta (target desain).",
    why: "Urutan pick, timer pick, dan bracket turnamen harus diatur server agar adil untuk semua peserta. Pool draft & layar pick-nya sendiri bisa berjalan lokal — dan itu yang berfungsi di sini.",
    needed: "Untuk turnamen antar pemain: server. Untuk draft lokal vs AI: sudah bisa dimainkan di bawah ini.",
    status: "local",
    tabs: ["lobby"],
  },
  {
    slug: "shuffle-draft",
    name: "Shuffle Draft",
    desc: "Mode baru: 2–32 pemain, skuad diacak dari pool database, lalu bertanding sistem gugur.",
    why: "Pengacakan skuad, urutan pick, dan bracket 2–32 peserta harus dihitung di server agar adil dan tidak bisa diubah dari perangkat pemain.",
    needed: "Server draft — belum tersedia.",
    status: "soon",
    tabs: ["lobby", "ranked"],
  },
  {
    slug: "private-room",
    name: "Private Room",
    desc: "Buat room dengan kode, undang teman, atur pertandingan sendiri.",
    why: "Kode room bisa dibuat di perangkat ini, tapi room tidak bisa dipakai bersama tanpa server yang mendaftarkan kode dan mempertemukan pemain.",
    needed: "Server lobby — belum tersedia. Kode di bawah ini hanya pratinjau format.",
    status: "preview",
    tabs: ["lobby", "friends"],
  },
  {
    slug: "matchmaking",
    name: "Public Matchmaking",
    desc: "Cari lawan seimbang berdasarkan rating Elo — antrean publik.",
    why: "Antrean + rating + pencarian lawan butuh server matchmaking. Tanpa server, tidak ada lawan yang bisa dicari.",
    needed: "Server matchmaking + rating — belum tersedia.",
    status: "soon",
    tabs: ["matchmaking", "ranked"],
  },
  {
    slug: "tournament",
    name: "Tournament",
    desc: "Knockout Cup, Group Stage, atau League — bracket turnamen online.",
    why: "Bracket, jadwal ronde, dan hasil butuh server agar konsisten untuk semua peserta.",
    needed: "Server turnamen — belum tersedia.",
    status: "soon",
    tabs: ["ranked", "matchmaking"],
  },
  {
    slug: "editor",
    name: "Editor",
    desc: "Ubah database: pemain, klub, liga, dan aturan kompetisi — lalu mainkan duniamu sendiri.",
    why: "Hasil edit harus tersimpan sebagai satu database bersama yang dipakai semua mode; tanpa penyimpanan bersama, editan hanya berlaku di perangkat sendiri.",
    needed: "Editor database — belum tersedia.",
    status: "soon",
    tabs: ["lobby"],
  },
];

const STATUS_BADGE: Record<ModeStatus, { label: string; className: string }> = {
  soon: { label: "Segera Hadir — Butuh Server", className: "" },
  local: { label: "Bisa Dimainkan Lokal", className: "cl-online-badge--local" },
  preview: { label: "Pratinjau Lokal — Belum Bisa Di-host", className: "cl-online-badge--preview" },
};

export default function OnlineScreen() {
  // View awal HARUS "modes" agar sama dengan hasil SSR — view tersimpan
  // baru dibaca di effect setelah mount. Membaca localStorage langsung
  // di useState initializer membuat server me-render "modes" sementara
  // klien me-render "draft" → React hydration error #418.
  // Tombol pindah view disabled sampai hydrated: tombol hasil SSR belum
  // punya handler sebelum hydration React selesai — klik yang mendarat
  // di jeda itu hilang tanpa jejak (flake Private Room V2: klik
  // private-room-open hilang, view tetap "modes").
  const [view, setView] = useState<OnlineView>("modes");
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>("all");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setView(loadView());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(VIEW_KEY, view);
    } catch {
      // localStorage tidak tersedia: abaikan, jangan crash layar.
    }
  }, [view, hydrated]);

  const visibleModes =
    lobbyTab === "all"
      ? MODES
      : MODES.filter((m) => m.tabs.includes(lobbyTab));

  return (
    <div className="cl-online-root cl-anim-enter" data-testid="game-online-screen">
      <div className="cl-online-inner">
        <p className="cl-online-eyebrow">COACHLINE — Online</p>
        <h1 className="cl-online-title">Online</h1>
        <p className="cl-online-subtitle">
          Bertanding melawan pemain sungguhan — begitu servernya ada. Layar
          ini tidak memalsukan multiplayer: yang belum bisa dimainkan
          dikatakan belum bisa.
        </p>

        {!hydrated && (
          <p className="cl-online-section-sub" role="status" style={{ marginTop: 12 }}>
            Memuat… tombol akan aktif sebentar lagi.
          </p>
        )}

        <div className="cl-online-notice cl-glass" data-testid="online-server-notice">
          <p>
            <strong>Multiplayer online belum tersedia.</strong>
          </p>
          <p>
            Pertandingan online butuh server game — server itu belum ada,
            jadi tidak ada laga online yang bisa dimulai dari layar ini.
          </p>
        </div>

        {view !== "modes" && (
          <button
            type="button"
            data-testid="online-back-to-modes"
            className="cl-online-back"
            style={{ marginTop: 18, marginBottom: 0 }}
            disabled={!hydrated}
            onClick={() => setView("modes")}
          >
            ← Semua Mode Online
          </button>
        )}

        {view === "draft" && (
          <div className="cl-online-split">
            <div className="cl-online-split-main">
              <DraftArena />
            </div>
            <aside className="cl-online-split-side cl-glass" aria-label="Private Room">
              <h3>Private Room</h3>
              <p>
                Buat kode room CL-XXXXXX untuk bermain dengan teman — begitu
                server lobby tersedia. Hari ini hanya pratinjau format.
              </p>
              <button
                type="button"
                className="cl-online-mode-action cl-online-mode-action--secondary"
                disabled={!hydrated}
                onClick={() => setView("room")}
              >
                Buat Kode Room (Pratinjau) →
              </button>
            </aside>
          </div>
        )}
        {view === "room" && (
          <div className="cl-online-split">
            <div className="cl-online-split-main">
              <PrivateRoom />
            </div>
            <aside className="cl-online-split-side cl-glass" aria-label="Draft Arena">
              <h3>Draft Arena</h3>
              <p>
                Draft pemain dari database nyata melawan rival AI lokal —
                satu-satunya mode online yang bisa dimainkan hari ini.
              </p>
              <button
                type="button"
                className="cl-online-mode-action"
                disabled={!hydrated}
                onClick={() => setView("draft")}
              >
                Buka Draft Arena (Lokal) →
              </button>
            </aside>
          </div>
        )}

        {view === "modes" && (
          <>
            <GameTabs
              tabs={LOBBY_TABS}
              active={lobbyTab}
              onChange={(id) => setLobbyTab(id as LobbyTab)}
              testId="online-lobby-tabs"
            />

            {lobbyTab === "leaderboard" ? (
              <div
                className="cl-online-panel cl-online-leaderboard cl-glass"
                data-testid="online-leaderboard"
              >
                <h2>Peringkat Online</h2>
                <p>
                  <strong>Belum ada peringkat online.</strong> Peringkat Elo
                  dan klasemen antar pemain butuh server matchmaking yang
                  menyimpan hasil pertandingan — server itu belum ada, jadi
                  tidak ada peringkat yang bisa ditampilkan (dan tidak ada
                  peringkat palsu yang dibuat-buat).
                </p>
                <p>
                  Yang sudah tercatat di perangkat ini: skuad hasil Draft
                  Arena lokal. Buka Draft Arena untuk melihat skuad
                  draft-mu.
                </p>
                <button
                  type="button"
                  className="cl-online-mode-action"
                  disabled={!hydrated}
                  onClick={() => setView("draft")}
                >
                  Buka Draft Arena (Lokal) →
                </button>
              </div>
            ) : (
              <>
                <h2 className="cl-online-section-title">Mode Online</h2>
                <p className="cl-online-section-sub">
                  Delapan mode online. Enam masih menunggu server; Draft Arena
                  bisa dimainkan lokal; Private Room baru pratinjau kode.
                </p>
                <div className="cl-online-modes" data-testid="online-mode-list">
                  {visibleModes.map((mode) => {
                const badge = STATUS_BADGE[mode.status];
                return (
                  <article
                    key={mode.slug}
                    className={`cl-online-mode cl-glass ${
                      mode.status === "local"
                        ? "cl-online-mode--local"
                        : mode.status === "preview"
                          ? "cl-online-mode--preview"
                          : ""
                    }`}
                    data-testid={`online-mode-${mode.slug}`}
                  >
                    <div className="cl-online-mode-head">
                      <h3 className="cl-online-mode-name">{mode.name}</h3>
                      <span
                        className={`cl-online-badge ${badge.className}`}
                        data-testid={`online-mode-badge-${mode.slug}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="cl-online-mode-desc">{mode.desc}</p>
                    <p className="cl-online-mode-why">
                      <strong>Kenapa belum bisa:</strong> {mode.why}
                      <br />
                      <strong>Yang dibutuhkan:</strong> {mode.needed}
                    </p>
                    {mode.slug === "draft" && (
                      <button
                        type="button"
                        data-testid="draft-arena-open"
                        className="cl-online-mode-action"
                        disabled={!hydrated}
                        onClick={() => setView("draft")}
                      >
                        Buka Draft Arena (Lokal) →
                      </button>
                    )}
                    {mode.slug === "private-room" && (
                      <button
                        type="button"
                        data-testid="private-room-open"
                        className="cl-online-mode-action cl-online-mode-action--secondary"
                        disabled={!hydrated}
                        onClick={() => setView("room")}
                      >
                        Buat Kode Room (Pratinjau) →
                      </button>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Dua yang bisa dipakai hari ini — berdampingan, bukan bertumpuk. */}
            <div className="cl-online-split" aria-label="Yang bisa dimainkan hari ini">
              <div className="cl-online-split-side">
                <h3>Draft Arena — Bisa Dimainkan Lokal</h3>
                <p>
                  Draft pemain dari database nyata melawan rival AI lokal.
                  Skuad hasil draft bisa dimainkan vs AI.
                </p>
                <button
                  type="button"
                  className="cl-online-mode-action"
                  disabled={!hydrated}
                  onClick={() => setView("draft")}
                >
                  Buka Draft Arena (Lokal) →
                </button>
              </div>
              <div className="cl-online-split-side">
                <h3>Private Room — Pratinjau Kode</h3>
                <p>
                  Kode room format CL-XXXXXX. Tanpa server lobby, kode hanya
                  pratinjau dan belum bisa dipakai mengundang siapa pun.
                </p>
                <button
                  type="button"
                  className="cl-online-mode-action cl-online-mode-action--secondary"
                  disabled={!hydrated}
                  onClick={() => setView("room")}
                >
                  Buat Kode Room (Pratinjau) →
                </button>
              </div>
            </div>

            <div className="cl-online-footer">
              <p>
                Sementara server belum ada, pertandingan yang bisa dimainkan
                adalah Quick Match melawan AI —{" "}
                <Link href="/play/quick">buka Quick Match</Link>.
              </p>
            </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
