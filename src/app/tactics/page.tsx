"use client";
import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";


import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { GameGauge, GameSelect, GameTabs, GameToggle, StatBar } from "@/components/game/ui-kit";
import { formatLabelValue, joinWithSeparator, joinWithSpaces } from "@/lib/game/format";
import type {
  CareerState,
  Formation,
  FormationSlot,
  PhilosophyId,
  Player,
  PlayerAttributes,
  RoleId,
  Tactic,
  TeamInstructions,
} from "@/lib/data/types";
import { getPlayersByClub } from "@/lib/data/loader";
import { loadCareer, saveCareer } from "@/lib/store/career-store";
import { loadActiveGameCareer, saveGameCareer } from "@/lib/game/career-store";
import { gameCareerToLegacyCareer } from "@/lib/game/game-career-legacy";
import { loadTrainingState } from "@/lib/game/training-store";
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
  // FIX-4 (V2 §7): karier game tanpa karier klasik tidak lagi menemui
  // jalan buntu — taktik dimuat dari karier game aktif. key null
  // menandai karier turunan game (dipakai pemanggil untuk notice +
  // menunda tulis key legacy sampai pengguna mengubah sesuatu).
  const derived = gameCareerToLegacyCareer(loadActiveGameCareer());
  if (derived) return { career: derived, key: null };
  return { career: null, key: null };
}

/** Hasil simpan — dipakai agar notice "tersimpan" hanya muncul bila
 * penyimpanan benar-benar berhasil (Batch 7: error kuota jangan ditelan).
 * saveCareer legacy menelan error (write() catch), jadi legacy
 * diverifikasi dengan membaca kembali key-nya. */
interface PersistResult {
  gameOk: boolean;
  legacyOk: boolean | null;
  error: string | null;
}

function isQuotaError(err: unknown): boolean {
  return (
    err instanceof DOMException &&
    (err.name === "QuotaExceededError" ||
      err.name === "NS_ERROR_DOM_QUOTA_REACHED")
  );
}

async function persistCareerSafe(
  career: CareerState,
  key: string | null,
): Promise<PersistResult> {
  // Batch 1 ROOT: tulis ke GAME dulu (sumber kebenaran — lineup/taktik
  // disimpan di CareerGame). Write-back legacy hanya bila key legacy
  // ASLI ada; key null = karier turunan game → JANGAN buat key legacy
  // baru diam-diam.
  let gameOk = false;
  let gameError: string | null = null;
  try {
    const activeGame = loadActiveGameCareer();
    if (activeGame && activeGame.clubId === career.contract.clubId) {
      saveGameCareer({
        ...activeGame,
        lineup: { ...career.lineup },
        bench: [...career.bench],
        tactics: career.tactics,
        activeTacticId: career.activeTacticId,
      });
      gameOk = true;
    }
  } catch (err) {
    // saveGameCareer MELEMPAR error kuota (writeStrict) — jangan ditelan:
    // pemanggil wajib menampilkannya, bukan mengklaim sukses.
    gameError = isQuotaError(err)
      ? "Penyimpanan perangkat penuh (kuota localStorage habis)."
      : "Gagal menyimpan ke karier game.";
  }
  if (key === null) {
    return { gameOk, legacyOk: null, error: gameOk ? null : gameError };
  }
  let legacyOk = false;
  try {
    saveCareer(career);
    // saveCareer menelan error — verifikasi dengan membaca kembali.
    const raw =
      typeof window !== "undefined"
        ? window.localStorage.getItem(CAREER_KEY)
        : null;
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    legacyOk =
      !!parsed &&
      typeof parsed === "object" &&
      Array.isArray((parsed as { tactics?: unknown }).tactics) &&
      ((parsed as { tactics: unknown[] }).tactics.length ===
        career.tactics.length) &&
      (parsed as { activeTacticId?: unknown }).activeTacticId ===
        career.activeTacticId;
  } catch {
    legacyOk = false;
  }
  if (!legacyOk && key !== CAREER_KEY && typeof window !== "undefined") {
    try {
      localStorage.setItem(key, JSON.stringify(career));
      legacyOk = true;
    } catch {
      // Tetap false — error jujur di bawah.
    }
  }
  const ok = gameOk || legacyOk;
  return {
    gameOk,
    legacyOk,
    error: ok
      ? null
      : (gameError ??
        "Gagal menyimpan — penyimpanan perangkat penuh atau tidak tersedia."),
  };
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

/** Maksimal taktik tersimpan — pola FM26/27 (maks. 4 taktik). */
const MAX_TACTICS = 4;

/** Tampilan fase lapangan: gabungan + dua fase + keduanya (dual pitch ala V16/V17). */
type PitchPhase = "combined" | PhaseView | "both";

/**
 * Kode singkat + warna peran ala FM26 (V17): magenta ST, ungu W, biru AM,
 * teal WB/BPD, emas GK. Warna dipakai untuk token pemain di lapangan.
 */
const ROLE_STYLE: Record<string, { code: string; color: string }> = {
  "sweeper-keeper": { code: "SK", color: "#f59e0b" },
  "ball-playing-defender": { code: "BPD", color: "#14b8a6" },
  "central-defender": { code: "CB", color: "#14b8a6" },
  "wide-centre-back": { code: "WCB", color: "#14b8a6" },
  "full-back": { code: "FB", color: "#14b8a6" },
  "wing-back": { code: "WB", color: "#14b8a6" },
  "inverted-full-back": { code: "IFB", color: "#14b8a6" },
  "defensive-midfielder": { code: "DM", color: "#3b82f6" },
  "deep-lying-playmaker": { code: "DLP", color: "#3b82f6" },
  "box-to-box-midfielder": { code: "BBM", color: "#3b82f6" },
  mezzala: { code: "MEZ", color: "#3b82f6" },
  "advanced-playmaker": { code: "AP", color: "#3b82f6" },
  "shadow-striker": { code: "SS", color: "#3b82f6" },
  winger: { code: "W", color: "#8b5cf6" },
  "inside-forward": { code: "IF", color: "#8b5cf6" },
  "inverted-winger": { code: "IW", color: "#8b5cf6" },
  "pressing-forward": { code: "PF", color: "#ec4899" },
  "advanced-forward": { code: "AF", color: "#ec4899" },
  "target-forward": { code: "TF", color: "#ec4899" },
  "false-nine": { code: "F9", color: "#ec4899" },
};

function roleStyleFor(roleId: string | null, position: string): { code: string; color: string } {
  if (roleId && ROLE_STYLE[roleId]) return ROLE_STYLE[roleId];
  if (position === "GK") return { code: "GK", color: "#f59e0b" };
  if (position === "DF") return { code: "DF", color: "#14b8a6" };
  if (position === "FW") return { code: "FW", color: "#ec4899" };
  return { code: "MF", color: "#3b82f6" };
}

function TacticsPageInner() {
  const [loading, setLoading] = useState(true);
  const [career, setCareer] = useState<CareerState | null>(null);
  const [careerKey, setCareerKey] = useState<string | null>(null);
  const [roster, setRoster] = useState<Player[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(0);
  const [phase, setPhase] = useState<PitchPhase>("combined");
  const [presetName, setPresetName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Batch 7: indikator "tersimpan pada" + error simpan yang jujur. */
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [manualName, setManualName] = useState("");
  const [manualDetail, setManualDetail] = useState("ST");
  const [manualOverall, setManualOverall] = useState(70);
  /** Karier turunan karier game (FIX-4): tidak ada karier klasik. */
  const [derivedFromGame, setDerivedFromGame] = useState(false);

  // Muat karier + roster sekali saat halaman dibuka.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { career: found, key } = await loadCareerSafe();
      if (cancelled) return;
      if (found) {
        let next = found;
        // key null = karier turunan game (lihat loadCareerSafe).
        const derived = key === null;
        // Pastikan selalu ada minimal satu taktik untuk diedit.
        if (next.tactics.length === 0) {
          const tactic = createTactic("Taktik Utama", "4-3-3", next.manager.philosophy);
          next = { ...next, tactics: [tactic], activeTacticId: tactic.id };
          // Karier turunan game: JANGAN tulis key legacy saat sekadar
          // membuka halaman — taktik default hanya di memori sampai
          // pengguna mengubah sesuatu (baru tersimpan sebagai karier
          // klasik, dijelaskan lewat banner di bawah).
          if (!derived) await persistCareerSafe(next, key);
        }
        setCareer(next);
        setCareerKey(key);
        setDerivedFromGame(derived);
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
    // Batch 7: klaim "tersimpan" hanya bila persist benar-benar berhasil;
    // bila gagal (mis. kuota habis), tampilkan error — jangan klaim sukses.
    void persistCareerSafe(next, careerKey).then((res) => {
      if (res.gameOk || res.legacyOk) {
        setSavedAt(
          new Date().toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        );
        setSaveError(null);
        if (note) setNotice(note);
      } else {
        setSaveError(
          `${res.error ?? "Gagal menyimpan."} Perubahan hanya ada di layar ini dan hilang bila halaman dimuat ulang.`,
        );
      }
    });
  }

  function updateTactic(next: Tactic, note?: string) {
    if (!career) return;
    applyCareer(
      { ...career, tactics: career.tactics.map((t) => (t.id === next.id ? next : t)) },
      note,
    );
  }

  // --- Pindah slot (drag & drop dari komponen TacticsPitch) ---------------
  // pitch mengirim koordinat dasar formasi (x 0–100 kiri→kanan,
  // y 0–100 belakang→depan); validasi + penyimpanan tetap di sini.
  function handleSlotMove(slotIdx: number, baseX: number, baseY: number) {
    if (!activeTactic) return;
    const slots = tacticSlots(activeTactic);
    const nextSlots: FormationSlot[] = slots.map((s, i) =>
      i === slotIdx
        ? { ...s, x: clamp(Math.round(baseX), 3, 97), y: clamp(Math.round(baseY), 3, 97) }
        : { ...s },
    );
    const validation = validateFormation(nextSlots);
    if (!validation.valid) {
      setNotice(`Posisi tidak valid: ${validation.reasons[0]}`);
    } else {
      updateTactic(
        { ...activeTactic, customSlots: nextSlots },
        "Posisi slot dipindahkan — taktik menjadi formasi kustom.",
      );
    }
  }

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
  const ipSlots = shapeForPhase(slots, "inPossession");
  const oopSlots = shapeForPhase(slots, "outOfPossession");
  const singleSlots =
    phase === "inPossession" ? ipSlots : phase === "outOfPossession" ? oopSlots : slots;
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

  // Pemain XI per slot + role per slot — dipakai lapangan & gauge efektivitas.
  const lineupPlayers: (Player | undefined)[] = slots.map((_, i) => {
    const id = career.lineup[i] ?? null;
    return id ? (rosterById.get(id) ?? assignable.find((p) => p.id === id)) : undefined;
  });
  const roleIds: RoleId[] = slots.map(
    (_, i) => activeTactic.roles[i] ?? defaultRoleForSlot(slots[i]),
  );
  const benchPlayers: (Player | null)[] = career.bench.map(
    (id) => rosterById.get(id) ?? assignable.find((p) => p.id === id) ?? null,
  );
  // Batch 7: pemain placeholder = ID lineup yang tidak ditemukan di
  // database (nama = ID mentah, OVR 60, SIMULASI) — beri penjelasan.
  const placeholderCount = lineupPlayers.filter(
    (p) => p !== undefined && p.provenance.isSimulated && p.name === p.id,
  ).length;

  // Efektivitas taktik — 4 gauge ala FM27 (V01 2:40–2:51), dihitung dari
  // keadaan nyata XI: kecocokan role, OVR, moral, dan kelengkapan susunan.
  // Batch 7: drill taktik dari TrainingScreen menaikkan Pemahaman Taktik
  // (+2 per drill taktik, maks. +20, dari 50 sesi latihan terakhir klub
  // ini) — taktik yang dilatih benar-benar terasa di gauge ini.
  const assignedCount = lineupPlayers.filter((p) => p !== undefined).length;
  let tacticalDrillCount = 0;
  try {
    tacticalDrillCount = (
      loadTrainingState(career.contract.clubId)?.sessions ?? []
    ).filter((s) => s.kind === "tactical").length;
  } catch {
    tacticalDrillCount = 0;
  }
  const tacticalBonus = Math.min(20, tacticalDrillCount * 2);
  const effectiveness = {
    understanding:
      assignedCount > 0
        ? clamp(
            Math.round(
              lineupPlayers.reduce(
                (sum, p, i) => sum + (p ? roleSuitability(p, roleIds[i]) : 0),
                0,
              ) / assignedCount,
            ) + tacticalBonus,
            0,
            100,
          )
        : 0,
    ability:
      assignedCount > 0
        ? clamp(
            Math.round(
              ((lineupPlayers.reduce((sum, p) => sum + (p ? p.overall : 0), 0) /
                assignedCount -
                40) /
                59) *
                100,
            ),
            0,
            100,
          )
        : 0,
    buyIn:
      assignedCount > 0
        ? Math.round(
            lineupPlayers.reduce((sum, p) => sum + (p ? p.morale : 0), 0) /
              assignedCount,
          )
        : 0,
    // Batch 7: dulu berlabel "Info Laga Berikut" padahal isinya
    // kelengkapan lineup — label diperbaiki.
    lineupCompleteness: Math.round((assignedCount / 11) * 100),
  };
  const effectivenessOverall = Math.round(
    (effectiveness.understanding +
      effectiveness.ability +
      effectiveness.buyIn +
      effectiveness.lineupCompleteness) /
      4,
  );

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
    // Batch 7: filosofi disimpan ke manager.philosophy (header menampilkan
    // filosofi dari sini) — dulu hanya instruksi tim yang berubah sehingga
    // header tak pernah berubah.
    if (!career) return;
    const nextTactic = {
      ...activeTactic,
      teamInstructions: defaultInstructions(philosophy),
    };
    applyCareer(
      {
        ...career,
        manager: { ...career.manager, philosophy },
        tactics: career.tactics.map((t) =>
          t.id === nextTactic.id ? nextTactic : t,
        ),
      },
      `Filosofi diubah ke ${PHILOSOPHY_LABELS[philosophy]} — instruksi tim mengikuti filosofi ini.`,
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
    if (career!.tactics.length >= MAX_TACTICS) {
      setNotice(`Maksimal ${MAX_TACTICS} taktik tersimpan — hapus salah satu dulu.`);
      return;
    }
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
    <main className="cl-fade-up mx-auto max-w-[1440px] px-3 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="cl-eyebrow">
            {joinWithSeparator(" · ", "Editor Taktik", formatLabelValue("Musim", career.season))}
          </p>
          <h1 className="cl-display text-3xl sm:text-4xl">Taktik</h1>
          <p className="mt-1 text-sm text-[var(--cl-text-2)]">
            {joinWithSeparator(
              " · ",
              career.manager.name,
              activeTactic.name,
              getFormation(activeTactic.formationId)?.name ?? activeTactic.formationId,
              formatLabelValue("Filosofi", PHILOSOPHY_LABELS[career.manager.philosophy]),
            )}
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

      {saveError && (
        <div className="mt-4 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-300" role="alert">
          {saveError}
        </div>
      )}

      {savedAt && !saveError && (
        <p className="mt-2 text-xs text-[var(--cl-text-3)]">
          Tersimpan pukul {savedAt} — formasi, posisi kustom, dan role tersimpan ke karier game dan dipakai di laga.
        </p>
      )}

      {derivedFromGame && (
        <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200" role="note">
          Taktik dimuat dari karier game aktif — perubahan yang kamu simpan di sini
          langsung tersimpan ke karier game (formasi, posisi kustom, dan role
          dipakai di laga). Kamu belum punya karier klasik, jadi tidak ada
          write-back legacy.
        </div>
      )}

      {/* Landscape-first: dua kolom bertahan sejak 760px (844×390 ikut dua kolom),
          bukan baru di lg — lapangan kiri, panel kanan (pola FM26/27). */}
      <div className="mt-4 grid gap-4 min-[760px]:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* ------------------------------ Kiri: lapangan ------------------------------ */}
        <section className="min-w-0">
          <GameTabs
            tabs={[
              { id: "combined", label: "Gabungan" },
              { id: "inPossession", label: "Menguasai Bola" },
              { id: "outOfPossession", label: "Kehilangan Bola" },
              { id: "both", label: "Keduanya" },
            ]}
            active={phase}
            onChange={(id) => setPhase(id as PitchPhase)}
            testId="tactics-phase-tabs"
          />
          <p className="mt-2 text-xs text-[var(--cl-text-3)]">
            {phase === "combined"
              ? "Bentuk dasar: susunan XI tanpa pergeseran fase."
              : phase === "inPossession"
                ? "Bentuk menyerang: tim naik dan melebar."
                : phase === "outOfPossession"
                  ? "Bentuk bertahan: tim turun dan merapat."
                  : "Dua bentuk berdampingan ala FM26: kiri saat menguasai bola, kanan saat kehilangan bola."}
          </p>

          {phase === "both" ? (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <TacticsPitch
                label="Saat Menguasai Bola"
                phase="inPossession"
                slots={ipSlots}
                lineupPlayers={lineupPlayers}
                roleIds={roleIds}
                selectedSlot={selectedSlot}
                onSelect={setSelectedSlot}
                onMove={handleSlotMove}
                compact
              />
              <TacticsPitch
                label="Saat Kehilangan Bola"
                phase="outOfPossession"
                slots={oopSlots}
                lineupPlayers={lineupPlayers}
                roleIds={roleIds}
                selectedSlot={selectedSlot}
                onSelect={setSelectedSlot}
                onMove={handleSlotMove}
                compact
              />
            </div>
          ) : (
            <TacticsPitch
              label={
                phase === "inPossession"
                  ? "Saat Menguasai Bola"
                  : phase === "outOfPossession"
                    ? "Saat Kehilangan Bola"
                    : "Bentuk Tim"
              }
              phase={phase === "combined" ? "combined" : phase}
              slots={singleSlots}
              lineupPlayers={lineupPlayers}
              roleIds={roleIds}
              selectedSlot={selectedSlot}
              onSelect={setSelectedSlot}
              onMove={handleSlotMove}
            />
          )}
          <p className="mt-2 text-center text-xs text-[var(--cl-text-3)]">
            Klik slot untuk memilih pemain &amp; role. Seret slot untuk memindahkan posisi secara bebas —
            formasi berubah menjadi kustom.
          </p>

          {/* Cadangan (S1–S15 ala FM26) — klik untuk menugaskan ke slot terpilih */}
          <h2 className="mt-5 text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
            {formatLabelValue("Cadangan", benchPlayers.length > 0 ? `S1–S${benchPlayers.length}` : null)}
          </h2>
          {benchPlayers.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {benchPlayers.map((p, i) => (
                <li key={`${p?.id ?? "kosong"}-${i}`}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!p) return;
                      if (selectedSlot === null) {
                        setNotice("Pilih slot di lapangan dulu, lalu klik cadangan untuk menugaskannya.");
                        return;
                      }
                      assignPlayer(selectedSlot, p.id);
                    }}
                    className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--cl-text)] transition hover:border-pitch-500/60"
                    title={p ? joinWithSeparator(" · ", p.name, p.detail, formatLabelValue("OVR", p.overall)) : "Slot cadangan kosong"}
                  >
                    {p
                      ? joinWithSeparator(
                          " · ",
                          `S${i + 1}`,
                          p.number ? `No. ${p.number}` : null,
                          shortName(p.name),
                          p.detail,
                        )
                      : `S${i + 1} — Kosong`}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-[var(--cl-text-3)]">
              Belum ada pemain cadangan — atur skuad dan bangku cadangan dari layar Skuad.
            </p>
          )}
          {placeholderCount > 0 && (
            <p className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs leading-relaxed text-amber-200" role="note">
              {placeholderCount} pemain di XI ini adalah placeholder (nama = ID mentah, OVR 60,
              SIMULASI) karena ID tersebut tidak ditemukan di database musim 2026/27 —
              atributnya estimasi game, bukan data resmi. Ganti lewat dropdown pemain di
              panel Slot Terpilih.
            </p>
          )}

          {/* Pilih formasi — grid visual: mini lapangan + titik slot (bukan dropdown) */}
          <h2 className="mt-5 text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
            Formasi Bawaan
          </h2>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {FORMATIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => applyFormation(f.id)}
                aria-pressed={activeTactic.formationId === f.id && !isCustom}
                className={`rounded-xl border p-2 text-center transition ${
                  activeTactic.formationId === f.id && !isCustom
                    ? "border-pitch-400 bg-pitch-500/20"
                    : "border-[var(--cl-line)] bg-[var(--cl-surface)] hover:border-pitch-500/60"
                }`}
              >
                <FormationMiniPitch formation={f} />
                <span
                  className={`mt-1.5 block text-xs font-bold ${
                    activeTactic.formationId === f.id && !isCustom
                      ? "text-[var(--cl-pitch-bright)]"
                      : "text-[var(--cl-text)]"
                  }`}
                >
                  {f.name}
                </span>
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
              disabled={career.tactics.length >= MAX_TACTICS}
              className="cl-btn-primary disabled:opacity-40"
            >
              Simpan sebagai Preset
            </button>
            {isCustom && (
              <button
                type="button"
                onClick={() => {
                  // Batch 7: reset ke formasi bawaan JUGA mereset role ke
                  // bawaan formasi — dulu role lama tertinggal (CB bisa
                  // tetap ber-role Striker).
                  const fresh = createTactic(
                    activeTactic.name,
                    activeTactic.formationId,
                  );
                  updateTactic(
                    {
                      ...activeTactic,
                      customSlots: undefined,
                      roles: fresh.roles,
                    },
                    `Kembali ke formasi bawaan ${getFormation(activeTactic.formationId)?.name ?? activeTactic.formationId} — posisi kustom dan role direset ke bawaan.`,
                  );
                }}
                className="cl-btn-ghost"
              >
                Kembalikan ke Formasi Bawaan
              </button>
            )}
            {career.tactics.length >= MAX_TACTICS && (
              <p className="w-full text-xs text-amber-300">
                Maksimal {MAX_TACTICS} taktik tersimpan — hapus salah satu dulu untuk menyimpan preset baru.
              </p>
            )}
          </div>
        </section>

        {/* --------------------------- Kanan: panel-panel --------------------------- */}
        <aside className="min-w-0 space-y-5">
          {/* Efektivitas taktik — 4 gauge ala FM27 (V01 2:40–2:51) */}
          <section className="cl-card-static p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                Efektivitas Taktik
              </h2>
              <span className="text-sm font-black text-white">
                {formatLabelValue("Keseluruhan", effectivenessOverall)}
              </span>
            </div>
            <div className="mt-3 space-y-3">
              <GameGauge label="Pemahaman Taktik" value={effectiveness.understanding} showValue />
              <GameGauge label="Kemampuan Pemain" value={effectiveness.ability} showValue />
              <GameGauge label="Dukungan Pemain" value={effectiveness.buyIn} showValue />
              <GameGauge label="Kelengkapan Lineup" value={effectiveness.lineupCompleteness} showValue />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[var(--cl-text-3)]">
              Dihitung dari susunan XI, kecocokan role, moral pemain, dan kelengkapan lineup
              {formatLabelValue("", `(${assignedCount} dari 11 slot terisi)`)}
              {tacticalBonus > 0
                ? ` — termasuk +${tacticalBonus} Pemahaman Taktik dari ${tacticalDrillCount} drill taktik (latihan, 50 sesi terakhir).`
                : "."}
            </p>
          </section>

          {/* Daftar preset */}
          <section className="cl-card-static p-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              {joinWithSeparator(" ", "Preset Taktik", `(${career.tactics.length}/${MAX_TACTICS})`)}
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
                          disabled={career.tactics.length >= MAX_TACTICS}
                          onClick={() => {
                            const copy = duplicateTactic(t);
                            applyCareer(
                              { ...career!, tactics: [...career.tactics, copy] },
                              `Taktik "${t.name}" digandakan.`,
                            );
                          }}
                          className="rounded-lg border border-[var(--cl-line)] px-2.5 py-1.5 text-xs font-semibold text-[var(--cl-text)] hover:bg-[var(--cl-surface-2)] disabled:opacity-40"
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
              disabled={career.tactics.length >= MAX_TACTICS}
              onClick={() => {
                const tactic = createTactic(`Taktik ${career!.tactics.length + 1}`, "4-3-3", career!.manager.philosophy);
                applyCareer(
                  { ...career!, tactics: [...career.tactics, tactic], activeTacticId: tactic.id },
                  `Taktik baru "${tactic.name}" dibuat dan diaktifkan.`,
                );
              }}
              className="mt-3 w-full rounded-lg border border-dashed border-pitch-500/60 px-3 py-2 text-sm font-bold text-[var(--cl-pitch-bright)] transition hover:bg-pitch-500/10 disabled:opacity-40"
            >
              + Taktik Baru (4-3-3)
            </button>
            <p className="mt-2 text-xs text-[var(--cl-text-3)]">
              Minimal 1 taktik harus tersisa — tombol Hapus nonaktif bila hanya ada 1 taktik.
            </p>
          </section>

          {/* Panel slot terpilih: pemain + role */}
          <section className="cl-card-static p-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
              Slot Terpilih
            </h2>
            {selectedSlotData && selectedSlot !== null ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm">
                  {joinWithSeparator(
                    " · ",
                    `Slot ${selectedSlot + 1}`,
                    selectedSlotData.detail,
                    selectedSlotData.position,
                    `x ${selectedSlotData.x}, y ${selectedSlotData.y}`,
                  )}
                </p>
                <GameSelect
                  label="Pemain"
                  value={selectedPlayerId ?? ""}
                  onChange={(v) => assignPlayer(selectedSlot, v || null)}
                  options={[
                    { value: "", label: "— Kosong —" },
                    ...assignable.map((p) => ({
                      value: p.id,
                      label: joinWithSeparator(
                        " · ",
                        joinWithSpaces(p.name, `(${p.detail} · OVR ${p.overall})`),
                        p.provenance.isSimulated ? "SIMULASI" : null,
                      ),
                    })),
                  ]}
                />
                {selectedPlayer && (
                  <div className="space-y-2">
                    <StatBar label="Kebugaran" value={selectedPlayer.fitness} display={`${selectedPlayer.fitness}`} />
                    <StatBar label="Moral" value={selectedPlayer.morale} display={`${selectedPlayer.morale}`} />
                    <StatBar label="Ketajaman" value={selectedPlayer.sharpness} display={`${selectedPlayer.sharpness}`} />
                    {selectedPlayer.provenance.isSimulated && (
                      <p className="text-xs text-[var(--cl-text-2)]">
                        {selectedPlayer.name === selectedPlayer.id
                          ? "Pemain placeholder — ID ini tidak ditemukan di database musim 2026/27; OVR 60 adalah nilai awal game, bukan rating resmi."
                          : "Atribut adalah estimasi game."}
                      </p>
                    )}
                  </div>
                )}
                <GameSelect
                  label="Role"
                  value={selectedRoleId ?? ""}
                  onChange={(v) =>
                    updateTactic({
                      ...activeTactic,
                      roles: { ...activeTactic.roles, [selectedSlot]: v },
                    })
                  }
                  options={ROLES.map((r) => {
                    const score =
                      selectedPlayer && r.id === selectedRoleId
                        ? selectedSuitability
                        : selectedPlayer
                          ? roleSuitability(selectedPlayer, r.id)
                          : null;
                    return {
                      value: r.id,
                      label:
                        score !== null
                          ? joinWithSpaces(r.name, `— ${score} (${suitabilityLabel(score)})`)
                          : r.name,
                    };
                  })}
                />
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
                          {joinWithSeparator(" · ", `${selectedSuitability}`, suitabilityLabel(selectedSuitability))}
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--cl-surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--cl-text-2)]">
                          Pilih pemain untuk melihat kecocokan
                        </span>
                      )}
                    </div>
                    {selectedSuitability !== null && (
                      <div className="mt-2">
                        <StatBar
                          label="Kecocokan Role"
                          value={selectedSuitability}
                          display={joinWithSpaces(selectedSuitability, suitabilityLabel(selectedSuitability))}
                        />
                      </div>
                    )}
                    <p className="mt-2 text-sm leading-relaxed text-[var(--cl-text-2)]">
                      {selectedRole.description}
                    </p>
                    <p className="mt-2 text-xs text-[var(--cl-text-2)]">
                      {formatLabelValue(
                        "Atribut kunci:",
                        selectedRole.keyAttributes
                          .map((a) =>
                            selectedPlayer ? `${a} ${selectedPlayer.attributes[a] ?? 50}` : a,
                          )
                          .join(" · "),
                      )}
                    </p>
                    <p className="mt-1 text-xs text-[var(--cl-text-3)]">
                      {formatLabelValue(
                        "Posisi cocok:",
                        selectedRole.suitableDetails.join(", "),
                      )}
                    </p>
                  </div>
                )}

                {/* Instruksi individu */}
                {selectedPlayer && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
                      {formatLabelValue("Instruksi Individu", shortName(selectedPlayer.name))}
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
                    aria-pressed={career.manager.philosophy === p}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      career.manager.philosophy === p
                        ? "border-pitch-400 bg-pitch-500 text-white"
                        : "border-[var(--cl-line)] bg-[var(--cl-surface-2)] text-[var(--cl-text)] hover:border-pitch-400 hover:text-[var(--cl-pitch-bright)]"
                    }`}
                  >
                    {PHILOSOPHY_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>

            <InstructionGroup title="Saat Menguasai Bola (In Possession)">
              <InstructionSelect
                label="Lebar permainan"
                value={activeTactic.teamInstructions.inPossession.width}
                options={["Sempit", "Sedang", "Lebar"]}
                onChange={(v) => setInstruction("inPossession", "width", v)}
              />
              <InstructionSelect
                label="Tempo"
                value={activeTactic.teamInstructions.inPossession.tempo}
                options={["Lambat", "Sedang", "Cepat", "Sangat Cepat"]}
                onChange={(v) => setInstruction("inPossession", "tempo", v)}
              />
              <InstructionSelect
                label="Directness umpan"
                value={activeTactic.teamInstructions.inPossession.passingDirectness}
                options={["Pendek", "Campuran", "Langsung"]}
                onChange={(v) => setInstruction("inPossession", "passingDirectness", v)}
              />
              <InstructionSelect
                label="Build-up"
                value={activeTactic.teamInstructions.inPossession.buildUp}
                options={["Dari Belakang", "Campuran", "Panjang"]}
                onChange={(v) => setInstruction("inPossession", "buildUp", v)}
              />
              <InstructionToggle
                label="Work ball into box"
                checked={activeTactic.teamInstructions.inPossession.workBallIntoBox}
                onChange={(v) => setInstruction("inPossession", "workBallIntoBox", v)}
              />
              <InstructionToggle
                label="Early crosses"
                checked={activeTactic.teamInstructions.inPossession.earlyCrosses}
                onChange={(v) => setInstruction("inPossession", "earlyCrosses", v)}
              />
            </InstructionGroup>

            <InstructionGroup title="Transisi (In Transition)">
              <InstructionToggle
                label="Counter-press (rebut seketika)"
                checked={activeTactic.teamInstructions.inTransition.counterPress}
                onChange={(v) => setInstruction("inTransition", "counterPress", v)}
              />
              <InstructionToggle
                label="Serangan balik cepat"
                checked={activeTactic.teamInstructions.inTransition.counterAttack}
                onChange={(v) => setInstruction("inTransition", "counterAttack", v)}
              />
              <InstructionToggle
                label="Regroup (kembali ke bentuk)"
                checked={activeTactic.teamInstructions.inTransition.regroup}
                onChange={(v) => setInstruction("inTransition", "regroup", v)}
              />
              <InstructionSelect
                label="Distribusi kiper"
                value={activeTactic.teamInstructions.inTransition.gkDistribution}
                options={["Pendek", "Campuran", "Panjang"]}
                onChange={(v) => setInstruction("inTransition", "gkDistribution", v)}
              />
            </InstructionGroup>

            <InstructionGroup title="Saat Kehilangan Bola (Out of Possession)">
              <InstructionSelect
                label="Garis pertahanan"
                value={activeTactic.teamInstructions.outOfPossession.defensiveLine}
                options={["Rendah", "Sedang", "Tinggi", "Sangat Tinggi"]}
                onChange={(v) => setInstruction("outOfPossession", "defensiveLine", v)}
              />
              <InstructionSelect
                label="Garis pressing"
                value={activeTactic.teamInstructions.outOfPossession.lineOfEngagement}
                options={["Rendah", "Sedang", "Tinggi"]}
                onChange={(v) => setInstruction("outOfPossession", "lineOfEngagement", v)}
              />
              <InstructionSelect
                label="Pressing"
                value={activeTactic.teamInstructions.outOfPossession.pressingIntensity}
                options={["Rendah", "Sedang", "Tinggi", "Ekstrem"]}
                onChange={(v) => setInstruction("outOfPossession", "pressingIntensity", v)}
              />
              <InstructionSelect
                label="Tekel"
                value={activeTactic.teamInstructions.outOfPossession.tackling}
                options={["Hati-hati", "Normal", "Agresif"]}
                onChange={(v) => setInstruction("outOfPossession", "tackling", v)}
              />
              <InstructionToggle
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
              Database pemain musim 2026/27 sudah tersedia — pemain manual di bawah ini
              hanya untuk menguji editor dengan data yang kamu isi sendiri. Pemain manual
              ditandai SIMULASI dan bukan data resmi.
            </p>
            <div className="mt-3 space-y-2">
              <input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nama pemain"
                className="cl-input w-full"
              />
              <div className="flex items-start gap-2">
                <GameSelect
                  label="Posisi"
                  value={manualDetail}
                  onChange={setManualDetail}
                  options={DETAIL_OPTIONS.map((d) => ({ value: d, label: d }))}
                />
                <label className="flex items-center gap-2 pt-6 text-xs text-[var(--cl-text-2)]">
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
                        {joinWithSpaces(p.name, `(${p.detail} · OVR ${p.overall})`)}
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

/**
 * Lapangan taktik HORIZONTAL (menyerang ke kanan) — muat di landscape pendek
 * (844×390): aspek 105/68 membuat tinggi lapangan ≈ 65% lebar kolom, bukan
 * 154% seperti lapangan vertikal lama. Garis lengkap: touchline, garis tengah,
 * lingkaran tengah, kotak penalti + kotak gawang, titik penalti, busur sudut,
 * gawang. Token pemain bernomor + kode role berkode warna (V17) + nama.
 * Drag & drop slot tinggal di komponen ini (pointer-based, per pitch — mode
 * "Keduanya" punya dua pitch yang masing-masing bisa di-drag).
 * Koordinat slot dasar: x 0–100 (kiri→kanan), y 0–100 (belakang→depan).
 * Di layar: left = y, top = x.
 */
function TacticsPitch({
  label,
  phase,
  slots,
  lineupPlayers,
  roleIds,
  selectedSlot,
  onSelect,
  onMove,
  compact = false,
}: {
  label: string;
  phase: "combined" | PhaseView;
  slots: FormationSlot[];
  lineupPlayers: (Player | undefined)[];
  roleIds: RoleId[];
  selectedSlot: number | null;
  onSelect: (slot: number) => void;
  onMove: (slot: number, baseX: number, baseY: number) => void;
  compact?: boolean;
}) {
  const pitchRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{
    slot: number;
    left: number;
    top: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  /** Koordinat tampilan (left% 0–100, top% 0–100) dari posisi pointer. */
  function pitchDisplayCoords(clientX: number, clientY: number): { left: number; top: number } | null {
    const el = pitchRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      left: clamp(((clientX - rect.left) / rect.width) * 100, 2, 98),
      top: clamp(((clientY - rect.top) / rect.height) * 100, 2, 98),
    };
  }

  /** Kembalikan koordinat tampilan ke koordinat dasar formasi (invers shapeForPhase). */
  function toBaseCoords(displayLeft: number, displayTop: number): { x: number; y: number } {
    if (phase === "inPossession") {
      return { x: 50 + (displayTop - 50) / 1.08, y: displayLeft - 6 };
    }
    if (phase === "outOfPossession") {
      return { x: 50 + (displayTop - 50) / 0.92, y: displayLeft + 6 };
    }
    return { x: displayTop, y: displayLeft };
  }

  useEffect(() => {
    if (!drag) return;
    const onPointerMove = (e: PointerEvent) => {
      const coords = pitchDisplayCoords(e.clientX, e.clientY);
      if (!coords) return;
      setDrag((d) => {
        if (!d) return d;
        const moved =
          d.moved || Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY) > 6;
        return { ...d, left: coords.left, top: coords.top, moved };
      });
    };
    const onPointerUp = () => {
      setDrag((d) => {
        if (!d) return d;
        if (!d.moved) {
          onSelect(d.slot);
        } else {
          const base = toBaseCoords(d.left, d.top);
          onMove(d.slot, base.x, base.y);
        }
        return null;
      });
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null]);

  return (
    <div>
      <p className="mt-3 text-xs font-bold uppercase tracking-wide text-[var(--cl-text-2)]">
        {label}
      </p>
      <div
        ref={pitchRef}
        className="relative mt-1.5 aspect-[105/68] w-full touch-none select-none overflow-hidden rounded-2xl border border-[var(--cl-line)]"
        style={{
          background:
            "repeating-linear-gradient(90deg, #15803d 0 10%, #166534 10% 20%), linear-gradient(180deg, #15803d, #14532d)",
        }}
        aria-label={label}
      >
        {/* Garis lapangan — touchline */}
        <div className="pointer-events-none absolute inset-2 rounded-[4px] border-2 border-white/80" />
        {/* Garis tengah */}
        <div className="pointer-events-none absolute bottom-2 left-1/2 top-2 w-0.5 -translate-x-1/2 bg-white/80" />
        {/* Lingkaran tengah + titik tengah */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 aspect-square h-[36%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/80" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
        {/* Kotak penalti kiri/kanan */}
        <div className="pointer-events-none absolute left-2 top-1/2 h-[58%] w-[14%] -translate-y-1/2 border-2 border-l-0 border-white/80" />
        <div className="pointer-events-none absolute right-2 top-1/2 h-[58%] w-[14%] -translate-y-1/2 border-2 border-r-0 border-white/80" />
        {/* Kotak gawang kiri/kanan */}
        <div className="pointer-events-none absolute left-2 top-1/2 h-[30%] w-[6%] -translate-y-1/2 border-2 border-l-0 border-white/80" />
        <div className="pointer-events-none absolute right-2 top-1/2 h-[30%] w-[6%] -translate-y-1/2 border-2 border-r-0 border-white/80" />
        {/* Titik penalti */}
        <div className="pointer-events-none absolute left-[10%] top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-white/80" />
        <div className="pointer-events-none absolute right-[10%] top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-white/80" />
        {/* Busur sudut */}
        <div className="pointer-events-none absolute left-2 top-2 h-[18px] w-[18px] rounded-br-full border-b-2 border-r-2 border-white/80" />
        <div className="pointer-events-none absolute right-2 top-2 h-[18px] w-[18px] rounded-bl-full border-b-2 border-l-2 border-white/80" />
        <div className="pointer-events-none absolute bottom-2 left-2 h-[18px] w-[18px] rounded-tr-full border-r-2 border-t-2 border-white/80" />
        <div className="pointer-events-none absolute bottom-2 right-2 h-[18px] w-[18px] rounded-tl-full border-l-2 border-t-2 border-white/80" />
        {/* Gawang kiri/kanan */}
        <div className="pointer-events-none absolute left-2 top-1/2 h-[12%] w-[6px] -translate-y-1/2 border-2 border-white/80 bg-white/20" />
        <div className="pointer-events-none absolute right-2 top-1/2 h-[12%] w-[6px] -translate-y-1/2 border-2 border-white/80 bg-white/20" />
        <span className="pointer-events-none absolute right-3 top-3 text-[10px] font-bold uppercase tracking-widest text-white/60">
          Menyerang ke kanan →
        </span>

        {slots.map((slot, i) => {
          const player = lineupPlayers[i];
          const style = roleStyleFor(roleIds[i] ?? null, slot.position);
          const isDragging = drag?.slot === i;
          const left = isDragging ? drag.left : slot.y;
          const top = isDragging ? drag.top : slot.x;
          const isSelected = selectedSlot === i;
          const number = player?.number ?? i + 1;
          return (
            <div
              key={i}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${left}%`, top: `${top}%` }}
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDrag({
                    slot: i,
                    left: slot.y,
                    top: slot.x,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    moved: false,
                  });
                }}
                className={`flex cursor-grab flex-col items-center justify-center rounded-full border-2 shadow-lg transition-colors active:cursor-grabbing ${
                  compact
                    ? "h-[clamp(22px,3.4vw,30px)] w-[clamp(22px,3.4vw,30px)] text-[11px]"
                    : "h-[clamp(30px,4.6vw,44px)] w-[clamp(30px,4.6vw,44px)] text-xs"
                } font-black leading-none text-white ${
                  isSelected ? "border-white ring-4 ring-white/50" : "border-white/70 hover:border-white"
                }`}
                style={{ backgroundColor: style.color }}
                title={joinWithSeparator(
                  " · ",
                  `Slot ${i + 1}: ${slot.detail}`,
                  style.code,
                  player ? joinWithSpaces(player.name, `(No. ${number})`) : "Kosong",
                )}
                aria-label={joinWithSeparator(
                  " · ",
                  `Slot ${i + 1}`,
                  slot.detail,
                  player ? player.name : "kosong",
                )}
              >
                <span>{number}</span>
                {!compact && <span className="mt-0.5 text-[8px] font-bold">{style.code}</span>}
              </button>
              {!compact && (
                <span
                  className="pointer-events-none mt-0.5 block max-w-[64px] truncate text-center text-[10px] font-bold text-white"
                  style={{ textShadow: "0 1px 3px rgba(0,0,0,0.9)" }}
                >
                  {player ? shortName(player.name) : "—"}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Mini lapangan formasi untuk pemilih formasi visual (titik slot + GK emas). */
function FormationMiniPitch({ formation }: { formation: Formation }) {
  return (
    <div
      className="relative mx-auto aspect-[105/68] w-full overflow-hidden rounded-lg border border-white/20"
      style={{
        background:
          "repeating-linear-gradient(90deg, #15803d 0 10%, #166534 10% 20%)",
      }}
      aria-hidden="true"
    >
      <div className="pointer-events-none absolute inset-[3px] rounded-[3px] border border-white/60" />
      <div className="pointer-events-none absolute bottom-[3px] left-1/2 top-[3px] w-px -translate-x-1/2 bg-white/60" />
      {formation.slots.map((s, i) => (
        <span
          key={i}
          className="absolute h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/70"
          style={{
            left: `${s.y}%`,
            top: `${s.x}%`,
            backgroundColor: s.position === "GK" ? "#f59e0b" : "#f2f7f3",
          }}
        />
      ))}
    </div>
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

function InstructionSelect({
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
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="shrink-0 text-[var(--cl-text-2)]">{label}</span>
      <GameSelect
        value={value}
        onChange={onChange}
        options={options.map((o) => ({ value: o, label: o }))}
      />
    </div>
  );
}

function InstructionToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return <GameToggle label={label} checked={checked} onChange={onChange} />;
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
