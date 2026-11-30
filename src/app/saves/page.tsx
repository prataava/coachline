"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  deleteSlot,
  loadCareer,
  loadFromSlot,
  loadSaves,
  saveCareer,
  saveToSlot,
} from "@/lib/store/career-store";
import type { CareerState, SaveSlotData } from "@/lib/data/types";

const SLOT_NUMBERS = [1, 2, 3, 4, 5];

function formatSavedAt(savedAt: string): string {
  const d = new Date(savedAt);
  if (Number.isNaN(d.getTime())) return savedAt;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SavesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [career, setCareer] = useState<CareerState | null>(null);
  const [slots, setSlots] = useState<(SaveSlotData | null)[]>([null, null, null, null, null]);
  const [message, setMessage] = useState<string | null>(null);
  const [busySlot, setBusySlot] = useState<number | null>(null);

  const refresh = () => {
    const saves = loadSaves();
    const bySlot: (SaveSlotData | null)[] = [null, null, null, null, null];
    for (const s of saves ?? []) {
      if (s.slot >= 1 && s.slot <= 5) bySlot[s.slot - 1] = s;
    }
    setSlots(bySlot);
  };

  useEffect(() => {
    (async () => {
      try {
        const c = loadCareer();
        setCareer(c ?? null);
        refresh();
      } catch {
        setCareer(null);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const latestSavedAt = slots
    .filter((s): s is SaveSlotData => s !== null)
    .map((s) => s.savedAt)
    .sort()
    .pop();

  const handleSave = async (slot: number, existing: SaveSlotData | null) => {
    if (!career) return;
    if (existing) {
      const ok = window.confirm(
        `Slot ${slot} sudah berisi "${existing.label}" (${formatSavedAt(existing.savedAt)}). Timpa dengan karier aktif saat ini?`,
      );
      if (!ok) return;
    }
    setBusySlot(slot);
    try {
      const label = `${career.manager.name} · Minggu ${career.week} · ${career.season}`;
      saveToSlot(slot, label, career);
      refresh();
      setMessage(`Karier tersimpan di slot ${slot}.`);
    } finally {
      setBusySlot(null);
    }
  };

  const handleLoad = async (slot: number) => {
    setBusySlot(slot);
    try {
      const loaded = loadFromSlot(slot);
      if (!loaded) {
        setMessage(`Slot ${slot} kosong — tidak ada karier untuk dimuat.`);
        return;
      }
      // Jadikan karier yang dimuat sebagai karier aktif, lalu buka skuad.
      saveCareer(loaded.career);
      setCareer(loaded.career);
      router.push("/squad");
    } finally {
      setBusySlot(null);
    }
  };

  const handleDelete = async (slot: number, existing: SaveSlotData | null) => {
    if (!existing) return;
    const ok = window.confirm(
      `Hapus save di slot ${slot} ("${existing.label}")? Tindakan ini tidak bisa dibatalkan.`,
    );
    if (!ok) return;
    setBusySlot(slot);
    try {
      deleteSlot(slot);
      refresh();
      setMessage(`Save di slot ${slot} sudah dihapus.`);
    } finally {
      setBusySlot(null);
    }
  };

  if (loading) {
    return (
      <main className="cl-fade-up mx-auto max-w-4xl px-4 py-10">
        <div className="cl-card-static p-8 text-center">
          <p className="text-lg font-bold">Memuat slot save…</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">Daftar save kariermu sedang dimuat.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="cl-fade-up mx-auto max-w-4xl px-4 py-8">
      <p className="cl-eyebrow">Save Game · 5 Slot</p>
      <h1 className="cl-display mt-2 text-4xl sm:text-[2.75rem]">Save Game</h1>
      <p className="mt-1 text-sm text-[var(--cl-text-2)]">
        Lima slot save untuk kariermu. Autosave terakhir:{" "}
        <strong className="text-white">
          {latestSavedAt ? formatSavedAt(latestSavedAt) : "belum ada save"}
        </strong>
        .
      </p>

      {!career && (
        <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Belum ada karier aktif — tombol Simpan di bawah nonaktif. Buat pelatih
          dan pilih klub dulu untuk menyimpan karier.
        </p>
      )}
      {career && (
        <p className="cl-card-static mt-4 px-4 py-3 text-sm text-[var(--cl-text-2)]">
          Karier aktif: <strong className="text-white">{career.manager.name}</strong>{" "}
          · Minggu {career.week} · Musim {career.season}
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-xl border border-pitch-500/40 bg-pitch-500/10 px-4 py-3 text-sm text-[var(--cl-pitch-bright)]">
          {message}
        </p>
      )}

      <section className="mt-6 space-y-4">
        {SLOT_NUMBERS.map((slot) => {
          const data = slots[slot - 1];
          const busy = busySlot === slot;
          return (
            <article key={slot} className="cl-card-static p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold">Slot {slot}</h2>
                  {data ? (
                    <div className="mt-1 text-sm text-[var(--cl-text-2)]">
                      <p className="font-semibold text-white">{data.label}</p>
                      <p className="text-xs text-[var(--cl-text-2)]">
                        Disimpan {formatSavedAt(data.savedAt)}
                      </p>
                      <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                        Pelatih {data.career.manager.name} · Klub{" "}
                        {data.career.contract.clubId} · Minggu {data.career.week} ·
                        Musim {data.career.season}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-[var(--cl-text-3)]">Slot kosong.</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleSave(slot, data)}
                    disabled={!career || busy}
                    title={
                      !career
                        ? "Belum ada karier aktif untuk disimpan — buat pelatih dulu"
                        : undefined
                    }
                    className="cl-btn-primary disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? "Memproses…" : "Simpan"}
                  </button>
                  <button
                    onClick={() => handleLoad(slot)}
                    disabled={!data || busy}
                    title={!data ? "Slot kosong — tidak ada karier untuk dimuat" : undefined}
                    className="cl-btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Muat
                  </button>
                  <button
                    onClick={() => handleDelete(slot, data)}
                    disabled={!data || busy}
                    title={!data ? "Slot kosong — tidak ada yang dihapus" : undefined}
                    className="rounded-xl border border-red-500/40 px-4 py-2 text-sm font-bold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <p className="mt-6 text-xs text-[var(--cl-text-3)]">
        Data karier dan database pemain disimpan terpisah — sinkronisasi database
        pemain tidak menghapus save kariermu.
      </p>
      {!career && (
        <Link
          href="/creator"
          className="cl-btn-primary mt-4"
        >
          Buat Pelatih
        </Link>
      )}
    </main>
  );
}
