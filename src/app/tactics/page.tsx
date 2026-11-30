"use client";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";


import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type {
  CareerState,
  FormationSlot,
  PhilosophyId,
  Player,
  PlayerAttributes,
  Tactic,
  TeamInstructions,
} from "@/lib/data/types";
import { getPlayersByClub } from "@/lib/data/loader";
import { loadCareer, saveCareer } from "@/lib/store/career-store";
import {
  FORMATIONS,
  INDIVIDUAL_INSTRUCTIONS,
  PHILOSOPHY_LABELS,
  ROLES,
  createTactic,
  defaultInstructions,
  defaultRoleForSlot,
  duplicateTactic,
  getFormation,
  getRole,
  roleSuitability,
  shapeForPhase,
  suitabilityLabel,
  tacticSlots,
  validateFormation,
  type PhaseView,
} from "@/lib/engine/tactical-engine";

// ---------------------------------------------------------------------------
// Akses career store (kontrak Impl-2) + loader (fetch lazy per liga).
// Dulu halaman ini memakai dynamic import dengan specifier variabel
// (tryImport("@/lib/data/loader")) karena modul-modul itu ditulis paralel
// dan belum ada saat Impl-4 dibuat. Di bundle browser, impor dinamis itu
// GAGAL (webpack: "Critical dependency: the request of a dependency is an
// expression") sehingga loadRoster() mengembalikan roster kosong dan semua
// pemain lineup tampil sebagai placeholder SIMULASI (nama = id, OVR 60).
// Perbaikan verifikasi akhir 30 Nov 2026: impor statis; fallback
// pemindaian localStorage dipertahankan sebagai jaring pengaman.
// Sejak perbaikan bundle (Des 2026): getPlayersByClub ASYNC via fetch —
// JANGAN kembalikan ke impor statis database.json (13,5 MB masuk bundle).
// ---------------------------------------------------------------------------

const CAREER_KEY = "coachline:career";

function isCareerLike(value: unknown): value is CareerState {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    !!v.manager &&
    typeof v.manager === "object" &&
    typeof (v.manager as Record<string, unknown>).name === "string" &&
    Array.isArray(v.tactics) &&
    !!v.lineup &&
    typeof v.lineup === "object"
  );
}

function findCareerInStorage(): { career: CareerState; key: string } | null {
  if (typeof window === "undefined") return null;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "");
      if (isCareerLike(parsed)) return { career: parsed, key };
    } catch {
      // Bukan JSON karier — abaikan.
    }
  }
  return null;
}

const ROSTER_KEY = "coachline-tactics-roster";

async function loadCareerSafe(): Promise<{ career: CareerState | null; key: string | null }> {
  try {
    const career = loadCareer();
    if (career) {
      const found = findCareerInStorage();
      return { career, key: found?.key ?? CAREER_KEY };
    }
  } catch {
    // Lanjut ke fallback localStorage.
  }
  const found = findCareerInStorage();
  if (found) return found;
  return { career: null, key: null };
}

async function persistCareerSafe(career: CareerState, key: string | null): Promise<void> {
  try {
    saveCareer(career);
    return;
  } catch {
    // Lanjut ke fallback localStorage.
  }
  if (typeof window !== "undefined") {
    // Dulu fallback ini menulis ke key "coachline-career" yang salah
    // (key asli "coachline:career") sehingga karier tidak pernah terbaca
    // lagi — diperbaiki 30 Nov 2026.
    localStorage.setItem(key ?? CAREER_KEY, JSON.stringify(career));
  }
}

// ---------------------------------------------------------------------------
// Resolusi pemain: loader Impl-1 → localStorage → roster manual.
// ---------------------------------------------------------------------------

function isPlayerDbLike(value: unknown): value is { players: Player[] } {
  return !!value && typeof value === "object" && Array.isArray((value as { players?: unknown }).players);
}

function loadManualRoster(): Player[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ROSTER_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as Player[]) : [];
  } catch {
    return [];
  }
}

async function loadRoster(clubId: string | null): Promise<Player[]> {
  const manual = loadManualRoster();
  const byId = new Map<string, Player>();
  for (const p of manual) byId.set(p.id, p);

  // 1. Loader Impl-1 — getPlayersByClub ASYNC (fetch file liga, lazy).
  // Dulu halaman ini memakai dynamic import dengan specifier variabel
  // (tryImport("@/lib/data/loader")) karena modul-modul itu ditulis paralel
  // dan belum ada saat Impl-4 dibuat. Di bundle browser, impor dinamis itu
  // GAGAL (webpack: "Critical dependency: the request of a dependency is an
  // expression") sehingga loadRoster() mengembalikan roster kosong dan semua
  // pemain lineup tampil sebagai placeholder SIMULASI (nama = id, OVR 60).
  // Perbaikan verifikasi akhir 30 Nov 2026: impor statis; fallback
  // pemindaian localStorage dipertahankan sebagai jaring pengaman.
  // Sejak perbaikan bundle (Des 2026) loader bersifat async — roster
  // dimuat lewat fetch, bukan impor statis database.json.
  if (clubId) {
    try {
      for (const p of (await getPlayersByClub(clubId)) ?? []) byId.set(p.id, p);
    } catch {
      // Abaikan — lanjut ke fallback.
    }
  }

  // 2. Database pemain yang tersimpan di localStorage (bila ada).
  if (typeof window !== "undefined") {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || key === ROSTER_KEY) continue;
      try {
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "");
        if (isPlayerDbLike(parsed)) {
          for (const p of parsed.players) byId.set(p.id, p);
        }
      } catch {
        // Abaikan.
      }
    }
  }

  return [...byId.values()];
}

/**
 * Bangun objek PlayerAttributes yang lengkap: semua atribut = base,
 * kecuali yang di-override. Dipakai untuk pemain placeholder dan pemain
 * manual, supaya tidak ada cast dari objek parsial.
 */
function buildAttributes(
  base: number,
  overrides: Partial<PlayerAttributes> = {},
): PlayerAttributes {
  return {
    passing: base,
    shortPassing: base,
    longPassing: base,
    vision: base,
    ballControl: base,
    dribbling: base,
    finishing: base,
    firstTouch: base,
    crossing: base,
    heading: base,
    tackling: base,
    marking: base,
    positioning: base,
    shooting: base,
    setPieces: base,
    pace: base,
    acceleration: base,
    sprintSpeed: base,
    stamina: base,
    strength: base,
    agility: base,
    balance: base,
    jumping: base,
    naturalFitness: base,
    leadership: base,
    decisions: base,
    concentration: base,
    composure: base,
    anticipation: base,
    workRate: base,
    teamwork: base,
    determination: base,
    aggression: base,
    professionalism: base,
    ...overrides,
  };
}

function placeholderPlayer(id: string, detail: string): Player {
  const attrs = buildAttributes(60);
  return {
    id,
    name: id,
    clubId: null,
    leagueId: null,
    position: detail === "GK" ? "GK" : detail === "ST" || detail === "CF" || detail === "LW" || detail === "RW" ? "FW" : detail === "CB" || detail === "LB" || detail === "RB" || detail === "LCB" || detail === "RCB" || detail === "LWB" || detail === "RWB" ? "DF" : "MF",
    detail,
    number: null,
    nationality: "—",
    dob: null,
    age: null,
    overall: 60,
    potential: 60,
    attributes: attrs,
    fitness: 100,
    morale: 70,
    sharpness: 70,
    marketValue: 0,
    salary: 0,
    provenance: { source: "SIMULASI", isSimulated: true },
  };
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const DETAIL_OPTIONS = [
  "GK", "CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB",
  "CDM", "CM", "LCM", "RCM", "LM", "RM", "CAM", "LAM", "RAM",
  "LW", "RW", "ST", "CF",
];

function TacticsPageInner() {
  const [loading, setLoading] = useState(true);
  const [career, setCareer] = useState<CareerState | null>(null);
  const [careerKey, setCareerKey] = useState<string | null>(null);
  const [roster, setRoster] = useState<Player[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(0);
  const [phase, setPhase] = useState<PhaseView>("inPossession");
  const [presetName, setPresetName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [manualName, setManualName] = useState("");
  const [manualDetail, setManualDetail] = useState("ST");
  const [manualOverall, setManualOverall] = useState(70);
  const [drag, setDrag] = useState<{
    slot: number;
    x: number;
    y: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const pitchRef = useRef<HTMLDivElement>(null);

  // Muat karier + roster sekali saat halaman dibuka.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { career: found, key } = await loadCareerSafe();
      if (cancelled) return;
      if (found) {
        let next = found;
        // Pastikan selalu ada minimal satu taktik untuk diedit.
        if (next.tactics.length === 0) {
          const tactic = createTactic("Taktik Utama", "4-3-3", next.manager.philosophy);
          next = { ...next, tactics: [tactic], activeTacticId: tactic.id };
          await persistCareerSafe(next, key);
        }
        setCareer(next);
        setCareerKey(key);
        setRoster(await loadRoster(next.contract.clubId));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Notifikasi hilang otomatis.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const activeTactic: Tactic | null =
    career?.tactics.find((t) => t.id === career.activeTacticId) ?? career?.tactics[0] ?? null;

  function applyCareer(next: CareerState, note?: string) {
    setCareer(next);
    void persistCareerSafe(next, careerKey);
    if (note) setNotice(note);
  }

  function updateTactic(next: Tactic, note?: string) {
    if (!career) return;
    applyCareer(
      { ...career, tactics: career.tactics.map((t) => (t.id === next.id ? next : t)) },
      note,
    );
  }

  // --- Drag & drop slot (pointer-based) ------------------------------------
  function pitchCoords(clientX: number, clientY: number): { x: number; y: number } | null {
    const el = pitchRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = 100 - ((clientY - rect.top) / rect.height) * 100;
    return { x: clamp(x, 3, 97), y: clamp(y, 3, 97) };
  }

  /** Kembalikan koordinat tampilan (fase) ke koordinat dasar formasi. */
  function toBaseCoords(displayX: number, displayY: number): { x: number; y: number } {
    if (phase === "inPossession") {
      return { x: 50 + (displayX - 50) / 1.08, y: displayY - 6 };
    }
    return { x: 50 + (displayX - 50) / 0.92, y: displayY + 6 };
  }

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const coords = pitchCoords(e.clientX, e.clientY);
      if (!coords) return;
      setDrag((d) => {
        if (!d) return d;
        const moved =
          d.moved || Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY) > 6;
        return { ...d, x: coords.x, y: coords.y, moved };
      });
    };
    const onUp = () => {
      const tactic = activeTactic;
      setDrag((d) => {
        if (!d) return d;
        if (!d.moved) {
          setSelectedSlot(d.slot);
          return null;
        }
        if (tactic) {
          const base = toBaseCoords(d.x, d.y);
          const slots = tacticSlots(tactic);
          const nextSlots: FormationSlot[] = slots.map((s, i) =>
            i === d.slot
              ? { ...s, x: clamp(Math.round(base.x), 3, 97), y: clamp(Math.round(base.y), 3, 97) }
              : { ...s },
          );
          const validation = validateFormation(nextSlots);
          if (!validation.valid) {
            setNotice(`Posisi tidak valid: ${validation.reasons[0]}`);
          } else {
            updateTactic(
              { ...tactic, customSlots: nextSlots },
              "Posisi slot dipindahkan — taktik menjadi formasi kustom.",
            );
          }
        }
        return null;
      });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null]);

  if (loading) {
    return (
      <main className="cl-fade-up mx-auto max-w-6xl px-4 py-10">
        <div className="cl-card-static p-8 text-center">
          <p className="text-lg font-bold">Memuat karier…</p>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">Taktik dan skuad klubmu sedang dimuat.</p>
        </div>
      </main>
    );
  }

  // --- Belum ada karier ------------------------------------------------------
  if (!career || !activeTactic) {
    return (
      <main className="cl-fade-up mx-auto max-w-4xl px-4 py-10">
        <p className="cl-eyebrow">Editor Taktik</p>
        <h1 className="cl-display mt-2 text-4xl sm:text-[2.75rem]">Taktik</h1>
        <div className="cl-card-static mt-6 p-6">
          <h2 className="text-lg font-bold">Belum ada karier</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--cl-text-2)]">
            Tactical editor membutuhkan karier aktif: buat dulu identitas pelatihmu,
            pilih klub, dan tanda tangani kontrak. Setelah itu kamu bisa menyusun
            formasi, role, dan instruksi tim untuk skuad klubmu di sini.
          </p>
          <Link
            href="/creator"
            className="cl-btn-primary mt-5"
          >
            Buat Pelatih →
          </Link>
          <p className="mt-4 text-xs text-[var(--cl-text-3)]">
            Editor ini menyediakan 12 formasi bawaan, 20 role, instruksi tim tiga fase,
            dan formasi kustom dengan drag &amp; drop.
          </p>
        </div>
      </main>
    );
  }

  const slots = tacticSlots(activeTactic);
  const displaySlots = shapeForPhase(slots, phase);
  const isCustom = !!activeTactic.customSlots;
  const validation = validateFormation(slots);
  const selectedSlotData = selectedSlot !== null ? slots[selectedSlot] : null;
  const selectedPlayerId =
    selectedSlot !== null ? (career.lineup[selectedSlot] ?? null) : null;

  // Pemain yang bisa ditugaskan: roster + pemain yang sudah ada di lineup/bench.
  const rosterById = new Map(roster.map((p) => [p.id, p]));
  const knownIds = new Set<string>(roster.map((p) => p.id));
  for (const id of Object.values(career.lineup)) if (id && !knownIds.has(id)) knownIds.add(id);
  for (const id of career.bench) if (!knownIds.has(id)) knownIds.add(id);
  const assignable: Player[] = [...knownIds].map((id) => {
    const fromRoster = rosterById.get(id);
    if (fromRoster) return fromRoster;
    const slotIdx = Object.entries(career.lineup).find(([, v]) => v === id)?.[0];
    return placeholderPlayer(id, slotIdx !== undefined ? slots[Number(slotIdx)]?.detail ?? "CM" : "CM");
  });
  const selectedPlayer = selectedPlayerId ? (rosterById.get(selectedPlayerId) ?? assignable.find((p) => p.id === selectedPlayerId) ?? null) : null;
  const selectedRoleId =
    selectedSlot !== null ? (activeTactic.roles[selectedSlot] ?? defaultRoleForSlot(slots[selectedSlot])) : null;
  const selectedRole = selectedRoleId ? getRole(selectedRoleId) : undefined;
  const selectedSuitability =
    selectedPlayer && selectedRoleId ? roleSuitability(selectedPlayer, selectedRoleId) : null;
  const selectedIndividual =
    selectedPlayer ? (activeTactic.individualInstructions[selectedPlayer.id] ?? []) : [];

  const assignPlayer = (slotIdx: number, playerId: string | null) => {
    const lineup: Record<number, string | null> = { ...career!.lineup };
    if (playerId) {
      for (const k of Object.keys(lineup)) {
        if (lineup[Number(k)] === playerId) lineup[Number(k)] = null;
      }
      lineup[slotIdx] = playerId;
      applyCareer({ ...career!, lineup }, "Pemain ditugaskan ke slot.");
    } else {
      lineup[slotIdx] = null;
      applyCareer({ ...career!, lineup }, "Pemain dilepas dari slot.");
    }
  }

  const applyFormation = (formationId: string) => {
    const fresh = createTactic(activeTactic.name, formationId);
    updateTactic(
      { ...activeTactic, formationId, customSlots: undefined, roles: fresh.roles },
      `Formasi diubah ke ${getFormation(formationId)?.name ?? formationId}.`,
    );
  };

  const applyPhilosophy = (philosophy: PhilosophyId) => {
    updateTactic(
      { ...activeTactic, teamInstructions: defaultInstructions(philosophy) },
      `Instruksi tim diatur mengikuti filosofi ${PHILOSOPHY_LABELS[philosophy]}.`,
    );
  };

  const setInstruction = (
    section: keyof TeamInstructions,
    field: string,
    value: string | boolean,
  ) => {
    const next: TeamInstructions = {
      ...activeTactic.teamInstructions,
      [section]: { ...activeTactic.teamInstructions[section], [field]: value },
    };
    updateTactic({ ...activeTactic, teamInstructions: next });
  };

  const toggleIndividual = (instruction: string) => {
    if (!selectedPlayer) return;
    const current = activeTactic.individualInstructions[selectedPlayer.id] ?? [];
    const next = current.includes(instruction)
      ? current.filter((x) => x !== instruction)
      : [...current, instruction];
    updateTactic({
      ...activeTactic,
      individualInstructions: {
        ...activeTactic.individualInstructions,
        [selectedPlayer.id]: next,
      },
    });
  };

  const saveAsPreset = () => {
    const name = presetName.trim() || `${activeTactic.name} Kustom`;
    const copy = duplicateTactic(activeTactic);
    copy.name = name;
    if (!copy.customSlots) copy.customSlots = slots.map((s) => ({ ...s }));
    applyCareer(
      { ...career!, tactics: [...career.tactics, copy], activeTacticId: copy.id },
      `Preset "${name}" disimpan dan diaktifkan.`,
    );
    setPresetName("");
  };

  const addManualPlayer = () => {
    const name = manualName.trim();
    if (!name) {
      setNotice("Isi nama pemain dulu.");
      return;
    }
    const overall = clamp(manualOverall, 40, 99);
    const attrs =
      manualDetail === "GK"
        ? buildAttributes(overall, {
            reflexes: overall,
            handling: overall,
            diving: overall,
            oneOnOne: overall,
            aerialAbility: overall,
            distribution: overall,
            communication: overall,
          })
        : buildAttributes(overall);
    const player: Player = {
      id: `manual-${Date.now()}`,
      name,
      clubId: career!.contract.clubId,
      leagueId: null,
      position: manualDetail === "GK" ? "GK" : ["ST", "CF", "LW", "RW"].includes(manualDetail) ? "FW" : ["CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB"].includes(manualDetail) ? "DF" : "MF",
      detail: manualDetail,
      number: null,
      nationality: "—",
      dob: null,
      age: null,
      overall,
      potential: overall,
      attributes: attrs,
      fitness: 100,
      morale: 70,
      sharpness: 70,
      marketValue: 0,
      salary: 0,
      provenance: { source: "SIMULASI — pemain manual", isSimulated: true },
    };
    const next = [...roster, player];
    setRoster(next);
    localStorage.setItem(ROSTER_KEY, JSON.stringify(next.filter((p) => p.id.startsWith("manual-"))));
    setManualName("");
    setNotice(`Pemain manual "${name}" ditambahkan (data diisi sendiri).`);
  }

  const removeManualPlayer = (id: string) => {
    const next = roster.filter((p) => p.id !== id);
    setRoster(next);
    localStorage.setItem(ROSTER_KEY, JSON.stringify(next.filter((p) => p.id.startsWith("manual-"))));
    if (selectedPlayerId === id && selectedSlot !== null) assignPlayer(selectedSlot, null);
    setNotice("Pemain manual dihapus.");
  }

  return (
    <main className="cl-fade-up mx-auto max-w-7xl px-4 py-6">
      <p className="hidden text-center text-sm text-amber-300 portrait:block lg:hidden">
        Putar perangkat ke landscape untuk pengalaman tactical editor terbaik.
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="cl-eyebrow">Editor Taktik · Musim {career.season}</p>
          <h1 className="cl-display text-4xl sm:text-[2.75rem]">Taktik</h1>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            {career.manager.name} · Filosofi: {PHILOSOPHY_LABELS[career.manager.philosophy]} · Musim {career.season}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              validation.valid ? "bg-pitch-500/20 text-[var(--cl-pitch-bright)]" : "bg-red-500/20 text-red-300"
            }`}
          >
            {validation.valid ? "✓ Formasi valid (11 pemain, 1 GK)" : `⚠ ${validation.reasons[0]}`}
          </span>
          {isCustom && (
            <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-300">
              Formasi Kustom
            </span>
          )}
        </div>
      </div>

      {notice && (
        <div className="mt-4 rounded-xl border border-pitch-500/50 bg-pitch-500/10 px-4 py-2 text-sm text-[var(--cl-pitch-bright)]">
          {notice}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ------------------------------ Kiri: lapangan ------------------------------ */}
        <section className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-xl border border-[var(--cl-line)]">
              <button
                type="button"
                onClick={() => setPhase("inPossession")}
                className={`px-4 py-2 text-sm font-bold transition ${
                  phase === "inPossession" ? "bg-pitch-500 text-white" : "bg-[var(--cl-surface)] text-[var(--cl-text-2)] hover:bg-[var(--cl-surface-2)]"
                }`}
              >
                Saat Menguasai Bola
              </button>
              <button
                type="button"
                onClick={() => setPhase("outOfPossession")}
                className={`px-4 py-2 text-sm font-bold transition ${
                  phase === "outOfPossession" ? "bg-pitch-500 text-white" : "bg-[var(--cl-surface)] text-[var(--cl-text-2)] hover:bg-[var(--cl-surface-2)]"
                }`}
              >
                Saat Kehilangan Bola
              </button>
            </div>
            <span className="text-xs text-[var(--cl-text-3)]">
              {phase === "inPossession"
                ? "Bentuk menyerang: tim naik dan melebar."
                : "Bentuk bertahan: tim turun dan merapat."}
            </span>
          </div>

          {/* Lapangan 2D */}
          <div
            ref={pitchRef}
            className="relative mx-auto mt-3 aspect-[68/105] w-full max-w-[540px] touch-none select-none overflow-hidden rounded-2xl border border-[var(--cl-line)]"
            style={{
              background:
                "repeating-linear-gradient(0deg, #15803d 0 12.5%, #166534 12.5% 25%), linear-gradient(180deg, #15803d, #14532d)",
            }}
            aria-label="Lapangan taktik"
          >
            {/* Garis lapangan */}
            <div className="pointer-events-none absolute inset-3 rounded-sm border-2 border-white/80" />
            <div className="pointer-events-none absolute left-3 right-3 top-1/2 h-0.5 -translate-y-1/2 bg-white/80" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[16%] w-[24%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/80" />
            <div className="pointer-events-none absolute left-1/2 top-3 h-[13%] w-[56%] -translate-x-1/2 border-2 border-t-0 border-white/80" />
            <div className="pointer-events-none absolute left-1/2 top-3 h-[5.5%] w-[30%] -translate-x-1/2 border-2 border-t-0 border-white/80" />
            <div className="pointer-events-none absolute bottom-3 left-1/2 h-[13%] w-[56%] -translate-x-1/2 border-2 border-b-0 border-white/80" />
            <div className="pointer-events-none absolute bottom-3 left-1/2 h-[5.5%] w-[30%] -translate-x-1/2 border-2 border-b-0 border-white/80" />
            <div className="pointer-events-none absolute left-1/2 top-[16%] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white/80" />
            <div className="pointer-events-none absolute bottom-[16%] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white/80" />
            <div className="pointer-events-none absolute left-1/2 top-3 h-1 w-1 -translate-x-1/2 rounded-full bg-white" />
            <span className="pointer-events-none absolute bottom-4 left-4 text-[10px] font-bold uppercase tracking-widest text-white/60">
              Menyerang ke atas
            </span>

            {displaySlots.map((slot, i) => {
              const playerId = career.lineup[i] ?? null;
              const player = playerId ? (rosterById.get(playerId) ?? assignable.find((p) => p.id === playerId)) : undefined;
              const isDragging = drag?.slot === i;
              const left = isDragging ? drag.x : slot.x;
              const top = isDragging ? 100 - drag.y : 100 - slot.y;
              const isSelected = selectedSlot === i;
              return (
                <button
                  key={i}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDrag({
                      slot: i,
                      x: slot.x,
                      y: slot.y,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      moved: false,
                    });
                  }}
                  className={`absolute z-10 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 cursor-grab flex-col items-center justify-center rounded-full border-2 text-[10px] font-black leading-tight shadow-lg transition-colors active:cursor-grabbing ${
                    slot.position === "GK"
                      ? "border-amber-300 bg-amber-500/90 text-black"
                      : isSelected
                        ? "border-pitch-300 bg-pitch-500 text-white ring-4 ring-pitch-300/40"
                        : "border-white/70 bg-[var(--cl-surface-2)]/90 text-white hover:border-pitch-300"
                  }`}
                  style={{ left: `${left}%`, top: `${top}%` }}
                  title={`Slot ${i + 1}: ${slot.detail}${player ? ` — ${player.name}` : " (kosong)"}. Klik untuk memilih, seret untuk memindahkan.`}
                >
                  <span>{slot.detail}</span>
                  <span className="max-w-[44px] truncate text-[8px] font-semibold">
                    {player ? shortName(player.name) : "—"}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-center text-xs text-[var(--cl-text-3)]">
            Klik slot untuk memilih pemain &amp; role. Seret slot untuk memindahkan posisi secara bebas —
            formasi berubah menjadi kustom.
          </p>

          {/* Pilih formasi */}
          <h2 className="mt-5 text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
            Formasi Bawaan
          </h2>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {FORMATIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => applyFormation(f.id)}
                className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                  activeTactic.formationId === f.id && !isCustom
                    ? "border-pitch-400 bg-pitch-500/20 text-[var(--cl-pitch-bright)]"
                    : "border-[var(--cl-line)] bg-[var(--cl-surface)] text-[var(--cl-text)] hover:border-pitch-500/60"
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>

          {/* Simpan sebagai preset */}
          <div className="cl-card-static mt-4 flex flex-wrap items-center gap-2 p-3">
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder={`Nama preset, mis. "${activeTactic.name} Kustom"`}
              className="cl-input min-w-0 flex-1"
            />
            <button
              type="button"
              onClick={saveAsPreset}
              className="cl-btn-primary"
            >
              Simpan sebagai Preset
            </button>
            {isCustom && (
              <button
                type="button"
                onClick={() =>
                  updateTactic(
                    { ...activeTactic, customSlots: undefined },
                    `Kembali ke formasi bawaan ${activeTactic.formationId}.`,
                  )
                }
                className="cl-btn-ghost"
              >
                Kembalikan ke Formasi Bawaan
              </button>
            )}
          </div>
        </section>

        {/* --------------------------- Kanan: panel-panel --------------------------- */}
        <aside className="min-w-0 space-y-5">
          {/* Daftar preset */}
          <section className="cl-card-static p-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              Preset Taktik ({career.tactics.length})
            </h2>
            <ul className="mt-3 space-y-2">
              {career.tactics.map((t) => {
                const isActive = t.id === activeTactic.id;
                return (
                  <li
                    key={t.id}
                    className={`rounded-xl border p-3 ${
                      isActive ? "border-pitch-400 bg-pitch-500/10" : "border-[var(--cl-line)] bg-[var(--cl-surface-2)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">
                          {t.name} {isActive && <span className="text-[var(--cl-pitch-bright)]">● Aktif</span>}
                        </p>
                        <p className="text-xs text-[var(--cl-text-2)]">
                          {getFormation(t.formationId)?.name ?? t.formationId}
                          {t.customSlots ? " · Kustom" : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() =>
                              applyCareer({ ...career!, activeTacticId: t.id }, `Taktik "${t.name}" diaktifkan.`)
                            }
                            className="rounded-md bg-[var(--cl-pitch)] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#28c465]"
                          >
                            Aktifkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const copy = duplicateTactic(t);
                            applyCareer(
                              { ...career!, tactics: [...career.tactics, copy] },
                              `Taktik "${t.name}" digandakan.`,
                            );
                          }}
                          className="rounded-lg border border-[var(--cl-line)] px-2.5 py-1.5 text-xs font-semibold text-[var(--cl-text)] hover:bg-[var(--cl-surface-2)]"
                        >
                          Gandakan
                        </button>
                        {confirmDeleteId === t.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              const remaining = career!.tactics.filter((x) => x.id !== t.id);
                              setConfirmDeleteId(null);
                              applyCareer(
                                {
                                  ...career!,
                                  tactics: remaining,
                                  activeTacticId:
                                    career!.activeTacticId === t.id
                                      ? (remaining[0]?.id ?? null)
                                      : career!.activeTacticId,
                                },
                                `Taktik "${t.name}" dihapus.`,
                              );
                            }}
                            className="rounded-lg bg-red-500 px-2.5 py-1.5 text-xs font-bold text-white"
                          >
                            Ya, Hapus
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={career.tactics.length <= 1}
                            onClick={() => setConfirmDeleteId(t.id)}
                            className="rounded-lg border border-red-500/50 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-40"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                    {confirmDeleteId === t.id && (
                      <p className="mt-2 text-xs text-amber-300">
                        Hapus taktik ini? Tindakan ini tidak bisa dibatalkan.
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="ml-2 underline"
                        >
                          Batal
                        </button>
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => {
                const tactic = createTactic(`Taktik ${career!.tactics.length + 1}`, "4-3-3", career!.manager.philosophy);
                applyCareer(
                  { ...career!, tactics: [...career.tactics, tactic], activeTacticId: tactic.id },
                  `Taktik baru "${tactic.name}" dibuat dan diaktifkan.`,
                );
              }}
              className="mt-3 w-full rounded-lg border border-dashed border-pitch-500/60 px-3 py-2 text-sm font-bold text-[var(--cl-pitch-bright)] transition hover:bg-pitch-500/10"
            >
              + Taktik Baru (4-3-3)
            </button>
          </section>

          {/* Panel slot terpilih: pemain + role */}
          <section className="cl-card-static p-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              Slot Terpilih
            </h2>
            {selectedSlotData && selectedSlot !== null ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm">
                  Slot {selectedSlot + 1} · <strong>{selectedSlotData.detail}</strong> (
                  {selectedSlotData.position}) · x {selectedSlotData.x}, y {selectedSlotData.y}
                </p>
                <label className="block text-xs font-semibold text-[var(--cl-text-2)]">
                  Pemain
                  <select
                    value={selectedPlayerId ?? ""}
                    onChange={(e) => assignPlayer(selectedSlot, e.target.value || null)}
                    className="cl-input mt-1 w-full"
                  >
                    <option value="">— Kosong —</option>
                    {assignable.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.detail} · OVR {p.overall})
                        {p.provenance.isSimulated ? " · SIMULASI" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedPlayer && (
                  <p className="text-xs text-[var(--cl-text-2)]">
                    Kebugaran {selectedPlayer.fitness} · Moral {selectedPlayer.morale} ·
                    Ketajaman {selectedPlayer.sharpness}
                    {selectedPlayer.provenance.isSimulated && " · Atribut adalah estimasi game."}
                  </p>
                )}
                <label className="block text-xs font-semibold text-[var(--cl-text-2)]">
                  Role
                  <select
                    value={selectedRoleId ?? ""}
                    onChange={(e) =>
                      updateTactic({
                        ...activeTactic,
                        roles: { ...activeTactic.roles, [selectedSlot]: e.target.value },
                      })
                    }
                    className="cl-input mt-1 w-full"
                  >
                    {ROLES.map((r) => {
                      const score =
                        selectedPlayer && r.id === selectedRoleId
                          ? selectedSuitability
                          : selectedPlayer
                            ? roleSuitability(selectedPlayer, r.id)
                            : null;
                      return (
                        <option key={r.id} value={r.id}>
                          {r.name}
                          {score !== null ? ` — ${score} (${suitabilityLabel(score)})` : ""}
                        </option>
                      );
                    })}
                  </select>
                </label>
                {selectedRole && (
                  <div className="rounded-xl bg-[var(--cl-surface-2)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold">{selectedRole.name}</p>
                      {selectedSuitability !== null ? (
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            selectedSuitability >= 80
                              ? "bg-pitch-500/20 text-[var(--cl-pitch-bright)]"
                              : selectedSuitability >= 65
                                ? "bg-pitch-500/10 text-[var(--cl-pitch-bright)]"
                                : selectedSuitability >= 50
                                  ? "bg-amber-400/20 text-amber-300"
                                  : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          {selectedSuitability} · {suitabilityLabel(selectedSuitability)}
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--cl-surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--cl-text-2)]">
                          Pilih pemain untuk melihat kecocokan
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--cl-text-2)]">
                      {selectedRole.description}
                    </p>
                    <p className="mt-2 text-xs text-[var(--cl-text-2)]">
                      Atribut kunci:{" "}
                      {selectedRole.keyAttributes
                        .map((a) =>
                          selectedPlayer ? `${a} ${selectedPlayer.attributes[a] ?? 50}` : a,
                        )
                        .join(" · ")}
                    </p>
                    <p className="mt-1 text-xs text-[var(--cl-text-3)]">
                      Posisi cocok: {selectedRole.suitableDetails.join(", ")}
                    </p>
                  </div>
                )}

                {/* Instruksi individu */}
                {selectedPlayer && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                      Instruksi Individu — {shortName(selectedPlayer.name)}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {INDIVIDUAL_INSTRUCTIONS.map((inst) => {
                        const on = selectedIndividual.includes(inst);
                        return (
                          <button
                            key={inst}
                            type="button"
                            onClick={() => toggleIndividual(inst)}
                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                              on
                                ? "border-pitch-400 bg-pitch-500 text-white"
                                : "border-[var(--cl-line)] bg-[var(--cl-surface-2)] text-[var(--cl-text-2)] hover:border-pitch-500/60"
                            }`}
                          >
                            {inst}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                Klik salah satu slot di lapangan untuk mengatur pemain, role, dan instruksi
                individunya.
              </p>
            )}
          </section>

          {/* Instruksi tim */}
          <section className="cl-card-static p-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              Instruksi Tim
            </h2>
            <div className="mt-3">
              <p className="text-xs font-semibold text-[var(--cl-text-2)]">Filosofi (preset instruksi)</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(Object.keys(PHILOSOPHY_LABELS) as PhilosophyId[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => applyPhilosophy(p)}
                    className="rounded-full border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--cl-text)] transition hover:border-pitch-400 hover:text-[var(--cl-pitch-bright)]"
                  >
                    {PHILOSOPHY_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>

            <InstructionGroup title="Saat Menguasai Bola (In Possession)">
              <SelectField
                label="Lebar permainan"
                value={activeTactic.teamInstructions.inPossession.width}
                options={["Sempit", "Sedang", "Lebar"]}
                onChange={(v) => setInstruction("inPossession", "width", v)}
              />
              <SelectField
                label="Tempo"
                value={activeTactic.teamInstructions.inPossession.tempo}
                options={["Lambat", "Sedang", "Cepat", "Sangat Cepat"]}
                onChange={(v) => setInstruction("inPossession", "tempo", v)}
              />
              <SelectField
                label="Directness umpan"
                value={activeTactic.teamInstructions.inPossession.passingDirectness}
                options={["Pendek", "Campuran", "Langsung"]}
                onChange={(v) => setInstruction("inPossession", "passingDirectness", v)}
              />
              <SelectField
                label="Build-up"
                value={activeTactic.teamInstructions.inPossession.buildUp}
                options={["Dari Belakang", "Campuran", "Panjang"]}
                onChange={(v) => setInstruction("inPossession", "buildUp", v)}
              />
              <ToggleField
                label="Work ball into box"
                checked={activeTactic.teamInstructions.inPossession.workBallIntoBox}
                onChange={(v) => setInstruction("inPossession", "workBallIntoBox", v)}
              />
              <ToggleField
                label="Early crosses"
                checked={activeTactic.teamInstructions.inPossession.earlyCrosses}
                onChange={(v) => setInstruction("inPossession", "earlyCrosses", v)}
              />
            </InstructionGroup>

            <InstructionGroup title="Transisi (In Transition)">
              <ToggleField
                label="Counter-press (rebut seketika)"
                checked={activeTactic.teamInstructions.inTransition.counterPress}
                onChange={(v) => setInstruction("inTransition", "counterPress", v)}
              />
              <ToggleField
                label="Serangan balik cepat"
                checked={activeTactic.teamInstructions.inTransition.counterAttack}
                onChange={(v) => setInstruction("inTransition", "counterAttack", v)}
              />
              <ToggleField
                label="Regroup (kembali ke bentuk)"
                checked={activeTactic.teamInstructions.inTransition.regroup}
                onChange={(v) => setInstruction("inTransition", "regroup", v)}
              />
              <SelectField
                label="Distribusi kiper"
                value={activeTactic.teamInstructions.inTransition.gkDistribution}
                options={["Pendek", "Campuran", "Panjang"]}
                onChange={(v) => setInstruction("inTransition", "gkDistribution", v)}
              />
            </InstructionGroup>

            <InstructionGroup title="Saat Kehilangan Bola (Out of Possession)">
              <SelectField
                label="Garis pertahanan"
                value={activeTactic.teamInstructions.outOfPossession.defensiveLine}
                options={["Rendah", "Sedang", "Tinggi", "Sangat Tinggi"]}
                onChange={(v) => setInstruction("outOfPossession", "defensiveLine", v)}
              />
              <SelectField
                label="Garis pressing"
                value={activeTactic.teamInstructions.outOfPossession.lineOfEngagement}
                options={["Rendah", "Sedang", "Tinggi"]}
                onChange={(v) => setInstruction("outOfPossession", "lineOfEngagement", v)}
              />
              <SelectField
                label="Intensitas pressing"
                value={activeTactic.teamInstructions.outOfPossession.pressingIntensity}
                options={["Rendah", "Sedang", "Tinggi", "Ekstrem"]}
                onChange={(v) => setInstruction("outOfPossession", "pressingIntensity", v)}
              />
              <SelectField
                label="Intensitas tekel"
                value={activeTactic.teamInstructions.outOfPossession.tackling}
                options={["Hati-hati", "Normal", "Agresif"]}
                onChange={(v) => setInstruction("outOfPossession", "tackling", v)}
              />
              <ToggleField
                label="Jebakan offside"
                checked={activeTactic.teamInstructions.outOfPossession.offsideTrap}
                onChange={(v) => setInstruction("outOfPossession", "offsideTrap", v)}
              />
            </InstructionGroup>
          </section>

          {/* Tambah pemain manual */}
          <section className="cl-card-static p-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              Pemain Manual (SIMULASI)
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--cl-text-2)]">
              Database pemain dunia (Impl-1) belum tersedia — sementara itu kamu bisa
              menambahkan pemain dengan data yang kamu isi sendiri untuk menguji editor
              taktik. Pemain manual ditandai SIMULASI dan bukan data resmi.
            </p>
            <div className="mt-3 space-y-2">
              <input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nama pemain"
                className="cl-input w-full"
              />
              <div className="flex gap-2">
                <select
                  value={manualDetail}
                  onChange={(e) => setManualDetail(e.target.value)}
                  className="cl-input flex-1"
                >
                  {DETAIL_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-xs text-[var(--cl-text-2)]">
                  OVR
                  <input
                    type="number"
                    min={40}
                    max={99}
                    value={manualOverall}
                    onChange={(e) => setManualOverall(Number(e.target.value) || 70)}
                    className="cl-input w-16 px-2"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={addManualPlayer}
                className="cl-btn-primary w-full justify-center"
              >
                + Tambah Pemain Manual
              </button>
            </div>
            {roster.filter((p) => p.id.startsWith("manual-")).length > 0 && (
              <ul className="mt-3 space-y-1">
                {roster
                  .filter((p) => p.id.startsWith("manual-"))
                  .map((p) => (
                    <li key={p.id} className="flex items-center justify-between text-sm">
                      <span>
                        {p.name} ({p.detail} · OVR {p.overall})
                      </span>
                      <button
                        type="button"
                        onClick={() => removeManualPlayer(p.id)}
                        className="text-xs font-semibold text-red-300 hover:underline"
                      >
                        Hapus
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}

function InstructionGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4 border-t border-[var(--cl-line)] pt-3">
      <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--cl-pitch-bright)]">{title}</h3>
      <div className="mt-2 space-y-2">{children}</div>
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className="text-[var(--cl-text-2)]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cl-input px-2 py-1.5"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
      <span className="text-[var(--cl-text-2)]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? "bg-pitch-500" : "bg-[var(--cl-surface-3)]"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </label>
  );
}

// INTEGRATE-A: bungkus halaman legacy di dalam shell game — tombol
// "Back to Title" konsisten. Logika halaman TIDAK diubah.
export default function TacticsPage() {
  return (
    <GameLegacyWrapper title="Taktik">
      <TacticsPageInner />
    </GameLegacyWrapper>
  );
}
