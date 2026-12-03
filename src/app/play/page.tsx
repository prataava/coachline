// COACHLINE — Play Center (spec §10): pintu masuk semua pertandingan
// yang bisa dimainkan. Kartu yang bisa dimainkan berlabel
// "Bisa dimainkan" + "Mainkan →"; yang belum siap berlabel
// "Belum tersedia" atau "Segera Hadir — Butuh Server" dan TIDAK
// berupa tautan — tidak ada klaim palsu soal mode yang belum ada.

import Link from "next/link";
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

export default function PlayCenterPage() {
  // INTEGRATE-A F3: dibungkus GameLegacyWrapper seperti rute legacy lain
  // (Skuad, Taktik, Pemain, ...) — dibuka dari shell (?shell=1) Nav
  // website tidak di-mount (NavGate) dan tampil tombol Back to Title.
  // Dibuka langsung via URL, Nav tetap ada seperti biasa.
  return (
    <GameLegacyWrapper title="Play Center">
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-black tracking-tight">Play Center</h1>
      <p className="mt-2 max-w-2xl text-zinc-400">
        Pintu masuk semua pertandingan COACHLINE. Pilih mode, atur tim, dan
        mainkan — hasil pertandingan yang sudah dimainkan tercatat dan tidak
        dihitung dua kali.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODES.map((mode) => {
          const inner = (
            <>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-bold">{mode.title}</h2>
                {mode.badge ? (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-white ${
                      mode.badge.startsWith("Bisa dimainkan")
                        ? "bg-pitch-600"
                        : "bg-night-700 text-amber-300"
                    }`}
                  >
                    {mode.badge}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-pitch-600 px-2.5 py-1 text-xs font-semibold text-white">
                    Bisa dimainkan
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {mode.description}
              </p>
              {mode.href ? (
                <span className="mt-4 inline-block text-sm font-semibold text-pitch-400">
                  Mainkan →
                </span>
              ) : (
                <span className="mt-4 inline-block text-sm text-zinc-500">
                  {mode.closedNote ?? "Belum dibuka di menu ini."}
                  {mode.altHref ? (
                    <>
                      {" "}
                      <Link
                        href={mode.altHref}
                        className="font-semibold text-pitch-400 underline"
                      >
                        {mode.altLabel ?? "Coba lewat rute lain"}
                      </Link>
                    </>
                  ) : null}
                </span>
              )}
            </>
          );
          const cls = `rounded-2xl border p-5 text-left transition ${
            mode.href
              ? "border-night-600 bg-night-800 hover:border-pitch-500"
              : "border-night-700 bg-night-800/50"
          } ${mode.accent ? "ring-1 ring-pitch-600" : ""}`;
          return mode.href ? (
            <Link key={mode.title} href={mode.href} className={cls}>
              {inner}
            </Link>
          ) : (
            <div
              key={mode.title}
              className={cls}
              aria-label={`${mode.title} — ${mode.badge}`}
            >
              {inner}
            </div>
          );
        })}
      </div>

      <RecentResults />

      <p className="mt-8 text-xs text-zinc-500">
        Online Versus, turnamen online, dan Training Match masih dalam
        pengembangan. Draft Arena lokal sudah bisa dimainkan — buka lewat{" "}
        <Link href="/game/online" className="font-semibold text-pitch-400 underline">
          layar Online di game
        </Link>
        . Adu penalti sudah ada di mesin game dan akan dibuka di menu setelah
        pengujian selesai; sementara itu bisa dimainkan lewat{" "}
        <Link href="/play/quick" className="font-semibold text-pitch-400 underline">
          Quick Play (mode adu penalti)
        </Link>
        .
      </p>
    </main>
    </GameLegacyWrapper>
  );
}
