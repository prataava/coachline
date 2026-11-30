import Link from "next/link";
import { ServerNotice, SoonBadge } from "../_shared";

export default function OnlineFriendsPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <header className="mb-6">
        <p className="text-sm font-semibold tracking-widest text-pitch-400">
          ONLINE — TEMAN
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Daftar <span className="text-pitch-500">Teman</span>
        </h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Tambah teman, lihat siapa yang online, dan undang mereka bertanding.
        </p>
      </header>

      <ServerNotice />

      <section className="mt-6 rounded-xl border border-zinc-800 bg-night-800 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">Temanmu</h2>
          <SoonBadge />
        </div>
        <p className="mt-4 rounded-lg border border-dashed border-zinc-700 px-4 py-8 text-center text-sm text-zinc-500">
          Belum ada teman.
        </p>
        <p className="mt-3 text-sm text-zinc-400">
          Daftar teman membutuhkan akun dan server (Supabase Auth + tabel
          pertemanan). Setelah tersedia, kamu bisa mencari teman lewat nama
          tampilan, menerima undangan pertemanan, dan melihat status online
          mereka.
        </p>
        <button
          type="button"
          disabled
          title="Butuh server — segera hadir"
          className="mt-4 cursor-not-allowed rounded-lg border border-zinc-700 bg-night-700 px-4 py-2 text-sm font-semibold text-zinc-500"
        >
          Tambah Teman — Segera Hadir
        </button>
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
