import Link from "next/link";
import "@/components/coach/legacy-glass.css";
import { ServerNotice, SoonBadge } from "../_shared";

export default function OnlineLeaderboardPage() {
  return (
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-10">
      <header className="mb-6">
        <p className="text-sm font-semibold tracking-widest text-pitch-400">
          ONLINE — LEADERBOARD
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Leader<span className="text-pitch-500">board</span>
        </h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Peringkat pemain Online Versus berdasarkan rating. Rating hanya
          berubah dari pertandingan ranking di server — pertandingan Friendly
          tidak memengaruhi rating.
        </p>
      </header>

      <ServerNotice />

      <section className="mt-6 cl-glass-card-muted">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">Top 100 — Online Versus</h2>
          <SoonBadge />
        </div>
        <p className="mt-4 rounded-lg border border-dashed border-zinc-700 px-4 py-8 text-center text-sm text-zinc-500">
          Leaderboard masih kosong — belum ada pertandingan ranking yang
          tercatat.
        </p>
        <p className="mt-3 text-sm text-zinc-400">
          Leaderboard dihitung dari hasil pertandingan yang disubmit server
          dengan idempotency key (anti double-counting). Sampai server sim
          dedicated tersedia, mode ranking tidak dibuka dan leaderboard tetap
          kosong.
        </p>
      </section>

      <p className="mt-6 text-sm text-zinc-500">
        <Link
          href="/play/online"
          className="font-semibold text-pitch-400 underline"
        >
          &larr; Kembali ke lobby online
        </Link>
      </p>
    </main>
  );
}
