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

type OnlineView = "modes" | "draft" | "room";
type ModeStatus = "soon" | "local" | "preview";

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
}

const MODES: OnlineMode[] = [
  {
    slug: "friendly",
    name: "Online Friendly",
    desc: "Undang teman, room code, pilih klub/formasi, hasil tersimpan.",
    why: "Butuh lobby + room + presence (Supabase Realtime) dan pertandingan P2P via WebRTC dengan host sebagai otoritas sementara.",
    needed: "Proyek Supabase “coachline” + signaling WebRTC — belum dibuat (keputusan user, Wave 2a).",
    status: "soon",
  },
  {
    slug: "versus",
    name: "Online Versus",
    desc: "Real-time 1v1, ranking Elo, match history, win/loss.",
    why: "Mode ranking TIDAK BOLEH berjalan di atas host/P2P — wajib server simulasi dedicated yang server-authoritative.",
    needed: "Server sim dedicated (Fly.io ~$2,19/bln atau Railway — butuh kartu) + keputusan user soal biaya.",
    status: "soon",
  },
  {
    slug: "league",
    name: "Online Manager League",
    desc: "Tiap manajer memegang satu klub: taktik, transfer, liga bersama, jadwal.",
    why: "Jadwal liga, transfer antar manajer, dan klasemen harus konsisten untuk semua peserta — wajib server-side.",
    needed: "Server sim dedicated + database liga bersama — menunggu server Versus stabil dulu.",
    status: "soon",
  },
  {
    slug: "career",
    name: "Online Career",
    desc: "Beberapa orang dalam satu dunia karier, klub berbeda, transfer antar klub, hasil tersinkronisasi.",
    why: "Satu dunia karier bersama = satu database bersama; sinkronisasi hasil + transfer antar klub tidak bisa dipercaya dari klien.",
    needed: "Server + database karier bersama — menunggu server sim dedicated.",
    status: "soon",
  },
  {
    slug: "draft",
    name: "Draft Arena",
    desc: "Pool pemain, pick bergiliran, team building. Turnamen s.d. 32 peserta (target desain).",
    why: "Draft pick + turnamen butuh server (urutan pick, timer pick, bracket). TAPI pool draft & UI pick bisa dibangun lokal — dan itu yang berfungsi di sini.",
    needed: "Untuk turnamen antar pemain: server (Wave 3). Untuk draft lokal vs AI: sudah bisa dimainkan di bawah ini.",
    status: "local",
  },
  {
    slug: "private-room",
    name: "Private Room",
    desc: "Buat room dengan kode, undang teman, atur pertandingan sendiri.",
    why: "Kode room bisa digenerate lokal, tapi room tidak bisa di-host tanpa server lobby yang mendaftarkan kode dan mempertemukan pemain.",
    needed: "Server lobby (Supabase rooms + Realtime) — belum ada. Kode di bawah ini hanya pratinjau format.",
    status: "preview",
  },
  {
    slug: "matchmaking",
    name: "Public Matchmaking",
    desc: "Cari lawan seimbang berdasarkan rating Elo — antrean publik.",
    why: "Antrean + rating + pencarian lawan butuh server matchmaking. Tanpa server, tidak ada lawan yang bisa dicari.",
    needed: "Server matchmaking + rating (Supabase matchmaking_queue) — menunggu proyek Supabase coachline.",
    status: "soon",
  },
  {
    slug: "tournament",
    name: "Tournament",
    desc: "Knockout Cup, Group Stage, atau League — bracket turnamen online.",
    why: "Bracket, jadwal ronde, dan hasil butuh server. 32 peserta = 16 pertandingan per ronde — di Supabase free (200 koneksi) itu maks ~6 pertandingan konkuren.",
    needed: "Server sim dedicated + bracket server-side. Wave 2 menargetkan 8 peserta dulu — setelah server ada.",
    status: "soon",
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
  const [view, setView] = useState<OnlineView>("modes");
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

  return (
    <div className="cl-online-root" data-testid="game-online-screen">
      <div className="cl-online-inner">
        <Link href="/" className="cl-online-back">
          ← Menu Utama
        </Link>

        <p className="cl-online-eyebrow">COACHLINE — Online</p>
        <h1 className="cl-online-title">Online</h1>
        <p className="cl-online-subtitle">
          Bertanding melawan pemain sungguhan — begitu servernya ada. Layar
          ini tidak memalsukan multiplayer: yang belum bisa dimainkan
          dikatakan belum bisa.
        </p>

        <div className="cl-online-notice" data-testid="online-server-notice">
          <p>
            <strong>Multiplayer online belum tersedia.</strong>
          </p>
          <p>
            Pertandingan online butuh server yang menjalankan simulasi
            (server-authoritative, 20 Hz) — saat ini belum ada server
            multiplayer COACHLINE. Vercel tidak bisa menjadi game server
            (serverless, tanpa WebSocket persisten). Sampai ada server, tidak
            ada pertandingan online yang bisa dimulai dari layar ini.
          </p>
        </div>

        {view !== "modes" && (
          <button
            type="button"
            data-testid="online-back-to-modes"
            className="cl-online-back"
            style={{ marginTop: 18, marginBottom: 0 }}
            onClick={() => setView("modes")}
          >
            ← Semua Mode Online
          </button>
        )}

        {view === "draft" && <DraftArena />}
        {view === "room" && <PrivateRoom />}

        {view === "modes" && (
          <>
            <h2 className="cl-online-section-title">Mode Online</h2>
            <p className="cl-online-section-sub">
              8 mode dari spec §E.5. Enam masih menunggu server; Draft Arena
              bisa dimainkan lokal; Private Room baru pratinjau kode.
            </p>
            <div className="cl-online-modes" data-testid="online-mode-list">
              {MODES.map((mode) => {
                const badge = STATUS_BADGE[mode.status];
                return (
                  <article
                    key={mode.slug}
                    className={`cl-online-mode ${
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
                        onClick={() => setView("room")}
                      >
                        Buat Kode Room (Pratinjau) →
                      </button>
                    )}
                  </article>
                );
              })}
            </div>

            <div className="cl-online-footer">
              <p>
                Sementara server belum ada, pertandingan yang bisa dimainkan
                adalah Quick Match melawan AI —{" "}
                <Link href="/play/quick">buka Quick Match</Link>. Arsitektur
                lengkap (transport, protokol, anti-cheat, rencana gelombang)
                ada di{" "}
                <span style={{ color: "#e4e4e7" }}>
                  MULTIPLAYER-ARCHITECTURE.md
                </span>
                . Skeleton lobby lama tetap ada di{" "}
                <Link href="/play/online">/play/online</Link>.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
