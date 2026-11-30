// COACHLINE Phase 3 — Inbox karier (game hub).
// Berita interaktif: pilihan respons memanggil applyInboxChoice dan
// BENAR-BENAR mengubah state career (moral/board/suporter/keuangan).
// Label jelas: DATA NYATA vs SIMULASI.
"use client";

import { useMemo, useState } from "react";
import type { CareerGame, InboxCategory, InboxMessage } from "@/lib/game/career-store";
import { formatGameDate } from "@/lib/game/career-store";

const CATEGORIES: ("Semua" | InboxCategory)[] = [
  "Semua",
  "Direksi",
  "Staf",
  "Pemain",
  "Media",
  "Suporter",
  "Transfer",
  "Jadwal",
  "Timnas",
  "Pekerjaan",
];

export default function InboxPanel({
  game,
  onChoose,
  onOpen,
}: {
  game: CareerGame;
  onChoose: (messageId: string, choiceId: string) => void;
  onOpen: (messageId: string) => void;
}) {
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>("Semua");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return game.inbox.filter((m) => {
      if (filter !== "Semua" && m.category !== filter) return false;
      if (unreadOnly && m.read) return false;
      return true;
    });
  }, [game.inbox, filter, unreadOnly]);

  const unreadCount = game.inbox.filter((m) => !m.read).length;
  const selected: InboxMessage | null =
    game.inbox.find((m) => m.id === selectedId) ?? null;

  function openMessage(m: InboxMessage) {
    setSelectedId(m.id);
    if (!m.read) onOpen(m.id);
  }

  return (
    <div data-testid="inbox-panel">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-black">Inbox</h3>
        <span className="cl-career-tag cat">{game.inbox.length} berita</span>
        {unreadCount > 0 && (
          <span className="cl-career-tag real" data-testid="inbox-unread-count">
            {unreadCount} belum dibaca
          </span>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm text-[var(--cl-text-2)]">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          Belum dibaca saja
        </label>
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter kategori inbox">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilter(c)}
            aria-pressed={filter === c}
            className="cl-career-opt"
            style={{ width: "auto", padding: "6px 12px", borderRadius: 999 }}
            data-selected={filter === c}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <ul className="grid gap-2" aria-label="Daftar berita inbox">
          {filtered.length === 0 && (
            <li className="cl-career-panel text-sm text-[var(--cl-text-2)]">
              Tidak ada berita untuk filter ini.
            </li>
          )}
          {filtered.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="cl-career-inbox-item"
                data-unread={!m.read}
                data-selected={selectedId === m.id}
                onClick={() => openMessage(m)}
                data-testid={`inbox-item-${m.id}`}
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="cl-career-tag cat">{m.category}</span>
                  <span
                    className={`cl-career-tag ${m.source === "simulated" ? "sim" : "real"}`}
                    title={
                      m.source === "simulated"
                        ? "Dihasilkan mesin game (simulasi), bukan kabar resmi"
                        : "Memakai data nyata kariermu"
                    }
                  >
                    {m.source === "simulated" ? "SIMULASI" : "DATA NYATA"}
                  </span>
                  {!m.read && <span aria-label="Belum dibaca">●</span>}
                  {m.resolvedChoiceId && <span aria-label="Sudah dijawab">✓ dijawab</span>}
                </span>
                <span className="mt-1 block font-bold">{m.title}</span>
                <span className="mt-0.5 block text-xs text-[var(--cl-text-2)]">
                  {formatGameDate(m.date)}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <section
          className="cl-career-panel lg:sticky lg:top-24 lg:self-start"
          aria-live="polite"
          data-testid="inbox-detail"
        >
          {!selected && (
            <p className="text-sm text-[var(--cl-text-2)]">
              Pilih sebuah berita untuk membaca isinya. Berita dengan pilihan
              respons akan mengubah keadaan kariermu — moral skuad, kepercayaan
              dewan, kepercayaan suporter, atau keuangan.
            </p>
          )}
          {selected && (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="cl-career-tag cat">{selected.category}</span>
                <span
                  className={`cl-career-tag ${selected.source === "simulated" ? "sim" : "real"}`}
                >
                  {selected.source === "simulated" ? "SIMULASI" : "DATA NYATA"}
                </span>
                <span className="text-xs text-[var(--cl-text-2)]">
                  {formatGameDate(selected.date)}
                </span>
              </div>
              <h4 className="mt-2 text-lg font-black">{selected.title}</h4>
              <p className="mt-2 text-sm leading-relaxed text-[var(--cl-text-2)]">
                {selected.body}
              </p>
              {selected.source === "simulated" && (
                <p className="mt-2 text-xs text-amber-300">
                  Berita ini dihasilkan mesin game (simulasi) untuk menghidupkan
                  dunia karier — bukan kabar resmi.
                </p>
              )}
              {selected.choices && !selected.resolvedChoiceId && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                    Pilih responsmu — ini mengubah keadaan karier:
                  </p>
                  <div className="grid gap-2">
                    {selected.choices.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="cl-career-choice"
                        onClick={() => onChoose(selected.id, c.id)}
                        data-testid={`inbox-choice-${c.id}`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {selected.resolvedChoiceId && selected.resolvedText && (
                <div className="mt-4 rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                    Responsmu
                  </p>
                  <p className="mt-1 text-sm font-semibold">{selected.resolvedText}</p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
