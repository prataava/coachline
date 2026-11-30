import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
// COACHLINE — Analysis index: pintu masuk laporan & Data Hub.
import Link from "next/link";

function AnalysisIndexPageInner() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-black tracking-tight">Analisis</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Laporan pasca-pertandingan dan Data Hub — semua dari data engine
        yang nyata.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link
          href="/analysis/hub"
          className="rounded-2xl border border-night-600 bg-night-800 p-6 hover:border-pitch-500"
        >
          <p className="text-lg font-bold">Data Hub →</p>
          <p className="mt-1 text-sm text-zinc-400">
            Riwayat pertandingan, perbandingan statistik tim sendiri vs
            lawan, tren, dan rekomendasi laga berikutnya.
          </p>
        </Link>
        <Link
          href="/play"
          className="rounded-2xl border border-night-600 bg-night-800 p-6 hover:border-pitch-500"
        >
          <p className="text-lg font-bold">Play Center →</p>
          <p className="mt-1 text-sm text-zinc-400">
            Mainkan pertandingan baru — laporannya muncul di Data Hub
            setelah laga selesai.
          </p>
        </Link>
      </div>
    </main>
  );
}

// INTEGRATE-A: bungkus halaman legacy di dalam shell game — tombol
// "Back to Title" konsisten. Logika halaman TIDAK diubah.
export default function AnalysisIndexPage() {
  return (
    <GameLegacyWrapper title="Analisis">
      <AnalysisIndexPageInner />
    </GameLegacyWrapper>
  );
}
