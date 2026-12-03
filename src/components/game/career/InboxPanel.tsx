// COACHLINE Phase 3 — Inbox karier (Wave B2-B, bentuk FM).
// FM27 Portal/Mobile: daftar pesan kiri (avatar + pengirim + subjek +
// waktu, filter pil All/New/Tasks/Unread dengan badge), panel baca kanan,
// Previous/Next, tombol Respond, pesan yang butuh respons mengubah Continue
// jadi "Response Needed" (ditandai di sini + di CareerHub).
// Berita interaktif: pilihan respons memanggil applyInboxChoice dan
// BENAR-BENAR mengubah state career (moral/board/suporter/keuangan).
// Label jelas: DATA NYATA vs SIMULASI.
"use client";

import { useMemo, useState } from "react";
import type {
  CareerGame,
  InboxCategory,
  InboxChoiceEffect,
  InboxMessage,
} from "@/lib/game/career-store";
import { formatGameDate } from "@/lib/game/career-store";
import { GameTabs } from "@/components/game/ui-kit";
import { INBOX_SENDERS, TOPIC_COLORS } from "@/components/game/career/club-visual";

const EFFECT_LABELS: Record<keyof InboxChoiceEffect, string> = {
  squadMorale: "Moral skuad",
  boardConfidence: "Kepercayaan dewan",
  supporterConfidence: "Kepercayaan suporter",
  transferBudget: "Anggaran transfer",
};

function formatEffectValue(key: keyof InboxChoiceEffect, value: number): string {
  if (key === "transferBudget") {
    const sign = value > 0 ? "+" : "-";
    return `${sign}€${Math.abs(value).toLocaleString("id-ID")}`;
  }
  return value > 0 ? `+${value}` : `${value}`;
}

/** Ringkasan efek pilihan — ditampilkan SEBELUM memilih (preview) dan
 * sesudah memilih (ringkasan hasil). */
function describeEffects(effects: InboxChoiceEffect): string {
  const parts = (Object.keys(EFFECT_LABELS) as (keyof InboxChoiceEffect)[])
    .map((k) => {
      const v = effects[k];
      if (v === undefined || v === 0) return null;
      return `${EFFECT_LABELS[k]} ${formatEffectValue(k, v)}`;
    })
    .filter((p): p is string => p !== null);
  return parts.length > 0 ? parts.join(" · ") : "Tidak ada efek langsung";
}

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

type ViewFilter = "all" | "new" | "tasks" | "unread";

export function needsResponse(m: InboxMessage): boolean {
  return Boolean(m.choices && m.choices.length > 0 && !m.resolvedChoiceId);
}

export default function InboxPanel({
  game,
  onChoose,
  onOpen,
}: {
  game: CareerGame;
  onChoose: (messageId: string, choiceId: string) => void;
  onOpen: (messageId: string) => void;
}) {
  const [view, setView] = useState<ViewFilter>("all");
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>("Semua");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const unreadCount = game.inbox.filter((m) => !m.read).length;
  const tasksCount = game.inbox.filter(needsResponse).length;
  const newCount = unreadCount;

  const filtered = useMemo(() => {
    return game.inbox.filter((m) => {
      if (view === "new" && m.read) return false;
      if (view === "unread" && m.read) return false;
      if (view === "tasks" && !needsResponse(m)) return false;
      if (filter !== "Semua" && m.category !== filter) return false;
      return true;
    });
  }, [game.inbox, view, filter]);

  const selected: InboxMessage | null =
    game.inbox.find((m) => m.id === selectedId) ?? null;
  const selectedIndex = selected
    ? filtered.findIndex((m) => m.id === selected.id)
    : -1;
  // Pilihan yang sudah diambil pada pesan terpilih (untuk ringkasan
  // efek sesudah memilih — F5).
  const resolvedChoice = selected
    ? selected.choices?.find((c) => c.id === selected.resolvedChoiceId) ?? null
    : null;

  function openMessage(m: InboxMessage) {
    setSelectedId(m.id);
    if (!m.read) onOpen(m.id);
  }

  function stepMessage(delta: number) {
    if (filtered.length === 0) return;
    const next = selectedIndex < 0 ? 0 : (selectedIndex + delta + filtered.length) % filtered.length;
    openMessage(filtered[next]);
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
        {tasksCount > 0 && (
          <span
            className="cl-career-tag"
            style={{ background: "rgba(231,84,158,0.2)", color: "#f472b6" }}
            data-testid="inbox-response-needed-count"
          >
            {tasksCount} Response Needed
          </span>
        )}
      </div>

      <div className="mt-3">
        <GameTabs
          tabs={[
            { id: "all", label: "Semua", badge: game.inbox.length },
            { id: "new", label: "Baru", badge: newCount },
            { id: "tasks", label: "Tugas", badge: tasksCount },
            { id: "unread", label: "Belum dibaca", badge: unreadCount },
          ]}
          active={view}
          onChange={(id) => setView(id as ViewFilter)}
          testId="inbox-view"
        />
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

      <div className="cl-inbox-layout mt-4">
        <ul className="cl-inbox-list" aria-label="Daftar berita inbox">
          {filtered.length === 0 && (
            <li className="cl-career-panel text-sm text-[var(--cl-text-2)]">
              Tidak ada berita untuk filter ini.
            </li>
          )}
          {filtered.map((m) => {
            const sender = INBOX_SENDERS[m.category];
            const color = TOPIC_COLORS[m.category];
            return (
              <li key={m.id}>
                <button
                  type="button"
                  className="cl-career-inbox-item"
                  data-unread={!m.read}
                  data-selected={selectedId === m.id}
                  onClick={() => openMessage(m)}
                  data-testid={`inbox-item-${m.id}`}
                >
                  <span className="flex items-start gap-3">
                    <span
                      className="cl-inbox-avatar"
                      style={{ background: color, color: "#101613" }}
                      aria-hidden="true"
                    >
                      {sender.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{sender.name}</span>
                        <span className="cl-career-tag cat">{m.category}</span>
                        {needsResponse(m) && (
                          <span className="cl-career-tag" style={{ background: "rgba(231,84,158,0.2)", color: "#f472b6" }}>
                            Response Needed
                          </span>
                        )}
                        {!m.read && <span aria-label="Belum dibaca">●</span>}
                        {m.resolvedChoiceId && <span aria-label="Sudah dijawab">✓ dijawab</span>}
                      </span>
                      <span className="mt-1 block truncate font-bold">{m.title}</span>
                      <span className="mt-0.5 block text-xs text-[var(--cl-text-2)]">
                        {formatGameDate(m.date)}
                        {" · "}
                        {m.source === "simulated" ? "SIMULASI" : "DATA NYATA"}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <section
          className="cl-career-panel cl-inbox-detail"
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
                <span
                  className="cl-inbox-avatar"
                  style={{ background: TOPIC_COLORS[selected.category], color: "#101613" }}
                  aria-hidden="true"
                >
                  {INBOX_SENDERS[selected.category].initials}
                </span>
                <span>
                  <span className="block text-sm font-black">{INBOX_SENDERS[selected.category].name}</span>
                  <span className="block text-xs text-[var(--cl-text-2)]">
                    {formatGameDate(selected.date)}
                  </span>
                </span>
                <span className="cl-career-tag cat">{selected.category}</span>
                <span
                  className={`cl-career-tag ${selected.source === "simulated" ? "sim" : "real"}`}
                >
                  {selected.source === "simulated" ? "SIMULASI" : "DATA NYATA"}
                </span>
                {needsResponse(selected) && (
                  <span className="cl-career-tag" style={{ background: "rgba(231,84,158,0.2)", color: "#f472b6" }}>
                    Response Needed
                  </span>
                )}
              </div>
              <h4 className="mt-3 text-lg font-black">{selected.title}</h4>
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
                        <span className="block font-bold">{c.label}</span>
                        <span className="mt-0.5 block text-xs font-normal text-[var(--cl-text-2)]">
                          Efek: {describeEffects(c.effects)}
                        </span>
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
                  {resolvedChoice && (
                    <p className="mt-2 text-xs text-[var(--cl-text-2)]">
                      Efek: {describeEffects(resolvedChoice.effects)}
                    </p>
                  )}
                </div>
              )}
              <div className="mt-5 flex justify-between gap-2 border-t border-[var(--cl-line)] pt-3">
                <button
                  type="button"
                  className="cl-btn-ghost"
                  onClick={() => stepMessage(-1)}
                  disabled={filtered.length <= 1}
                  title={
                    filtered.length <= 1
                      ? "Tidak ada berita lain untuk filter ini"
                      : "Buka berita sebelumnya"
                  }
                  data-testid="inbox-prev"
                >
                  ← Sebelumnya
                </button>
                <button
                  type="button"
                  className="cl-btn-ghost"
                  onClick={() => stepMessage(1)}
                  disabled={filtered.length <= 1}
                  title={
                    filtered.length <= 1
                      ? "Tidak ada berita lain untuk filter ini"
                      : "Buka berita berikutnya"
                  }
                  data-testid="inbox-next"
                >
                  Berikutnya →
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
