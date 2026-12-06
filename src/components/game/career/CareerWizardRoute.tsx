// COACHLINE Phase 3 — Manager Career wizard (13 langkah, game-first).
// Wave B2-B (FM VIDEO REBUILD): stepper kit (semua 13 langkah muat dalam
// satu pandang), SEMUA <select>/<input type=checkbox> diganti GameSelect /
// GameToggle / GameCheckbox, langkah kosong (2, 8–11) diisi layout
// dua-kolom landscape (opsi kiri, pratinjau kanan), kartu negara/liga/klub
// memakai FlagChip + ClubCrest original, SATU pemberitahuan jujur untuk
// tipe yang datanya belum ada (bukan peringatan kuning berulang).
// Alur FM27 Mobile §F spec: 1 Tipe Karier → 2 Gender/Tim → 3 Negara →
// 4 Liga → 5 Klub → 6 Dunia Game → 7 Profil Manajer → 8 Gaya Melatih →
// 9 Kesulitan → 10 Keuangan → 11 Opsi Lain → 12 Ringkasan → 13 Mulai.
// Tipe yang datanya belum ada (Women's, International) ditampilkan JUJUR
// dan memblokir lanjut — tidak ada karier rusak.
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import CoachAvatar, {
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_META,
  SKIN_TONES,
} from "@/components/CoachAvatar";
import { getClubs, getLeagues, getPlayersByClub } from "@/lib/data/loader";
import type { Club, League, Manager } from "@/lib/data/types";
import {
  CAREER_TYPE_META,
  DIFFICULTY_META,
  canProceed,
  createCareerGame,
  defaultDraft,
  formatGameDate,
  listGameCareerSlots,
  loadActiveGameCareer,
  saveGameCareer,
  validateDraft,
  type CareerDraft,
  type CareerGame,
  type DifficultyId,
  type GameCareerSlotSummary,
  type GameCareerType,
  type JobOffer,
} from "@/lib/game/career-store";
import { boardTargetFor } from "@/lib/engine/career-engine";
import { joinWithSpaces } from "@/lib/game/format";
import WizardStepper, { WIZARD_STEPS } from "@/components/game/career/WizardStepper";
import { GameCheckbox, GameGauge, GameSelect, GameToggle } from "@/components/game/ui-kit";
import { ClubCrest, FlagChip } from "@/components/game/identity";
import { countryCodeFor, crestColorsForClub, STADIUM_PHOTO_GENERIC, stadiumPhotoForClub } from "@/components/game/career/club-visual";
import "@/components/game/career/career.css";
import "@/components/game/career/career-wizard.css";

const COUNTRIES = [
  "Indonesia", "Inggris", "Spanyol", "Jerman", "Italia", "Prancis",
  "Belanda", "Portugal", "Brasil", "Argentina", "Jepang",
  "Korea Selatan", "Arab Saudi", "Amerika Serikat", "Turki", "Kroasia",
];

const LEADERSHIP = ["Motivator", "Taktisi", "Disiplin", "Pengembang Muda", "Manajer Pemain"] as const;
const PHILOSOPHIES = [
  { id: "possession", label: "Possession Football" },
  { id: "tiki-taka", label: "Tiki-Taka" },
  { id: "gegenpressing", label: "Gegenpressing" },
  { id: "high-press", label: "High Press" },
  { id: "counter-attack", label: "Counter Attack" },
  { id: "direct", label: "Direct Football" },
  { id: "positional-play", label: "Positional Play" },
  { id: "low-block", label: "Low Block" },
  { id: "mid-block", label: "Mid Block" },
  { id: "vertical-tiki-taka", label: "Vertical Tiki-Taka" },
  { id: "custom", label: "Custom Philosophy" },
] as const;

const DB_DATE_OPTIONS = [
  { value: "2026-07-01", label: "1 Jul 2026 — awal pramusim" },
  { value: "2026-08-01", label: "1 Agu 2026 — awal musim" },
  { value: "2026-09-01", label: "1 Sep 2026 — bursa ditutup" },
];

/** Peta label Indonesia — jangan tampilkan id mentah / bahasa Inggris di ringkasan & panel. */
const PHILOSOPHY_LABELS_ID: Record<string, string> = {
  possession: "Penguasaan Bola",
  "tiki-taka": "Tiki-Taka",
  gegenpressing: "Gegenpressing",
  "high-press": "Tekanan Tinggi",
  "counter-attack": "Serangan Balik",
  direct: "Sepak Bola Langsung",
  "positional-play": "Permainan Posisi",
  "low-block": "Blok Rendah",
  "mid-block": "Blok Menengah",
  "vertical-tiki-taka": "Tiki-Taka Vertikal",
  custom: "Kustom",
};
const FFP_LABELS: Record<string, string> = {
  strict: "Ketat",
  standard: "Standar",
  off: "Mati",
};
const TRANSFER_MODE_LABELS: Record<string, string> = {
  realistic: "Realistis",
  generous: "Longgar",
  tight: "Ketat",
};
const TRANSFER_SETTINGS_LABELS: Record<string, string> = {
  realistic: "Realistis",
  relaxed: "Longgar",
  strict: "Ketat",
};

function philosophyLabel(id: string | undefined): string {
  if (!id) return "—";
  return PHILOSOPHY_LABELS_ID[id] ?? id;
}

/** EUR (estimasi game) — rumus sama dengan createCareerGame. */
function formatEur(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

/**
 * Foto stadion klub di wizard — bila file foto spesifik klub belum ada di
 * disk / gagal dimuat, ganti ke foto stadion generik (jangan biarkan <img>
 * rusak). `key` dari pemakai harus berubah tiap ganti klub agar state
 * fallback ikut reset.
 */
function ClubStadiumPhotoImg({ clubName }: { clubName: string }) {
  const photo = stadiumPhotoForClub(clubName);
  const [failed, setFailed] = useState(false);
  const shown = failed ? STADIUM_PHOTO_GENERIC : photo;
  return (
    <div>
      <img
        src={shown.src}
        alt={
          shown.stadiumName
            ? `Foto ${shown.stadiumName}`
            : "Foto stadion generik"
        }
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="cl-wizard-stadium-photo"
      />
      <p className="mt-1 text-center text-xs text-[var(--cl-text-2)]">
        {shown.stadiumName ?? (shown.actionPhoto ? "Foto aksi generik" : "Foto stadion generik")}
      </p>
    </div>
  );
}

/**
 * Downscale foto pelatih sebelum simpan (localStorage ~5 MB/origin):
 * sisi terpanjang maks 512 px → JPEG 0,82; bila hasil masih > 200 KB,
 * coba sekali lagi 384 px / 0,7. Menggambar ulang di canvas otomatis
 * membuang data EXIF (termasuk lokasi/GPS). Reject bila file bukan gambar
 * yang bisa di-decode atau hasilnya tetap terlalu besar.
 */
function downscaleCoachPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode"));
      img.onload = () => {
        const tryExport = (maxSide: number, quality: number): string | null => {
          const scale = Math.min(
            1,
            maxSide / Math.max(img.naturalWidth, img.naturalHeight),
          );
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) return null;
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL("image/jpeg", quality);
        };
        let out = tryExport(512, 0.82);
        if (out && out.length > 200 * 1024) out = tryExport(384, 0.7);
        if (!out || out.length > 200 * 1024) {
          reject(new Error("too-big"));
          return;
        }
        resolve(out);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}


/** Pratinjau pelatih di panel samping wizard — render 3D yang sama dengan
 *  langkah Profil Manajer (ikut warna kulit/rambut/outfit + foto yang
 *  diunggah), BUKAN siluet "MGR" generik. Dipakai langkah 1, 2, 8, 11
 *  dan panel "Lanjutkan dari Terakhir Main". */
function ManagerBustArt({
  manager,
}: {
  manager:
    | Partial<
        Pick<
          Manager,
          | "skinTone"
          | "hairStyle"
          | "hairColor"
          | "outfit"
          | "heightCm"
          | "build"
          | "avatarPhoto"
        >
      >
    | null
    | undefined;
}) {
  return (
    <CoachAvatar
      manager={{
        skinTone: manager?.skinTone ?? "#c98f5f",
        hairStyle: manager?.hairStyle ?? "Pendek",
        hairColor: manager?.hairColor ?? "#171412",
        outfit: manager?.outfit ?? "formal",
        heightCm: manager?.heightCm ?? 178,
        build: manager?.build ?? "Rata-rata",
        avatarPhoto: manager?.avatarPhoto ?? null,
      }}
      quality="low"
      framing="bust"
      showCaption={false}
      className="block h-[190px]"
    />
  );
}

/** Panel pratinjau kanan (kolom kedua landscape) — langkah tidak pernah kosong. */
function SidePanel({
  title,
  children,
  art,
}: {
  title: string;
  children: React.ReactNode;
  art?: React.ReactNode;
}) {
  return (
    <aside className="cl-wizard-side cl-glass" aria-label={title}>
      {art}
      <h3 className="cl-wizard-side-title">{title}</h3>
      <div className="cl-wizard-side-body">{children}</div>
    </aside>
  );
}

function SideRow({ label, value }: { label: string; value: string }) {
  return (
    <p className="cl-wizard-side-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </p>
  );
}

/**
 * Wizard karier 13 langkah sebagai komponen — dipakai rute /game/career
 * DAN layar `career-wizard` di dalam shell game (F3). Bila `onStarted`
 * diisi (dipakai shell), selesai wizard memanggilnya alih-alih
 * router.push ke /game/career/hub — layar tetap di dalam shell.
 * `onOpenHub` yang sama dipakai tombol "Lanjutkan Karier" bila sudah
 * ada karier aktif (di dalam shell, jangan navigasi URL keluar shell).
 */
export function GameCareerWizard({
  onStarted,
  onOpenHub,
}: {
  onStarted?: () => void;
  onOpenHub?: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<CareerDraft>(() => defaultDraft());
  const [step, setStep] = useState(0);
  const [visited, setVisited] = useState<number[]>([0]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [active, setActive] = useState<ReturnType<typeof loadActiveGameCareer>>(null);
  const [slot, setSlot] = useState(1);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  // Foto pelatih (opsional, langkah Profil Manajer): pesan error unggah
  // + ref input file tersembunyi. Foto disimpan sebagai data-URL di
  // draft.manager.avatarPhoto (ikut tersimpan bersama slot karier).
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [occupiedSlots, setOccupiedSlots] = useState<number[]>([]);
  const [slotSummaries, setSlotSummaries] = useState<GameCareerSlotSummary[]>([]);
  /** Slot terisi yang sudah dikonfirmasi untuk ditimpa (konfirmasi dua-tahap). */
  const [overwriteConfirmed, setOverwriteConfirmed] = useState<number | null>(null);
  /** Karier yang baru saja tersimpan — layar sukses pasca-wizard. */
  const [finished, setFinished] = useState<CareerGame | null>(null);
  /** ROMBAK TOTAL (Agen C, UI saja — tidak mengubah draft/logika):
      cari klub di langkah 5 (filter tampilan saja) + pilihan mode di
      langkah 1 (Mulai Cepat vs Pengaturan Lanjutan, sekadar penanda
      visual + gulir ke grid tipe). */
  const [clubQuery, setClubQuery] = useState("");
  const [modeChoice, setModeChoice] = useState<"quick" | "advanced" | null>(null);
  const typeGridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActive(loadActiveGameCareer());
    const slots = listGameCareerSlots();
    setOccupiedSlots(slots.map((s) => s.slot));
    setSlotSummaries(slots);
    const firstFree = slots.map((s) => s.slot);
    setSlot([1, 2, 3, 4, 5].find((n) => !firstFree.includes(n)) ?? 1);
    let cancelled = false;
    Promise.all([getLeagues(), getClubs()])
      .then(([l, c]) => {
        if (!cancelled) {
          setLeagues(l);
          setClubs(c);
        }
      })
      .catch((err: unknown) =>
        !cancelled &&
        setLoadError(err instanceof Error ? err.message : "Gagal memuat data liga."),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  const storeErrors = useMemo(() => validateDraft(draft), [draft]);

  // F-W8: slot bisa berubah sejak mount (karier lain tersimpan) — hitung
  // ulang setiap kali layar slot (langkah 13) tampil.
  useEffect(() => {
    if (step === WIZARD_STEPS.length - 1) {
      const slots = listGameCareerSlots();
      setOccupiedSlots(slots.map((s) => s.slot));
      setSlotSummaries(slots);
    }
  }, [step]);

  const nationsInData = useMemo(
    () => [...new Set(leagues.map((l) => l.country))].sort(),
    [leagues],
  );
  const filteredLeagues = useMemo(
    () =>
      draft.nations && draft.nations.length > 0
        ? leagues.filter((l) => draft.nations!.includes(l.country))
        : leagues,
    [leagues, draft.nations],
  );
  const filteredClubs = useMemo(
    () =>
      draft.leagueIds && draft.leagueIds.length > 0
        ? clubs.filter((c) => draft.leagueIds!.includes(c.leagueId))
        : clubs,
    [clubs, draft.leagueIds],
  );
  const selectedClub = useMemo(
    () => clubs.find((c) => c.id === draft.clubId) ?? null,
    [clubs, draft.clubId],
  );
  // ROMBAK TOTAL (Agen C): liga untuk Mulai Cepat — Premier League bila
  // termuat, kalau tidak liga pertama. Sama seperti kartu Quick Start lama.
  const quickLeague = useMemo(
    () => leagues.find((l) => l.id === "premier-league") ?? leagues[0] ?? null,
    [leagues],
  );
  // ROMBAK TOTAL (Agen C): filter tampilan daftar klub (langkah 5) —
  // hanya menyaring yang dirender, draft/klub terpilih tidak berubah.
  const visibleClubs = useMemo(() => {
    const q = clubQuery.trim().toLowerCase();
    if (!q) return filteredClubs;
    return filteredClubs.filter((c) =>
      `${c.name} ${c.stadium ?? ""} ${c.country}`.toLowerCase().includes(q),
    );
  }, [filteredClubs, clubQuery]);
  const selectedType = CAREER_TYPE_META.find((m) => m.id === draft.careerType);
  const selectedLeague = useMemo(
    () => leagues.find((l) => l.id === draft.leagueIds?.[0]) ?? null,
    [leagues, draft.leagueIds],
  );
  const difficulty = draft.difficulty ?? "normal";
  const difficultyMeta = DIFFICULTY_META[difficulty as DifficultyId];
  const world = draft.worldConfig ?? {};

  // Pemeriksaan silang lokal — validateDraft tinggal di career-store.ts
  // (file Batch 1, tidak boleh diedit dari sini), jadi celah yang tidak
  // ditangkap di sana ditangkap di sini dan ikut memblokir Lanjut/Mulai.
  const localErrors = useMemo(() => {
    const errs: { step: number; message: string }[] = [];
    // F-W1 (jaring pengaman): klub harus benar-benar ada di liga terpilih.
    if (
      draft.clubId &&
      clubs.length > 0 &&
      !filteredClubs.some((c) => c.id === draft.clubId)
    ) {
      errs.push({
        step: 4,
        message: "Klub yang dipilih tidak ada di liga terpilih. Pilih ulang klubmu.",
      });
    }
    // F-W8: umur NaN / bukan angka tidak boleh lolos (NaN < 25 || NaN > 70 = false).
    const age = draft.manager?.age;
    if (age !== undefined && !Number.isFinite(age)) {
      errs.push({ step: 6, message: "Umur pelatih harus diisi angka 25–70 tahun." });
    }
    // F-W5: kedua toggle pemain tidak boleh sama-sama OFF (dunia tanpa pemain).
    if ((world.useRealPlayers ?? true) === false && (world.useGeneratedPlayers ?? false) === false) {
      errs.push({
        step: 5,
        message:
          "Pilih minimal satu jenis pemain — pemain asli atau pemain generated. Dunia tanpa pemain tidak bisa dimainkan.",
      });
    }
    return errs;
  }, [draft, clubs, filteredClubs, world]);

  const errors = useMemo(
    () => [...storeErrors, ...localErrors],
    [storeErrors, localErrors],
  );
  const stepError = errors.find((e) => e.step === step)?.message ?? null;
  const canNext =
    canProceed(draft, step) && !localErrors.some((e) => e.step === step);

  // F-W7 (langkah 10): angka anggaran hasil hitungan — rumus sama dengan
  // createCareerGame: (2.000.000 + reputasi × 120.000) × pengali kesulitan.
  const estimatedBudget = useMemo(() => {
    const reputation = selectedClub?.reputation ?? draft.clubReputation ?? 50;
    return Math.round((2000000 + reputation * 120000) * difficultyMeta.budgetMult);
  }, [selectedClub, draft.clubReputation, difficultyMeta]);

  // F-W3: status konfirmasi timpa untuk slot yang dipilih.
  const slotOccupied = occupiedSlots.includes(slot);
  const occupiedSummary = slotSummaries.find((s) => s.slot === slot);
  const needsOverwriteConfirm = slotOccupied && overwriteConfirmed !== slot;
  const firstFreeSlot = [1, 2, 3, 4, 5].find((n) => !occupiedSlots.includes(n));
  // negara itu bisa dipilih tapi langkah liga kosong selamanya.
  // F-W6: bila data liga gagal dimuat, jangan tampilkan 16 negara fallback —
  // negara itu bisa dipilih tapi langkah liga kosong selamanya.
  const nationOptions =
    loadError || leagues.length === 0
      ? nationsInData
      : nationsInData.length > 0
        ? nationsInData
        : COUNTRIES;

  function patch(p: Partial<CareerDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }
  function patchManager(p: Partial<NonNullable<CareerDraft["manager"]>>) {
    setDraft((d) => ({ ...d, manager: { ...d.manager, ...p } }));
  }

  /** Unggah foto pelatih: validasi format + ukuran, lalu downscale via canvas. */
  async function handleCoachPhotoFile(file: File | undefined) {
    setPhotoError(null);
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("File ini bukan gambar. Pilih file JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Foto terlalu besar (maks 5 MB). Pilih foto yang lebih kecil.");
      return;
    }
    try {
      const dataUrl = await downscaleCoachPhoto(file);
      patchManager({ avatarPhoto: dataUrl });
    } catch {
      setPhotoError("Foto tidak bisa dipakai. Pilih foto lain (JPG, PNG, atau WebP).");
    }
  }
  function patchStyle(p: Partial<NonNullable<CareerDraft["coachingStyle"]>>) {
    setDraft((d) => ({ ...d, coachingStyle: { ...d.coachingStyle, ...p } }));
  }
  function toggle<T>(list: T[] | undefined, value: T): T[] {
    const arr = list ?? [];
    return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
  }

  // F-W1: ubah negara → kosongkan liga + klub; ubah liga → kosongkan klub.
  function toggleNation(n: string) {
    setDraft((d) => ({
      ...d,
      nations: toggle(d.nations, n),
      leagueIds: [],
      clubId: null,
      clubName: null,
      leagueName: null,
      clubReputation: undefined,
    }));
  }
  function toggleLeague(id: string) {
    setDraft((d) => ({
      ...d,
      leagueIds: toggle(d.leagueIds, id),
      clubId: null,
      clubName: null,
      leagueName: null,
      clubReputation: undefined,
    }));
  }

  function goTo(s: number) {
    if (s < 0 || s >= WIZARD_STEPS.length) return;
    if (s > step && !canProceed(draft, step)) return;
    setStep(s);
    setVisited((v) => (v.includes(s) ? v : [...v, s]));
  }

  async function startCareer() {
    setStartError(null);
    setStarting(true);
    try {
      let squadNames: string[] = [];
      let jobOffers: JobOffer[] = [];
      let boardTarget: string | undefined;
      if (draft.clubId) {
        const players = await getPlayersByClub(draft.clubId);
        squadNames = [...players]
          .sort((a, b) => b.overall - a.overall)
          .slice(0, 3)
          .map((p) => p.name);
        if (selectedClub) boardTarget = boardTargetFor(selectedClub);
      } else if (draft.careerType === "unemployed") {
        const offers = [...filteredClubs]
          .sort((a, b) => b.reputation - a.reputation)
          .slice(0, 3);
        jobOffers = offers.map((c) => ({
          clubId: c.id,
          clubName: c.name,
          leagueName: leagues.find((l) => l.id === c.leagueId)?.name ?? c.leagueId,
          boardTarget: boardTargetFor(c),
        }));
      }
      const game = createCareerGame(draft, {
        slot,
        squadNames,
        jobOffers,
        boardTarget,
        // F-W1 (Batch 1): teruskan daftar klub valid per liga agar jaring
        // pengaman silang di store aktif — tanpa ini validateDraft di
        // store tidak bisa menolak clubId dari liga lain.
        validClubIds: filteredClubs.map((c) => c.id),
      });
      saveGameCareer(game);
      // F-W2: SIMPAN dulu, baru tampilkan layar sukses (jangan langsung loncat ke hub).
      setFinished(game);
      setOccupiedSlots(listGameCareerSlots().map((s) => s.slot));
      setSlotSummaries(listGameCareerSlots());
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "Gagal memulai karier.");
    } finally {
      setStarting(false);
    }
  }

  if (active) {
    const activeCrest = active.clubName
      ? crestColorsForClub(active.clubName)
      : null;
    return (
      <main className="cl-career cl-wizard">
        <div className="cl-career-shell">
          <p className="cl-eyebrow">Manager Career · Game</p>
          <h1 className="cl-display mt-2 text-4xl">Karier Aktif</h1>
          <div className="cl-wizard-step mt-6">
            <div className="cl-career-panel cl-glass">
              <div className="flex items-center gap-4">
                {activeCrest && (
                  <ClubCrest
                    name={active.clubName ?? "Klub"}
                    primary={activeCrest.primary}
                    secondary={activeCrest.secondary}
                    shape={activeCrest.shape}
                    pattern={activeCrest.pattern}
                    size={72}
                  />
                )}
                <div>
                  <p className="text-xl font-black">{active.manager.name}</p>
                  <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                    {joinWithSpaces(
                      active.clubName ?? "Tanpa Klub",
                      "·",
                      active.leagueName ?? "—",
                      "· Musim",
                      active.season,
                    )}
                  </p>
                </div>
              </div>
              <dl className="mt-5 grid gap-2 sm:grid-cols-2">
                {[
                  ["Tanggal", formatGameDate(active.currentDate)],
                  ["Laga dimainkan", String(active.matchesPlayed)],
                  ["Moral skuad", `${active.squadMorale}/100`],
                  ["Kepercayaan dewan", `${active.boardConfidence}/100`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">{k}</dt>
                    <dd className="text-sm font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-3">
                {onOpenHub ? (
                  <button
                    type="button"
                    className="cl-btn-primary"
                    data-testid="continue-active-career"
                    onClick={onOpenHub}
                  >
                    Lanjutkan Karier
                  </button>
                ) : (
                  <Link href="/game/career/hub" className="cl-btn-primary" data-testid="continue-active-career">
                    Lanjutkan Karier
                  </Link>
                )}
                <button
                  type="button"
                  className="cl-btn-ghost"
                  onClick={() => {
                    setActive(null);
                    setDraft(defaultDraft());
                    setStep(0);
                    setVisited([0]);
                  }}
                >
                  Buat Karier Baru
                </button>
              </div>
              <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                Karier lamamu tidak dihapus — hanya menjadi tidak aktif. Kamu
                tetap bisa membukanya lagi dari slot penyimpanannya.
              </p>
            </div>
            <SidePanel
              title="Lanjutkan dari Terakhir Main"
              art={<ManagerBustArt manager={active.manager} />
              }
            >
              <SideRow label="Klub" value={active.clubName ?? "Tanpa klub"} />
              <SideRow label="Liga" value={active.leagueName ?? "—"} />
              <SideRow label="Target dewan" value={active.objectives[0]?.text ?? "—"} />
              <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                Kariermu tersimpan di perangkat ini. Lanjutkan tepat dari tanggal
                terakhir kamu bermain — tidak ada progres yang hilang.
              </p>
            </SidePanel>
          </div>
        </div>
      </main>
    );
  }

  // F-W2: layar sukses pasca-wizard — tampil hanya setelah karier tersimpan.
  if (finished) {
    const finishCrest = finished.clubName
      ? crestColorsForClub(finished.clubName)
      : null;
    const openHub = () => {
      if (onStarted) {
        onStarted();
      } else {
        router.push("/game/career/hub");
      }
    };
    const makeAnother = () => {
      setFinished(null);
      setActive(null);
      setDraft(defaultDraft());
      setStep(0);
      setVisited([0]);
      setOverwriteConfirmed(null);
      const slots = listGameCareerSlots();
      setOccupiedSlots(slots.map((s) => s.slot));
      setSlotSummaries(slots);
      setSlot([1, 2, 3, 4, 5].find((n) => !slots.map((s) => s.slot).includes(n)) ?? 1);
    };
    return (
      <main className="cl-career cl-wizard">
        <div className="cl-career-shell">
          <p className="cl-eyebrow">Manager Career · Game</p>
          <h1 className="cl-display mt-2 text-4xl">Kariermu Siap!</h1>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Kariermu sudah tersimpan di perangkat ini. Lanjutkan dari Career Hub
            untuk melihat jadwal, skuad, dan inbox awalmu.
          </p>
          <div className="cl-wizard-step mt-6">
            <div className="cl-career-panel cl-glass">
              <div className="flex items-center gap-4">
                {finishCrest && (
                  <ClubCrest
                    name={finished.clubName ?? "Klub"}
                    primary={finishCrest.primary}
                    secondary={finishCrest.secondary}
                    shape={finishCrest.shape}
                    pattern={finishCrest.pattern}
                    size={72}
                  />
                )}
                <div>
                  <p className="text-xl font-black">{finished.manager.name}</p>
                  <p className="mt-1 text-sm text-[var(--cl-text-2)]">
                    {joinWithSpaces(
                      finished.clubName ?? "Tanpa Klub",
                      "·",
                      finished.leagueName ?? "—",
                      "· Musim",
                      finished.season,
                    )}
                  </p>
                </div>
              </div>
              <dl className="mt-5 grid gap-2 sm:grid-cols-2">
                {[
                  ["Slot", `Slot ${finished.slot}`],
                  ["Tanggal mulai", formatGameDate(finished.currentDate)],
                  ["Anggaran transfer", `${formatEur(finished.transferBudget)} (estimasi game)`],
                  ["Target dewan", finished.objectives[0]?.text ?? "—"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">{k}</dt>
                    <dd className="text-sm font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  className="cl-btn-primary"
                  data-testid="open-career-hub"
                  onClick={openHub}
                >
                  Buka Career Hub
                </button>
                <button
                  type="button"
                  className="cl-btn-ghost"
                  data-testid="make-another-career"
                  onClick={makeAnother}
                >
                  Buat Karier Lain
                </button>
              </div>
            </div>
            <SidePanel title="Yang Tersimpan">
              <SideRow label="Manajer" value={finished.manager.name} />
              <SideRow label="Klub" value={finished.clubName ?? "Tanpa klub"} />
              <SideRow label="Liga" value={finished.leagueName ?? "—"} />
              <SideRow label="Kesulitan" value={DIFFICULTY_META[finished.difficulty].label} />
              <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                Semua pilihan wizard — negara, liga, klub, gaya melatih, keuangan,
                dan dunia game — sudah tersimpan bersama karier ini.
              </p>
            </SidePanel>
          </div>
        </div>
      </main>
    );
  }

  const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--cl-text-2)]";

  return (
    <main className="cl-career cl-wizard">
      <div className="cl-career-shell">
        {/* ROMBAK TOTAL (Agen C): bar atas kaca ala konsep career-glass. */}
        <div className="cl-glass cl-wizard-topbar">
          <div>
            <p className="cl-eyebrow">Manager Career · Musim 2026/27</p>
            <h1 className="cl-display mt-2 text-4xl">Buat Karier Manajer</h1>
          </div>
          <p className="cl-wizard-topbar-meta">Mode: Karier · Bahasa: Indonesia</p>
        </div>

        <div className="mt-5">
          <WizardStepper step={step} onJump={goTo} visited={visited} />
        </div>

        {loadError && (
          <div className="cl-career-notice mt-4" role="alert">
            <p>
              Data liga gagal dimuat. Periksa koneksimu, lalu coba muat ulang
              halaman ini.
            </p>
            <button
              type="button"
              className="cl-btn-primary mt-3"
              data-testid="reload-after-load-error"
              onClick={() => window.location.reload()}
            >
              Muat Ulang
            </button>
          </div>
        )}
        {stepError && (
          <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            {stepError}
          </p>
        )}

        {/* key={step} + .cl-anim-enter: tiap pindah langkah panel masuk
            dengan fade + geser halus (kontrak motion); konten tetap
            dikontrol draft, jadi remount tidak mengubah data. */}
        <section key={step} className="cl-career-panel cl-glass cl-anim-enter mt-4" aria-label={`Langkah ${step + 1}: ${WIZARD_STEPS[step]}`}>
          {/* 1 — Tipe Karier */}
          {step === 0 && (
            <div className="cl-wizard-step">
              {/* ROMBAK TOTAL (Agen C) — konsep career-glass, panel "Mulai
                  Karir": dua pilihan eksplisit di awal (katalog FM27 #1).
                  Mulai Cepat = preset valid lama (klub Inggris + Premier
                  League bila termuat, lalu lompat ke langkah Klub);
                  Pengaturan Lanjutan = lanjutkan 13 langkah satu per satu.
                  UI saja — tidak mengubah draft/logika. */}
              <div className="cl-wizard-mode-grid cl-stagger sm:col-span-2">
                <div
                  className="cl-glass-card cl-wizard-mode-card cl-wizard-mode-card--quick"
                  data-active={modeChoice === "quick"}
                >
                  <p className="cl-section-label">Mulai Cepat</p>
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                    {quickLeague
                      ? `Langsung pilih klub di ${quickLeague.country} (${quickLeague.name}) dengan pengaturan bawaan — negara, liga, dan profil dasar sudah diisi, bisa diubah di langkah berikutnya.`
                      : "Memuat database liga…"}
                  </p>
                  <button
                    type="button"
                    className="cl-btn-primary cl-press"
                    data-testid="quick-start"
                    disabled={!quickLeague}
                    onClick={() => {
                      if (!quickLeague) return;
                      setModeChoice("quick");
                      patch({
                        careerType: "club",
                        managerGender: "Pria",
                        nations: [quickLeague.country],
                        leagueIds: [quickLeague.id],
                      });
                      setStep(4);
                      setVisited((v) => (v.includes(4) ? v : [...v, 4]));
                    }}
                  >
                    Mulai Cepat — pilih klub →
                  </button>
                </div>
                <div
                  className="cl-glass-card cl-wizard-mode-card"
                  data-active={modeChoice === "advanced"}
                >
                  <p className="cl-section-label">Pengaturan Lanjutan</p>
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                    Atur sendiri satu per satu: tipe karier, negara, liga,
                    klub, profil manajer, gaya melatih, kesulitan, keuangan,
                    dan opsi lain sebelum memulai.
                  </p>
                  <button
                    type="button"
                    className="cl-btn-ghost cl-press"
                    data-testid="advanced-setup"
                    onClick={() => {
                      setModeChoice("advanced");
                      typeGridRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    }}
                  >
                    Pengaturan Lanjutan — atur sendiri ↓
                  </button>
                </div>
              </div>
              <div
                ref={typeGridRef}
                className={`grid gap-3 sm:grid-cols-2${modeChoice === "advanced" ? " cl-wizard-type-grid--active" : ""}`}
              >
                {CAREER_TYPE_META.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="cl-career-opt"
                    data-selected={draft.careerType === t.id}
                    onClick={() => patch({ careerType: t.id as GameCareerType })}
                    aria-pressed={draft.careerType === t.id}
                    data-testid={`career-type-${t.id}`}
                  >
                    <span className="block font-bold">{t.label}</span>
                    <span className="opt-desc block">{t.desc}</span>
                    {!t.available && (
                      <span className="mt-2 block text-xs font-bold text-amber-300">
                        Belum tersedia — {t.unavailableReason}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {/* Kartu Mulai Cepat lama (Agen 3) dipindah ke dua pilihan di
                  atas langkah ini — logika preset + lompat ke langkah Klub
                  tidak berubah. */}
              <SidePanel
                title="Rekomendasi Setup"
                art={<ManagerBustArt manager={draft.manager} />
                }
              >
                <SideRow label="Tipe dipilih" value={selectedType?.label ?? "—"} />
                <SideRow label="Negara tersedia" value={loadError ? "Belum termuat" : `${nationsInData.length || 16} negara`} />
                <SideRow label="Liga tersedia" value={loadError ? "Belum termuat" : `${leagues.length || 13} liga`} />
                <SideRow label="Klub tersedia" value={loadError ? "Belum termuat" : `${clubs.length || 250} klub`} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Seperti Football Manager, game merekomendasikan setup dari
                  pilihanmu: pilih tipe karier dulu, lalu negara, liga, dan klub
                  akan mengikuti. Data dari riset musim 2026/27.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 2 — Gender / Team Type */}
          {step === 1 && (
            <div className="cl-wizard-step">
              <div className="grid gap-5">
                <div>
                  <span className={labelCls}>Jenis kelamin manajer</span>
                  <div className="flex gap-2">
                    {(["Pria", "Wanita"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        className="cl-career-opt"
                        style={{ width: "auto", padding: "10px 20px" }}
                        data-selected={draft.managerGender === g}
                        aria-pressed={draft.managerGender === g}
                        data-testid={`manager-gender-${g}`}
                        onClick={() => {
                          patch({ managerGender: g });
                          patchManager({ gender: g });
                        }}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-sm text-[var(--cl-text-2)]">
                    {draft.managerGender === "Wanita"
                      ? "Kamu akan melatih sebagai manajer wanita — avatar dan sapaan di inbox menyesuaikan."
                      : "Kamu akan melatih sebagai manajer pria — avatar dan sapaan di inbox menyesuaikan."}
                  </p>
                </div>
                <div>
                  <span className={labelCls}>Tipe tim</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="cl-career-opt"
                      style={{ width: "auto", padding: "10px 20px" }}
                      data-selected={draft.teamType === "mens"}
                      aria-pressed={draft.teamType === "mens"}
                      data-testid="team-type-mens"
                      onClick={() => patch({ teamType: "mens" })}
                    >
                      Tim Pria
                    </button>
                    <button
                      type="button"
                      className="cl-career-opt"
                      style={{ width: "auto", padding: "10px 20px" }}
                      data-selected={draft.teamType === "womens"}
                      aria-pressed={draft.teamType === "womens"}
                      data-testid="team-type-womens"
                      onClick={() => patch({ teamType: "womens" })}
                    >
                      Tim Wanita
                    </button>
                  </div>
                  {draft.teamType === "womens" && (
                    <p className="cl-career-notice mt-3">
                      Data liga wanita belum tersedia di database (baru 13 liga
                      pria). Pilih Tim Pria untuk melanjutkan.
                    </p>
                  )}
                </div>
              </div>
              <SidePanel
                title="Profil Manajermu"
                art={<ManagerBustArt manager={draft.manager} />
                }
              >
                <SideRow label="Jenis kelamin" value={draft.managerGender ?? "—"} />
                <SideRow label="Tipe tim" value={draft.teamType === "mens" ? "Tim Pria" : "Tim Wanita"} />
                <SideRow label="Tipe karier" value={selectedType?.label ?? "—"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Pilihan ini menentukan database yang dipakai kariermu. Tim pria
                  memakai 13 liga dan 250 klub musim 2026/27 yang sudah terverifikasi.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 3 — Negara */}
          {step === 2 && (
            <div className="cl-wizard-step">
              <div>
                <p className="text-sm text-[var(--cl-text-2)]">
                  Pilih satu atau beberapa negara. Liga yang tersedia mengikuti
                  pilihanmu. Data dari database riset 2026/27 (13 liga).
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {nationOptions.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="cl-career-opt"
                      style={{ width: "auto", padding: "10px 16px" }}
                      data-selected={draft.nations?.includes(n)}
                      aria-pressed={draft.nations?.includes(n)}
                      data-testid={`nation-${n}`}
                      onClick={() => toggleNation(n)}
                    >
                      <span className="flex items-center gap-2">
                        <FlagChip code={countryCodeFor(n)} name={n} />
                        {n}
                      </span>
                    </button>
                  ))}
                </div>
                {loadError && (
                  <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                    Daftar negara belum bisa ditampilkan karena data liga gagal
                    dimuat. Muat ulang halaman untuk mencoba lagi.
                  </p>
                )}
                {leagues.length === 0 && !loadError && (
                  <p className="mt-3 text-sm text-[var(--cl-text-2)]">Memuat database liga…</p>
                )}
              </div>
              <SidePanel title="Negara Terpilih">
                {(draft.nations ?? []).length === 0 ? (
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada negara dipilih. Pilih minimal satu untuk membuka
                    daftar liga — makin banyak negara, makin besar database yang
                    dimuat.
                  </p>
                ) : (
                  <>
                    {(draft.nations ?? []).map((n) => (
                      <p key={n} className="cl-wizard-side-row">
                        <span className="flex items-center gap-2">
                          <FlagChip code={countryCodeFor(n)} name={n} />
                          {n}
                        </span>
                        <strong>
                          {leagues.filter((l) => l.country === n).length} liga
                        </strong>
                      </p>
                    ))}
                    <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                      {filteredLeagues.length} liga akan aktif di kariermu.
                    </p>
                  </>
                )}
              </SidePanel>
            </div>
          )}

          {/* 4 — Liga */}
          {step === 3 && (
            <div className="cl-wizard-step">
              <div>
                <p className="text-sm text-[var(--cl-text-2)]">
                  Pilih liga aktif musim ini. Kamu boleh memilih lebih dari
                  satu liga, tetapi hanya liga pertama yang dipakai sebagai
                  liga utama kariermu.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {filteredLeagues.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className="cl-career-opt"
                      data-selected={draft.leagueIds?.includes(l.id)}
                      aria-pressed={draft.leagueIds?.includes(l.id)}
                      data-testid={`league-${l.id}`}
                      onClick={() => toggleLeague(l.id)}
                    >
                      <span className="flex items-center gap-2 font-bold">
                        <FlagChip code={countryCodeFor(l.country)} name={l.country} />
                        {l.name}
                      </span>
                      <span className="opt-desc block">{l.country} · {l.season}</span>
                    </button>
                  ))}
                </div>
                {filteredLeagues.length === 0 && (
                  <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                    Tidak ada liga untuk negara yang dipilih. Kembali dan pilih negara lain.
                  </p>
                )}
              </div>
              <SidePanel title="Liga Terpilih">
                {(draft.leagueIds ?? []).length === 0 ? (
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada liga dipilih. Liga menentukan klub yang bisa kamu
                    latih dan jadwal musim kariermu.
                  </p>
                ) : (
                  <>
                    {filteredLeagues
                      .filter((l) => draft.leagueIds?.includes(l.id))
                      .map((l) => (
                        <p key={l.id} className="cl-wizard-side-row">
                          <span className="flex items-center gap-2">
                            <FlagChip code={countryCodeFor(l.country)} name={l.country} />
                            {l.name}
                          </span>
                          <strong>
                            {clubs.filter((c) => c.leagueId === l.id).length} klub
                          </strong>
                        </p>
                      ))}
                    <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                      {filteredClubs.length} klub tersedia untuk dipilih di langkah
                      berikutnya.
                    </p>
                  </>
                )}
              </SidePanel>
            </div>
          )}

          {/* 5 — Klub */}
          {step === 4 && (
            <div className="cl-wizard-step">
              <div>
                {draft.careerType === "unemployed" ? (
                  <div className="cl-career-notice">
                    Karier menganggur: kamu tidak memilih klub sekarang. Tawaran
                    pekerjaan dari klub di liga yang kamu pilih akan masuk ke
                    Inbox begitu karier dimulai.
                  </div>
                ) : (
                  <>
                    {/* ROMBAK TOTAL (Agen C) — konsep career-glass, panel
                        "Pilih Klub": negara/liga terpilih + cari klub.
                        Tombol Ubah memakai goTo yang sudah ada; pencarian
                        hanya menyaring tampilan (draft tidak berubah). */}
                    <div className="cl-glass-card cl-wizard-club-context">
                      <span>
                        Negara: <strong>{(draft.nations ?? []).join(", ") || "—"}</strong>
                      </span>
                      <span>
                        Liga: <strong>{selectedLeague?.name ?? draft.leagueName ?? "—"}</strong>
                      </span>
                      <span className="cl-wizard-club-context-actions">
                        <button type="button" className="cl-btn-ghost cl-press" onClick={() => goTo(2)}>
                          Ubah negara
                        </button>
                        <button type="button" className="cl-btn-ghost cl-press" onClick={() => goTo(3)}>
                          Ubah liga
                        </button>
                      </span>
                    </div>
                    <input
                      type="search"
                      className="cl-input cl-wizard-club-search w-full"
                      placeholder="Cari klub…"
                      value={clubQuery}
                      onChange={(e) => setClubQuery(e.target.value)}
                      data-testid="club-search"
                      aria-label="Cari klub"
                    />
                    <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                      Pilih klub dari {filteredClubs.length} klub di liga terpilih
                      (data nyata musim 2026/27)
                      {clubQuery.trim()
                        ? ` — menampilkan ${visibleClubs.length} klub yang cocok dengan “${clubQuery.trim()}”`
                        : ""}
                      .
                    </p>
                    {/* Foto stadion klub — selalu terlihat di atas daftar
                        (temuan audit live 3 Des: langkah ini tadinya hanya
                        teks; panel samping baru muncul setelah memilih dan
                        di layar sempit ada di bawah daftar). */}
                    <div className="mt-3">
                      <ClubStadiumPhotoImg
                        key={selectedClub?.name ?? "tanpa-klub"}
                        clubName={selectedClub?.name ?? ""}
                      />
                    </div>
                    {visibleClubs.length === 0 && (
                      <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                        Tidak ada klub yang cocok dengan “{clubQuery.trim()}”.
                        Hapus pencarian atau pilih liga lain.
                      </p>
                    )}
                    <div className="cl-wizard-club-list mt-3 grid max-h-[420px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {visibleClubs.map((c) => {
                        const crest = crestColorsForClub(c.name);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            className="cl-career-opt"
                            data-selected={draft.clubId === c.id}
                            aria-pressed={draft.clubId === c.id}
                            data-testid={`club-${c.id}`}
                            onClick={() =>
                              patch({
                                clubId: c.id,
                                clubName: c.name,
                                leagueName: leagues.find((l) => l.id === c.leagueId)?.name ?? c.leagueId,
                                clubReputation: c.reputation,
                              })
                            }
                          >
                            <span className="flex items-center gap-3">
                              <ClubCrest
                                name={c.name}
                                primary={crest.primary}
                                secondary={crest.secondary}
                                shape={crest.shape}
                                pattern={crest.pattern}
                                size={40}
                              />
                              <span className="min-w-0">
                                <span className="block truncate font-bold">{c.name}</span>
                                <span className="opt-desc block">
                                  {joinWithSpaces(c.stadium, "·", c.country)}
                                </span>
                              </span>
                              <span className="ml-auto rounded-lg bg-[var(--cl-surface-2)] px-2 py-1 text-xs font-semibold">
                                Rep. {c.reputation}
                              </span>
                            </span>
                            <span className="opt-desc mt-2 block">
                              {joinWithSpaces("Target:", c.boardTarget || "—", "· Rival:", c.rival || "—")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
              <SidePanel title="Klub Pilihanmu">
                {!selectedClub ? (
                  <p className="text-sm text-[var(--cl-text-2)]">
                    Belum ada klub dipilih. Klub menentukan skuad, stadion,
                    anggaran, dan target dewan musim ini.
                  </p>
                ) : (
                  <>
                    {(() => {
                      const crest = crestColorsForClub(selectedClub.name);
                      return (
                        <div className="flex items-center gap-3">
                          <ClubCrest
                            name={selectedClub.name}
                            primary={crest.primary}
                            secondary={crest.secondary}
                            shape={crest.shape}
                            pattern={crest.pattern}
                            size={64}
                          />
                          <div>
                            <p className="font-black">{selectedClub.name}</p>
                            <p className="text-sm text-[var(--cl-text-2)]">
                              {joinWithSpaces(selectedLeague?.name ?? "", "·", selectedClub.country)}
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                    <div className="mt-3">
                      <SideRow label="Stadion" value={selectedClub.stadium} />
                      <SideRow label="Reputasi" value={`${selectedClub.reputation}/100`} />
                      <SideRow label="Target dewan" value={selectedClub.boardTarget || "—"} />
                      <SideRow label="Rival" value={selectedClub.rival || "—"} />
                    </div>
                  </>
                )}
              </SidePanel>
            </div>
          )}

          {/* 6 — Dunia Game */}
          {step === 5 && (
            <div className="cl-wizard-step">
              <div>
                <p className="cl-career-notice">
                  Pengaturan di langkah ini disimpan bersama kariermu untuk
                  pembaruan simulasi mendatang. Aturan finansial (FFP) diatur
                  di langkah Keuangan.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Gunakan pemain asli (database 2026/27)"
                    checked={world.useRealPlayers ?? true}
                    onChange={(v) => patch({ worldConfig: { ...world, useRealPlayers: v } })}
                  />
                </div>
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Gunakan pemain generated (SIMULASI)"
                    checked={world.useGeneratedPlayers ?? false}
                    onChange={(v) => patch({ worldConfig: { ...world, useGeneratedPlayers: v } })}
                  />
                </div>
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Attribute masking (atribut tersembunyi)"
                    checked={world.attributeMasking ?? true}
                    onChange={(v) => patch({ worldConfig: { ...world, attributeMasking: v } })}
                  />
                </div>
                <GameSelect
                  label="Tanggal database"
                  options={DB_DATE_OPTIONS}
                  value={world.databaseDate ?? "2026-07-01"}
                  onChange={(v) => patch({ worldConfig: { ...world, databaseDate: v } })}
                />
                <GameSelect
                  label="Pengaturan transfer"
                  options={[
                    { value: "realistic", label: "Realistis" },
                    { value: "relaxed", label: "Longgar" },
                    { value: "strict", label: "Ketat" },
                  ]}
                  value={world.transferSettings ?? "realistic"}
                  onChange={(v) => patch({ worldConfig: { ...world, transferSettings: v as "realistic" | "relaxed" | "strict" } })}
                />
                <GameSelect
                  label="Aktivitas liga"
                  options={[
                    { value: "selected", label: "Liga terpilih saja" },
                    { value: "all", label: "Semua liga aktif" },
                    { value: "minimal", label: "Minimal" },
                  ]}
                  value={world.leagueActivity ?? "selected"}
                  onChange={(v) => patch({ worldConfig: { ...world, leagueActivity: v as "all" | "selected" | "minimal" } })}
                />
                <GameSelect
                  label="Detail simulasi"
                  options={[
                    { value: "key", label: "Laga kunci saja" },
                    { value: "full", label: "Penuh" },
                    { value: "minimal", label: "Minimal" },
                  ]}
                  value={world.simulationDetail ?? "key"}
                  onChange={(v) => patch({ worldConfig: { ...world, simulationDetail: v as "full" | "key" | "minimal" } })}
                />
                <GameSelect
                  label="Kecepatan game"
                  options={[
                    { value: "slow", label: "Lambat" },
                    { value: "normal", label: "Normal" },
                    { value: "fast", label: "Cepat" },
                  ]}
                  value={world.gameSpeed ?? "normal"}
                  onChange={(v) => patch({ worldConfig: { ...world, gameSpeed: v as "slow" | "normal" | "fast" } })}
                />
                <GameSelect
                  label="Panjang musim"
                  options={[
                    { value: "full", label: "Penuh" },
                    { value: "short", label: "Pendek" },
                  ]}
                  value={world.seasonLength ?? "full"}
                  onChange={(v) => patch({ worldConfig: { ...world, seasonLength: v as "full" | "short" } })}
                />
                </div>
              </div>
              <SidePanel title="Dunia Gamemu">
                <SideRow label="Pemain asli" value={world.useRealPlayers ?? true ? "Ya" : "Tidak"} />
                <SideRow label="Pemain generated" value={world.useGeneratedPlayers ? "Ya (SIMULASI)" : "Tidak"} />
                <SideRow label="Attribute masking" value={world.attributeMasking ?? true ? "Aktif" : "Mati"} />
                <SideRow label="Tanggal database" value={formatGameDate(world.databaseDate ?? "2026-07-01")} />
                <SideRow label="Transfer" value={TRANSFER_SETTINGS_LABELS[world.transferSettings ?? "realistic"] ?? "Realistis"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Pengaturan ini menentukan seberapa dalam simulasi berjalan.
                  Pemain asli memakai database riset 2026/27; pemain generated
                  ditandai SIMULASI.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 7 — Profil Manajer */}
          {step === 6 && (
            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor="manager-name">Nama pelatih *</label>
                  <input
                    id="manager-name"
                    className="cl-input w-full"
                    value={draft.manager?.name ?? ""}
                    onChange={(e) => patchManager({ name: e.target.value })}
                    placeholder="cth. Farhan Agustian Pratama"
                    data-testid="manager-name"
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="manager-age">Umur (25–70) *</label>
                  <input
                    id="manager-age"
                    type="number"
                    min={25}
                    max={70}
                    className="cl-input w-full"
                    value={draft.manager?.age ?? 35}
                    onChange={(e) => patchManager({ age: Number(e.target.value) })}
                    data-testid="manager-age"
                  />
                </div>
                <GameSelect
                  label="Kewarganegaraan"
                  options={COUNTRIES.map((c) => ({ value: c, label: c }))}
                  value={draft.manager?.nationality ?? "Indonesia"}
                  onChange={(v) => patchManager({ nationality: v })}
                />
                <GameSelect
                  label="Lisensi kepelatihan"
                  options={["Tanpa Lisensi", "Lisensi C", "Lisensi B", "Lisensi A", "Lisensi Pro"].map((l) => ({ value: l, label: l }))}
                  value={draft.manager?.license ?? "Tanpa Lisensi"}
                  onChange={(v) => patchManager({ license: v as NonNullable<CareerDraft["manager"]>["license"] })}
                />
                <GameSelect
                  label="Pengalaman melatih"
                  options={["Tanpa Pengalaman", "Akademi / Amatir", "Asisten Pelatih Profesional", "Pelatih Divisi Bawah", "Pelatih Liga Utama", "Pelatih Tim Nasional"].map((x) => ({ value: x, label: x }))}
                  value={draft.manager?.experience ?? "Tanpa Pengalaman"}
                  onChange={(v) => patchManager({ experience: v })}
                />
                <div>
                  <span className={labelCls}>Warna kulit</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {SKIN_TONES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => patchManager({ skinTone: t.value })}
                        aria-pressed={draft.manager?.skinTone === t.value}
                        aria-label={`Warna kulit ${t.label}`}
                        className="h-9 w-9 rounded-full border-2"
                        style={{
                          backgroundColor: t.value,
                          borderColor: draft.manager?.skinTone === t.value ? "var(--cl-pitch-bright)" : "var(--cl-line)",
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Gaya rambut</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {HAIR_STYLES.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => patchManager({ hairStyle: h })}
                        aria-pressed={draft.manager?.hairStyle === h}
                        className="cl-career-opt"
                        style={{ width: "auto", padding: "8px 12px" }}
                        data-selected={draft.manager?.hairStyle === h}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Warna rambut</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {HAIR_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => patchManager({ hairColor: c.value })}
                        aria-pressed={draft.manager?.hairColor === c.value}
                        aria-label={`Warna rambut ${c.label}`}
                        className="h-9 w-9 rounded-full border-2"
                        style={{
                          backgroundColor: c.value,
                          borderColor: draft.manager?.hairColor === c.value ? "var(--cl-pitch-bright)" : "var(--cl-line)",
                        }}
                      />
                    ))}
                  </div>
                </div>
                <GameSelect
                  label="Outfit"
                  options={(Object.keys(OUTFIT_META) as (keyof typeof OUTFIT_META)[]).map((o) => ({ value: o, label: OUTFIT_META[o].label }))}
                  value={draft.manager?.outfit ?? "formal"}
                  onChange={(v) => patchManager({ outfit: v as NonNullable<CareerDraft["manager"]>["outfit"] })}
                />
              </div>
              <aside>
                <p className="cl2-kicker mb-1">Wajah pelatih</p>
                <p className="mb-2 text-xs text-[var(--cl-text-2)]">
                  Render game — bukan foto asli dan bukan kemiripan siapa
                  pun. Paling mirip bila kamu unggah fotomu sendiri.
                </p>
                {/* Foto Pelatih (opsional): unggah foto sendiri, disimpan
                    lokal di perangkat — tidak diunggah ke server. */}
                <div className="cl-glass cl-wizard-photo-box rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] p-3">
                  <p className="text-sm font-bold">Pakai fotomu sendiri — paling mirip</p>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    aria-label="Pilih foto pelatih"
                    onChange={(e) => {
                      void handleCoachPhotoFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                    data-testid="coach-photo-input"
                  />
                  <button
                    type="button"
                    className="cl-btn-primary mt-2 w-full"
                    onClick={() => photoInputRef.current?.click()}
                    data-testid="coach-photo-upload"
                  >
                    Unggah foto sendiri
                  </button>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--cl-text-2)]">
                    Foto tersimpan hanya di perangkatmu — tidak diunggah ke server.
                    Format JPG, PNG, atau WebP, maks 5 MB.
                  </p>
                  {draft.manager?.avatarPhoto ? (
                    <>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--cl-text-2)]">
                        Foto yang kamu unggah — hanya tersimpan di perangkat ini.
                      </p>
                      <button
                        type="button"
                        className="cl-btn-ghost mt-2 w-full"
                        onClick={() => patchManager({ avatarPhoto: null })}
                        data-testid="coach-photo-remove"
                      >
                        Hapus foto — kembali ke avatar game
                      </button>
                    </>
                  ) : null}
                  {photoError ? (
                    <p role="alert" className="mt-2 text-xs font-semibold text-amber-400">
                      {photoError}
                    </p>
                  ) : null}
                </div>
                <CoachAvatar
                  key={`${draft.manager?.outfit}-${draft.manager?.skinTone}-${draft.manager?.hairStyle}-${draft.manager?.hairColor}`}
                  manager={{
                    skinTone: draft.manager?.skinTone ?? "#c98f5f",
                    hairStyle: draft.manager?.hairStyle ?? "Pendek",
                    hairColor: draft.manager?.hairColor ?? "#171412",
                    outfit: draft.manager?.outfit ?? "formal",
                    heightCm: draft.manager?.heightCm ?? 178,
                    build: draft.manager?.build ?? "Rata-rata",
                    avatarPhoto: draft.manager?.avatarPhoto ?? null,
                  }}
                  quality="medium"
                />
                <p className="mt-2 text-center text-sm font-semibold">
                  {draft.manager?.name || "Pelatih Baru"}
                </p>
                <p className="mt-1 text-center text-xs text-[var(--cl-text-2)]">
                  {joinWithSpaces(
                    draft.manager?.nationality ?? "Indonesia",
                    "·",
                    draft.manager?.license ?? "Tanpa Lisensi",
                  )}
                </p>
                {!draft.manager?.avatarPhoto && (
                  <p className="mt-1 text-center text-xs text-[var(--cl-text-2)]">
                    Render game prosedural — bukan foto asli
                  </p>
                )}

              </aside>
            </div>
          )}

          {/* 8 — Gaya Melatih */}
          {step === 7 && (
            <div className="cl-wizard-step">
              <div className="grid gap-5">
                <div>
                  <span className={labelCls}>Gaya kepemimpinan</span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {LEADERSHIP.map((l) => (
                      <button
                        key={l}
                        type="button"
                        className="cl-career-opt"
                        style={{ width: "auto", padding: "10px 16px" }}
                        data-selected={draft.coachingStyle?.leadership === l}
                        aria-pressed={draft.coachingStyle?.leadership === l}
                        data-testid={`leadership-${l}`}
                        onClick={() => {
                          patchStyle({ leadership: l });
                          patchManager({ leadership: l });
                        }}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Filosofi permainan</span>
                  <div className="mt-1 grid gap-2 sm:grid-cols-2">
                    {PHILOSOPHIES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="cl-career-opt"
                        data-selected={draft.coachingStyle?.philosophy === p.id}
                        aria-pressed={draft.coachingStyle?.philosophy === p.id}
                        data-testid={`philosophy-${p.id}`}
                        onClick={() => {
                          patchStyle({ philosophy: p.id });
                          patchManager({ philosophy: p.id });
                        }}
                      >
                        <span className="block font-bold">{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <GameSelect
                    label="Mentalitas tim"
                    options={[
                      { value: "Bertahan", label: "Bertahan" },
                      { value: "Seimbang", label: "Seimbang" },
                      { value: "Menyerang", label: "Menyerang" },
                    ]}
                    value={draft.coachingStyle?.mentality ?? "Seimbang"}
                    onChange={(v) => patchStyle({ mentality: v as "Bertahan" | "Seimbang" | "Menyerang" })}
                  />
                  <GameSelect
                    label="Intensitas pressing"
                    options={[
                      { value: "Rendah", label: "Rendah" },
                      { value: "Sedang", label: "Sedang" },
                      { value: "Tinggi", label: "Tinggi" },
                      { value: "Ekstrem", label: "Ekstrem" },
                    ]}
                    value={draft.coachingStyle?.pressing ?? "Sedang"}
                    onChange={(v) => patchStyle({ pressing: v as "Rendah" | "Sedang" | "Tinggi" | "Ekstrem" })}
                  />
                </div>
              </div>
              <SidePanel
                title="Pratinjau Gayamu"
                art={<ManagerBustArt manager={draft.manager} />
                }
              >
                <SideRow label="Kepemimpinan" value={draft.coachingStyle?.leadership ?? "—"} />
                <SideRow label="Filosofi" value={philosophyLabel(draft.coachingStyle?.philosophy)} />
                <SideRow label="Mentalitas" value={draft.coachingStyle?.mentality ?? "Seimbang"} />
                <SideRow label="Pressing" value={draft.coachingStyle?.pressing ?? "Sedang"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  {joinWithSpaces(
                    "Gaya melatih:",
                    draft.coachingStyle?.leadership ?? "—",
                    "·",
                    philosophyLabel(draft.coachingStyle?.philosophy),
                    "· Mentalitas",
                    (draft.coachingStyle?.mentality ?? "Seimbang").toLowerCase(),
                    "· Pressing",
                    (draft.coachingStyle?.pressing ?? "Sedang").toLowerCase(),
                  )}
                </p>
              </SidePanel>
            </div>
          )}

          {/* 9 — Kesulitan */}
          {step === 8 && (
            <div className="cl-wizard-step">
              <div className="grid gap-3 sm:grid-cols-2">
                {(Object.keys(DIFFICULTY_META) as DifficultyId[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className="cl-career-opt"
                    data-selected={draft.difficulty === d}
                    aria-pressed={draft.difficulty === d}
                    data-testid={`difficulty-${d}`}
                    onClick={() => patch({ difficulty: d })}
                  >
                    <span className="block font-bold">{DIFFICULTY_META[d].label}</span>
                    <span className="opt-desc block">{DIFFICULTY_META[d].desc}</span>
                    <span className="opt-desc block">
                      {joinWithSpaces(
                        "Kepercayaan dewan awal",
                        DIFFICULTY_META[d].boardStart,
                        "· anggaran ×",
                        DIFFICULTY_META[d].budgetMult,
                      )}
                    </span>
                  </button>
                ))}
              </div>
              <SidePanel title="Dampak Kesulitan">
                <GameGauge
                  label="Kepercayaan dewan awal"
                  value={difficultyMeta.boardStart}
                  showValue
                />
                <div className="mt-4">
                  <SideRow label="Tingkat" value={difficultyMeta.label} />
                  <SideRow label="Pengali anggaran" value={`×${difficultyMeta.budgetMult}`} />
                  <SideRow label="Dewan awal" value={`${difficultyMeta.boardStart}/100`} />
                </div>
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  {difficultyMeta.desc} Makin sulit, makin kecil toleransi dewan
                  terhadap hasil buruk — dan makin ketat anggaran transfermu.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 10 — Keuangan */}
          {step === 9 && (
            <div className="cl-wizard-step">
              <div>
              <div className="grid gap-4 sm:grid-cols-2">
                <GameSelect
                  label="Aturan Financial Fair Play"
                  options={[
                    { value: "strict", label: "Ketat" },
                    { value: "standard", label: "Standar" },
                    { value: "off", label: "Mati" },
                  ]}
                  value={draft.financialRules?.ffp ?? "standard"}
                  onChange={(v) => patch({ financialRules: { ...draft.financialRules, ffp: v as "strict" | "standard" | "off" } })}
                />
                <GameSelect
                  label="Mode anggaran transfer"
                  options={[
                    { value: "realistic", label: "Realistis" },
                    { value: "generous", label: "Longgar" },
                    { value: "tight", label: "Ketat" },
                  ]}
                  value={draft.financialRules?.transferBudgetMode ?? "realistic"}
                  onChange={(v) => patch({ financialRules: { ...draft.financialRules, transferBudgetMode: v as "realistic" | "generous" | "tight" } })}
                />
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Batas gaji (wage cap)"
                    checked={draft.financialRules?.wageCap ?? false}
                    onChange={(v) => patch({ financialRules: { ...draft.financialRules, wageCap: v } })}
                  />
                </div>
                <div className="cl-toggle-card">
                  <GameToggle
                    label="Izinkan klub berutang"
                    checked={draft.financialRules?.allowDebt ?? false}
                    onChange={(v) => patch({ financialRules: { ...draft.financialRules, allowDebt: v } })}
                  />
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-4 py-3">
                <p className="text-xs text-[var(--cl-text-3)]">Perkiraan anggaran transfer awal</p>
                <p className="mt-1 text-xl font-black">{formatEur(estimatedBudget)}</p>
                <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                  Dihitung dari reputasi klub{draft.careerType === "unemployed" ? " (tanpa klub: reputasi 50)" : ""} dikali
                  pengali kesulitan ({difficultyMeta.label}, ×{difficultyMeta.budgetMult}).
                  Angka ini estimasi game, bukan data resmi klub.
                </p>
              </div>
              </div>
              <SidePanel title="Anggaranmu">
                <SideRow label="FFP" value={FFP_LABELS[draft.financialRules?.ffp ?? "standard"] ?? "Standar"} />
                <SideRow label="Mode anggaran" value={TRANSFER_MODE_LABELS[draft.financialRules?.transferBudgetMode ?? "realistic"] ?? "Realistis"} />
                <SideRow label="Perkiraan anggaran" value={formatEur(estimatedBudget)} />
                <SideRow label="Batas gaji" value={draft.financialRules?.wageCap ? "Aktif" : "Mati"} />
                <SideRow label="Berutang" value={draft.financialRules?.allowDebt ? "Diizinkan" : "Tidak diizinkan"} />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Anggaran transfer awal dihitung dari reputasi klub dikali
                  pengali kesulitan. FFP ketat membatasi belanja di atas
                  pemasukan klub — angka keuangan adalah estimasi game, bukan
                  data resmi klub.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 11 — Opsi Lain */}
          {step === 10 && (
            <div className="cl-wizard-step">
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["injuries", "Cedera aktif", "Pemain bisa cedera di laga dan latihan."],
                  ["firstWindowOpen", "Bursa transfer pertama dibuka", "Kamu bisa belanja pemain begitu karier dimulai."],
                  ["workPermits", "Izin kerja pemain asing", "Pemain non-Uni Eropa butuh izin kerja sebelum bermain."],
                  ["disableSacking", "Nonaktifkan pemecatan (mode santai)", "Dewan tidak akan memecatmu apa pun hasilnya."],
                  ["youthIntake", "Pemain muda akademi tiap musim", "Akademi menghasilkan pemain muda baru setiap musim."],
                  ["pressConferences", "Konferensi pers interaktif", "Media bertanya sebelum dan sesudah laga."],
                ] as const).map(([key, label, desc]) => (
                  <div key={key} className="cl-toggle-card">
                    <GameCheckbox
                      label={label}
                      checked={draft.options?.[key] ?? true}
                      onChange={(v) => patch({ options: { ...draft.options, [key]: v } })}
                      testId={`option-${key}`}
                    />
                    <p className="mt-1 text-xs text-[var(--cl-text-2)]">{desc}</p>
                  </div>
                ))}
              </div>
              <SidePanel title="Apa Artinya?">
                <p className="text-sm text-[var(--cl-text-2)]">
                  Opsi ini menyalakan atau mematikan sistem di dunia gamemu.
                  Semuanya bisa diubah dari Pengaturan setelah karier dimulai —
                  tidak ada yang permanen di sini.
                </p>
                <div className="mt-3">
                  <SideRow label="Opsi aktif" value={`${Object.values(draft.options ?? {}).filter(Boolean).length} dari 6`} />
                  <SideRow label="Mode santai" value={draft.options?.disableSacking ? "Aktif" : "Mati"} />
                </div>
              </SidePanel>
            </div>
          )}

          {/* 12 — Ringkasan */}
          {step === 11 && (
            <div className="cl-wizard-step">
              <div>
                <dl className="grid gap-2 sm:grid-cols-2">
                  {([
                    ["Tipe karier", CAREER_TYPE_META.find((m) => m.id === draft.careerType)?.label ?? "—", 0],
                    ["Tim", draft.teamType === "mens" ? "Tim Pria" : "Tim Wanita", 1],
                    ["Negara", (draft.nations ?? []).join(", ") || "—", 2],
                    ["Liga", filteredLeagues.filter((l) => draft.leagueIds?.includes(l.id)).map((l) => l.name).join(", ") || "—", 3],
                    ["Klub", draft.clubName ?? (draft.careerType === "unemployed" ? "Tanpa klub (tawaran via inbox)" : "—"), 4],
                    ["Manajer", `${draft.manager?.name ?? "—"} · ${Number.isFinite(draft.manager?.age) ? `${draft.manager?.age} th` : "—"} · ${draft.manager?.nationality ?? "—"}`, 6],
                    ["Lisensi / Pengalaman", `${draft.manager?.license ?? "—"} · ${draft.manager?.experience ?? "—"}`, 6],
                    ["Gaya", joinWithSpaces(draft.coachingStyle?.leadership ?? "—", "·", philosophyLabel(draft.coachingStyle?.philosophy)), 7],
                    ["Kesulitan", DIFFICULTY_META[draft.difficulty ?? "normal"].label, 8],
                    ["Keuangan", `FFP ${FFP_LABELS[draft.financialRules?.ffp ?? "standard"] ?? "Standar"} · anggaran ${TRANSFER_MODE_LABELS[draft.financialRules?.transferBudgetMode ?? "realistic"] ?? "Realistis"}`, 9],
                    ["Dunia game", `Pemain asli: ${(draft.worldConfig?.useRealPlayers ?? true) ? "ya" : "tidak"} · tanggal DB ${formatGameDate(draft.worldConfig?.databaseDate ?? "2026-07-01")}`, 5],
                  ] as [string, string, number][]).map(([k, v, s]) => (
                    <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                      <dt className="flex items-center justify-between text-xs text-[var(--cl-text-3)]">
                        <span>{k}</span>
                        <button
                          type="button"
                          className="font-bold text-[var(--cl-pitch-bright)] underline"
                          onClick={() => goTo(s)}
                          data-testid={`summary-edit-${s}`}
                        >
                          Ubah
                        </button>
                      </dt>
                      <dd className="text-sm font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
                {errors.length > 0 && (
                  <div className="cl-career-notice mt-4">
                    Masih ada yang belum lengkap: {errors.map((e) => e.message).join(" ")}
                  </div>
                )}
              </div>
              <SidePanel
                title="Siap Dimulai?"
                art={
                  selectedClub ? (
                    (() => {
                      const crest = crestColorsForClub(selectedClub.name);
                      return (
                        <ClubCrest
                          name={selectedClub.name}
                          primary={crest.primary}
                          secondary={crest.secondary}
                          shape={crest.shape}
                          pattern={crest.pattern}
                          size={96}
                        />
                      );
                    })()
                  ) : (
                    <ManagerBustArt manager={draft.manager} />
                  )
                }
              >
                <SideRow label="Manajer" value={draft.manager?.name ?? "—"} />
                <SideRow label="Klub" value={draft.clubName ?? "Tanpa klub"} />
                <SideRow label="Liga" value={selectedLeague?.name ?? draft.leagueName ?? "—"} />
                <SideRow label="Musim" value="2026/27" />
                <p className="mt-3 text-sm text-[var(--cl-text-2)]">
                  Periksa sekali lagi — begitu karier dimulai, dunia game
                  dibuat dari pilihan di atas. Kamu bisa mengubah gaya dan opsi
                  nanti, tapi klub dan liga sudah terkunci.
                </p>
              </SidePanel>
            </div>
          )}

          {/* 13 — Mulai Karier */}
          {step === 12 && (
            <div className="cl-wizard-step">
              <div>
                {/* ROMBAK TOTAL (Agen C) — konsep career-glass, panel "Mulai
                    Karir": ringkasan Pengaturan Lanjutan dari data asli
                    (target dewan, anggaran estimasi, filosofi, kesulitan).
                    "Durasi kontrak" di konsep TIDAK ditampilkan — tidak ada
                    di model draft, jangan dipalsukan. */}
                <div className="cl-glass-card cl-wizard-mode-card">
                  <p className="cl-section-label">Pengaturan Lanjutan</p>
                  <div className="mt-2 w-full">
                    <p className="cl-wizard-adv-row">
                      <span>Target musim</span>
                      <span className="flex items-center gap-2">
                        <strong>{selectedClub?.boardTarget ?? (draft.careerType === "unemployed" ? "Tawaran via inbox" : "—")}</strong>
                        <button type="button" className="cl-btn-ghost cl-press" onClick={() => goTo(4)}>
                          Ubah
                        </button>
                      </span>
                    </p>
                    <p className="cl-wizard-adv-row">
                      <span>Perkiraan anggaran transfer</span>
                      <span className="flex items-center gap-2">
                        <strong>{formatEur(estimatedBudget)}</strong>
                        <button type="button" className="cl-btn-ghost cl-press" onClick={() => goTo(9)}>
                          Ubah
                        </button>
                      </span>
                    </p>
                    <p className="cl-wizard-adv-row">
                      <span>Filosofi</span>
                      <span className="flex items-center gap-2">
                        <strong>{philosophyLabel(draft.coachingStyle?.philosophy)}</strong>
                        <button type="button" className="cl-btn-ghost cl-press" onClick={() => goTo(7)}>
                          Ubah
                        </button>
                      </span>
                    </p>
                    <p className="cl-wizard-adv-row">
                      <span>Kesulitan</span>
                      <span className="flex items-center gap-2">
                        <strong>{difficultyMeta.label}</strong>
                        <button type="button" className="cl-btn-ghost cl-press" onClick={() => goTo(8)}>
                          Ubah
                        </button>
                      </span>
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-sm text-[var(--cl-text-2)]">
                  Pilih satu dari 5 slot penyimpanan. Karier tersimpan di
                  perangkat ini.
                </p>
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Slot penyimpanan">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="cl-career-opt"
                      style={{ width: "auto", padding: "12px 20px" }}
                      data-selected={slot === n}
                      aria-pressed={slot === n}
                      data-testid={`slot-${n}`}
                      onClick={() => {
                        setSlot(n);
                        setOverwriteConfirmed(null);
                      }}
                    >
                      Slot {n}
                      {occupiedSlots.includes(n) ? " (terisi)" : " (kosong)"}
                    </button>
                  ))}
                </div>
                {needsOverwriteConfirm && (
                  <div className="cl-career-notice mt-4" role="alert">
                    <p>
                      Slot {slot} sudah berisi &ldquo;{occupiedSummary?.label ?? "karier lama"}&rdquo;.
                      Menimpa akan menghapus karier lama di slot ini secara permanen.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="cl-btn-primary"
                        data-testid="confirm-overwrite-slot"
                        onClick={() => setOverwriteConfirmed(slot)}
                      >
                        Ya, timpa slot ini
                      </button>
                      {firstFreeSlot !== undefined && (
                        <button
                          type="button"
                          className="cl-btn-ghost"
                          onClick={() => {
                            setSlot(firstFreeSlot);
                            setOverwriteConfirmed(null);
                          }}
                        >
                          Pakai slot kosong (Slot {firstFreeSlot})
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {startError && (
                  <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
                    {startError}
                  </p>
                )}
                <button
                  type="button"
                  className="cl-btn-primary mt-5 w-full justify-center"
                  onClick={startCareer}
                  disabled={starting || errors.length > 0 || needsOverwriteConfirm}
                  data-testid="start-career"
                >
                  {starting ? "Memulai karier…" : "Mulai Karier"}
                </button>
                {needsOverwriteConfirm && (
                  <p className="mt-2 text-sm text-amber-300">
                    Konfirmasi dulu penimpaan slot di atas sebelum memulai karier.
                  </p>
                )}
                {errors.length > 0 && (
                  <p className="mt-2 text-sm text-red-300">
                    Perbaiki dulu: {errors.map((e) => e.message).join(" ")}
                  </p>
                )}
              </div>
              <SidePanel title="Yang Terjadi Berikutnya">
                <p className="text-sm text-[var(--cl-text-2)]">
                  Karier dibuat dengan jadwal musim dari klub-klub liga,
                  anggaran dari reputasi klub, dan inbox awal dari dewan dan
                  staf.
                </p>
                <div className="mt-3">
                  <SideRow label="Slot" value={`Slot ${slot}${slotOccupied ? (overwriteConfirmed === slot ? " (timpa — sudah dikonfirmasi)" : " (timpa — belum dikonfirmasi)") : " (kosong)"}`} />
                  <SideRow label="Klub" value={draft.clubName ?? "Tanpa klub"} />
                  <SideRow label="Kesulitan" value={difficultyMeta.label} />
                </div>
              </SidePanel>
            </div>
          )}
        </section>

        {/* Navigasi wizard — tombol Kembali internal langkah (dipertahankan). */}
        <div className="cl-career-nav">
          <div className="flex gap-2">
            {/* <a> biasa (bukan Next Link): wizard hidup di dalam shell game
                di URL "/" — Link ke URL yang sama tidak me-remount shell
                sehingga klik tidak terlihat hasilnya. */}
            <a
              href="/"
              className="cl-btn-ghost"
              data-testid="wizard-main-menu"
            >
              ← Menu Utama
            </a>
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={step === 0}
              className="cl-btn-ghost cl-press disabled:cursor-not-allowed disabled:opacity-40"
              data-testid="wizard-back"
            >
              ← Kembali
            </button>
          </div>
          {step < WIZARD_STEPS.length - 1 && (
            <button
              type="button"
              onClick={() => goTo(step + 1)}
              disabled={!canNext}
              className="cl-btn-primary cl-press disabled:cursor-not-allowed"
              data-testid="wizard-next"
            >
              Lanjut →
            </button>
          )}
        </div>
        <p className="cl-wizard-foot">
          Data pemain &amp; klub: 2026/27 · Musim 2026/27
        </p>
      </div>
    </main>
  );
}
