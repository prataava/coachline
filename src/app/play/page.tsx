// COACHLINE — Play Center (spec §10): pintu masuk semua pertandingan
// yang bisa dimainkan. Kartu yang bisa dimainkan berlabel
// "Bisa dimainkan" + "Mainkan →"; yang belum siap berlabel
// "Belum tersedia" atau "Segera Hadir — Butuh Server" dan TIDAK
// berupa tautan — tidak ada klaim palsu soal mode yang belum ada.
//
// ROMBAK TOTAL (Agen 4): kartu TIDAK identik — tiap bentuk mode punya
// bentuknya sendiri: Quick Match = hero lebar dengan langkah-langkah,
// mode playable lain = kartu kaca, mode belum tersedia = baris daftar
// garis putus-putus di seksi "Segera Hadir" (bukan kartu penuh).

import Link from "next/link";
import "@/components/coach/legacy-glass.css";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import RecentResults from "@/components/play/RecentResults";

interface ModeCard {
  title: string;
  description: string;
  href?: string;
  badge?: string;
  accent?: boolean;
  /** Teks penjelas untuk kartu tanpa tautan (bukan klaim "Phase 2"). */
  closedNote?: string;
  /** Rute alternatif yang benar-benar bisa dimainkan, bila ada. */
  altHref?: string;
  altLabel?: string;
}

const MODES: ModeCard[] = [
  {
    title: "Quick Match",
    description:
      "Langsung main: pilih dua klub, atur line-up, dan mulai pertandingan. Pertandingan kilat 9 langkah: tim, stadion, cuaca, durasi, kesulitan, mode, line-up, lalu START MATCH.",
    href: "/play/quick",
    accent: true,
  },
  {
    title: "Career Match",
    description:
      "Mainkan fixture kariermu yang sedang berjalan lewat Coach Mode. Hasil tercatat di karier yang sama.",
    href: "/play/career",
  },
  {
    title: "Online Versus",
    description:
      "Rencana: 1 vs 1 melawan pemain lain, dengan ranking dan riwayat. Belum tersedia — butuh server.",
    badge: "Segera Hadir — Butuh Server",
    closedNote: "Segera Hadir — Butuh Server.",
  },
  {
    title: "Online Friendly",
    description:
      "Rencana: undang teman lewat room code, pilih klub dan susunan pemain, lalu bertanding langsung. Belum tersedia — butuh server.",
    badge: "Segera Hadir — Butuh Server",
    closedNote: "Segera Hadir — Butuh Server.",
  },
  {
    title: "Online Career",
    description:
      "Rencana: beberapa manajer dalam satu dunia karier — klub berbeda, kompetisi bersama, transfer antarklub. Belum tersedia — butuh server.",
    badge: "Segera Hadir — Butuh Server",
    closedNote: "Segera Hadir — Butuh Server.",
  },
  {
    title: "Draft Arena",
    description:
      "Draft pemain bergiliran dari player pool dan bangun tim — bisa dimainkan lokal di perangkat ini (lawan AI). Turnamen antar pemain tetap butuh server.",
    href: "/game/online",
    badge: "Bisa dimainkan (Lokal)",
  },
  {
    title: "Tournament",
    description:
      "Rencana: turnamen knockout dan liga — dari fase grup sampai final, termasuk Draft Tournament. Belum tersedia — butuh server.",
    badge: "Segera Hadir — Butuh Server",
    closedNote: "Segera Hadir — Butuh Server.",
  },
  {
    title: "Training Match",
    description:
      "Laga latihan internal: uji taktik dan formasi baru melawan skuad sendiri tanpa tekanan hasil.",
    badge: "Belum tersedia",
    closedNote: "Belum dibuka di menu ini.",
  },
  {
    title: "Penalty Shootout",
    description:
      "Adu penalti: eksekusi dan tebak arah tendangan kiper dalam duel lima tendangan.",
    badge: "Belum tersedia",
    closedNote: "Belum dibuka di menu ini.",
    altHref: "/play/quick",
    altLabel: "Mainkan lewat Quick Play (mode adu penalti)",
  },
];

/** Langkah Quick Match — ditampilkan sebagai strip di kartu hero. */
const QUICK_STEPS = [
  "Tim",
  "Stadion",
  "Cuaca",
  "Durasi",
  "Kesulitan",
  "Mode",
  "Line-up",
  "Start",
];

export default function PlayCenterPage() {
  // INTEGRATE-A F3: dibungkus GameLegacyWrapper seperti rute legacy lain
  // (Skuad, Taktik, Pemain, ...) — tampil sidebar vertikal +
  // tombol Back to Title (GELOMBANG 2: Nav horizontal sudah dihapus).
  const quick = MODES.find((m) => m.accent)!;
  const playable = MODES.filter((m) => m.href && !m.accent);
  const coming = MODES.filter((m) => !m.href);
  return (
    <GameLegacyWrapper title="Play Center">
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-8">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-section-label">COACHLINE / Play Center</p>
          <h1 className="cl-display mt-1 text-3xl sm:text-4xl">Play Center</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--cl-text-2)]">
            Pintu masuk semua pertandingan COACHLINE. Pilih mode, atur tim, dan
            mainkan — hasil pertandingan yang sudah dimainkan tercatat dan tidak
            dihitung dua kali.
          </p>
        </div>
        <span className="cl-pill cl-pill-accent">
          {playable.length + 1} mode bisa dimainkan
        </span>
      </header>

      {/* HERO — Quick Match: bentuknya beda dari kartu lain (lebar penuh,
          bar hijau di kiri, strip langkah) supaya langsung kebaca sebagai
          jalan tercepat untuk bermain. */}
      <Link
        href={quick.href!}
        className="cl-glass-card cl-glass-card-active mt-6 block border-l-4 !border-l-[var(--cl-accent)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="cl-section-label">Main kilat · 9 langkah</p>
            <h2 className="cl-display mt-1 text-2xl sm:text-3xl">{quick.title}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--cl-text-2)]">
              {quick.description}
            </p>
          </div>
          <span className="cl-pill cl-pill-accent shrink-0">Bisa dimainkan</span>
        </div>
        <ol className="mt-4 flex flex-wrap gap-1.5" aria-label="Langkah Quick Match">
          {QUICK_STEPS.map((s, i) => (
            <li
              key={s}
              className="rounded-md border border-[var(--cl-border)] bg-[rgba(14,25,48,0.6)] px-2 py-1 text-xs font-bold text-[var(--cl-text-2)]"
            >
              <span className="text-[var(--cl-accent)]">{i + 1}.</span> {s}
            </li>
          ))}
        </ol>
        <span className="mt-4 inline-block text-sm font-bold text-[var(--cl-accent)]">
          Mainkan →
        </span>
      </Link>

      {/* Mode playable lain: kartu kaca standar (2 kolom). */}
      <p className="cl-section-label mt-8">Mode Lain yang Bisa Dimainkan</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {playable.map((mode) => (
          <Link key={mode.title} href={mode.href!} className="cl-glass-card block">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{mode.title}</h2>
              <span className="cl-pill cl-pill-accent shrink-0">
                {mode.badge ?? "Bisa dimainkan"}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[var(--cl-text-2)]">
              {mode.description}
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-[var(--cl-accent)]">
              Mainkan →
            </span>
          </Link>
        ))}
      </div>

      {/* Belum tersedia: BUKAN kartu — baris daftar garis putus-putus,
          supaya jelas ini rencana, bukan sesuatu yang bisa diklik. */}
      <p className="cl-section-label mt-8">Segera Hadir — Belum Bisa Dimainkan</p>
      <ul className="mt-3 space-y-2">
        {coming.map((mode) => (
          <li
            key={mode.title}
            className="cl-glass-card-muted flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
            aria-label={`${mode.title} — ${mode.badge}`}
          >
            <div className="min-w-0">
              <h2 className="font-bold text-[var(--cl-text)]">{mode.title}</h2>
              <p className="mt-0.5 text-sm text-[var(--cl-text-2)]">
                {mode.description}
              </p>
              <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                {mode.closedNote ?? "Belum dibuka di menu ini."}
                {mode.altHref ? (
                  <>
                    {" "}
                    <Link
                      href={mode.altHref}
                      className="font-semibold text-[var(--cl-accent)] underline"
                    >
                      {mode.altLabel ?? "Coba lewat rute lain"}
                    </Link>
                  </>
                ) : null}
              </p>
            </div>
            <span className="cl-pill shrink-0">{mode.badge}</span>
          </li>
        ))}
      </ul>

      <RecentResults />

      <p className="mt-8 text-xs leading-relaxed text-[var(--cl-text-2)]">
        Online Versus, turnamen online, dan Training Match masih dalam
        pengembangan. Draft Arena lokal sudah bisa dimainkan — buka lewat{" "}
        <Link href="/game/online" className="font-semibold text-[var(--cl-accent)] underline">
          layar Online di game
        </Link>
        . Adu penalti sudah ada di mesin game dan akan dibuka di menu setelah
        pengujian selesai; sementara itu bisa dimainkan lewat{" "}
        <Link href="/play/quick" className="font-semibold text-[var(--cl-accent)] underline">
          Quick Play (mode adu penalti)
        </Link>
        .
      </p>
    </main>
    </GameLegacyWrapper>
  );
}
