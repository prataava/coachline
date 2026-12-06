import Link from "next/link";
import "@/components/coach/legacy-glass.css";
import { ServerNotice, SoonBadge } from "../_shared";

export default function OnlineMatchmakingPage() {
  return (
    <main className="cl-legacy-page mx-auto max-w-6xl px-4 py-10">
      <header className="mb-6">
        <p className="text-sm font-semibold tracking-widest text-pitch-400">
          ONLINE — MATCHMAKING
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Online Versus <span className="text-pitch-500">1v1</span>
        </h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Cari lawan seimbang berdasarkan rating (Elo, mulai 1000). Mode
          ranking — hasil memengaruhi rating dan tercatat di match history.
        </p>
      </header>

      <ServerNotice />

      <section className="mt-6 cl-glass-card-muted">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">Cari Lawan</h2>
          <SoonBadge label="Butuh server" />
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Matchmaking ranking membutuhkan server sim dedicated sebagai otoritas
          netral — pertandingan ranking tidak boleh berjalan peer-to-peer
          (host bisa curang). Server belum tersedia, jadi tombol di bawah ini
          nonaktif.
        </p>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between border-b border-zinc-800 pb-2">
            <dt className="text-zinc-500">Ratingmu</dt>
            <dd className="font-semibold text-zinc-300">— (belum ada akun)</dd>
          </div>
          <div className="flex justify-between border-b border-zinc-800 pb-2">
            <dt className="text-zinc-500">Region server</dt>
            <dd className="font-semibold text-zinc-300">
              Singapura (rencana)
            </dd>
          </div>
          <div className="flex justify-between border-b border-zinc-800 pb-2">
            <dt className="text-zinc-500">Pemain dalam antrean</dt>
            <dd className="font-semibold text-zinc-300">—</dd>
          </div>
        </dl>
        <button
          type="button"
          disabled
          title="Butuh server — segera hadir"
          className="mt-5 w-full cursor-not-allowed rounded-lg border border-zinc-700 bg-night-700 px-4 py-3 text-sm font-bold text-zinc-500"
        >
          Cari Lawan — Butuh server, segera hadir
        </button>
        <p className="mt-3 text-xs text-zinc-500">
          Sambil menunggu: mainkan Quick Match melawan AI, atau buat Room
          Friendly bersama teman setelah server lobby tersedia.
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
