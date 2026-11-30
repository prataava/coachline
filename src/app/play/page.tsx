// COACHLINE — Play Center (spec §10): pintu masuk semua pertandingan
// yang bisa dimainkan. Mode yang belum ada implementasinya ditandai
// jelas "Segera Hadir" / "Dalam Pengembangan" — tidak diklaim berfungsi.

import Link from "next/link";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import RecentResults from "@/components/play/RecentResults";

interface ModeCard {
  title: string;
  description: string;
  href?: string;
  badge?: string;
  accent?: boolean;
}

const MODES: ModeCard[] = [
  {
    title: "Play Now",
    description:
      "Langsung main: pilih dua klub, atur line-up, dan mulai pertandingan. Tanpa halaman manajemen panjang.",
    href: "/play/quick",
    accent: true,
  },
  {
    title: "Quick Match",
    description:
      "Pertandingan kilat 9 langkah: tim, stadion, cuaca, durasi, kesulitan, mode, line-up, lalu START MATCH.",
    href: "/play/quick",
  },
  {
    title: "Career Match",
    description:
      "Mainkan fixture kariermu yang sedang berjalan — lewat Coach Mode atau Direct Play. Hasil masuk karier.",
    href: "/play/career",
  },
  {
    title: "Online Versus",
    description:
      "1 vs 1 real-time melawan pemain lain, dengan ranking dan riwayat pertandingan.",
    href: "/play/online/matchmaking",
    badge: "Segera Hadir",
  },
  {
    title: "Online Friendly",
    description:
      "Undang teman lewat room code, pilih klub dan susunan pemain, lalu bertanding langsung.",
    href: "/play/online/room",
    badge: "Segera Hadir",
  },
  {
    title: "Online Career",
    description:
      "Beberapa manajer dalam satu dunia karier: klub berbeda, kompetisi bersama, transfer antarklub.",
    href: "/play/online",
    badge: "Segera Hadir",
  },
  {
    title: "Draft Arena",
    description:
      "Draft pemain bergiliran dari player pool, bangun tim, lalu bertanding di turnamen draft.",
    href: "/play/online",
    badge: "Segera Hadir",
  },
  {
    title: "Tournament",
    description:
      "Turnamen knockout dan liga — dari fase grup sampai final. Termasuk Draft Tournament.",
    href: "/play/online",
    badge: "Segera Hadir",
  },
  {
    title: "Training Match",
    description:
      "Laga latihan internal: uji taktik dan formasi baru melawan skuad sendiri tanpa tekanan hasil.",
    badge: "Dalam Pengembangan",
  },
  {
    title: "Penalty Shootout",
    description:
      "Adu penalti: eksekusi dan tebak arah tendangan kiper dalam duel lima tendangan.",
    badge: "Dalam Pengembangan",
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
                  <span className="shrink-0 rounded-full bg-night-700 px-2.5 py-1 text-xs font-semibold text-amber-300">
                    {mode.badge}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-pitch-600 px-2.5 py-1 text-xs font-semibold text-white">
                    Mainkan
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {mode.description}
              </p>
              {mode.href ? (
                <span className="mt-4 inline-block text-sm font-semibold text-pitch-400">
                  Buka →
                </span>
              ) : (
                <span className="mt-4 inline-block text-sm text-zinc-500">
                  Belum tersedia di Phase 2 Gelombang 1.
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
        Mode online, draft, turnamen, training match, dan adu penalti masih
        dalam pengembangan — kartu di atas tidak diklaim berfungsi sebelum
        pengujian berhasil.
      </p>
    </main>
    </GameLegacyWrapper>
  );
}
