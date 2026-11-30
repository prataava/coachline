"use client";

import { useState } from "react";
import Link from "next/link";
import { ServerNotice, SoonBadge, generateRoomCode } from "../_shared";

export default function OnlineRoomPage() {
  const [localCode, setLocalCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <header className="mb-6">
        <p className="text-sm font-semibold tracking-widest text-pitch-400">
          ONLINE — ROOM FRIENDLY
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Room <span className="text-pitch-500">Friendly</span>
        </h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Buat room dan undang teman dengan kode, atau masuk ke room teman.
        </p>
      </header>

      <ServerNotice />

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {/* Buat room — kode digenerate lokal, BUKAN room sungguhan */}
        <section className="rounded-xl border border-zinc-800 bg-night-800 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold">Buat Room</h2>
            <SoonBadge label="Kode lokal — belum terhubung" />
          </div>
          <p className="mt-2 text-sm text-zinc-400">
            Kode di bawah ini dibuat di browsermu saja sebagai pratinjau
            format. Kode ini <strong className="text-zinc-200">belum
            terdaftar di server mana pun</strong> dan belum bisa dipakai
            mengundang siapa pun — server lobby belum tersedia.
          </p>
          <button
            type="button"
            onClick={() => setLocalCode(generateRoomCode())}
            className="mt-4 rounded-lg bg-pitch-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-pitch-600"
          >
            Buat Kode Room (Lokal)
          </button>
          {localCode && (
            <div className="mt-4 rounded-lg border border-zinc-700 bg-night-900 px-4 py-3">
              <p className="text-xs tracking-widest text-zinc-500">
                KODE ROOM (LOKAL — CONTOH SAJA)
              </p>
              <p className="mt-1 font-mono text-2xl font-black tracking-widest text-pitch-400">
                {localCode}
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                Room sungguhan belum bisa dibuat. Setelah server lobby
                tersedia, kode seperti ini akan terdaftar dan bisa dibagikan
                ke teman.
              </p>
            </div>
          )}
          <button
            type="button"
            disabled
            title="Butuh server lobby — segera hadir"
            className="mt-4 w-full cursor-not-allowed rounded-lg border border-zinc-700 bg-night-700 px-4 py-2 text-sm font-semibold text-zinc-500"
          >
            Mulai Pertandingan — Segera Hadir
          </button>
        </section>

        {/* Masuk room */}
        <section className="rounded-xl border border-zinc-800 bg-night-800 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold">Masuk Room</h2>
            <SoonBadge label="Butuh server" />
          </div>
          <p className="mt-2 text-sm text-zinc-400">
            Punya kode room dari teman? Masukkan di bawah ini. Room hanya bisa
            dimasuki setelah server lobby tersedia.
          </p>
          <label
            htmlFor="room-code"
            className="mt-4 block text-xs font-semibold tracking-widest text-zinc-500"
          >
            KODE ROOM
          </label>
          <input
            id="room-code"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="MBR-XXXXXX"
            maxLength={10}
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-night-900 px-3 py-2 font-mono tracking-widest text-zinc-100 placeholder:text-zinc-600"
          />
          <button
            type="button"
            disabled
            title="Butuh server lobby — segera hadir"
            className="mt-4 w-full cursor-not-allowed rounded-lg border border-zinc-700 bg-night-700 px-4 py-2 text-sm font-semibold text-zinc-500"
          >
            Gabung Room — Segera Hadir
          </button>
          <p className="mt-3 text-xs text-zinc-500">
            Room kedaluwarsa 15 menit bila tidak ada yang join, dan tidak bisa
            dimasuki lagi setelah pertandingan dimulai (desain, lihat
            MULTIPLAYER-ARCHITECTURE.md §8).
          </p>
        </section>
      </div>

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
