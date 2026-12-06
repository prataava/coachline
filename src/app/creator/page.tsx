// COACHLINE — Manager Creator (Impl-2).
// Wizard 4 langkah: 1 Identitas → 2 Penampilan (preview avatar 3D live) →
// 3 Gaya (kepemimpinan + filosofi + pengalaman + lisensi UEFA) → 4 Review.
// Reputasi awal dihitung career-engine dari lisensi + pengalaman (R1).
"use client";

import GameLegacyWrapper from "@/components/game/GameLegacyWrapper";
import "@/components/coach/legacy-glass.css";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import CoachAvatar, {
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_META,
  SKIN_TONES,
} from "@/components/CoachAvatar";
import {
  reputationFromLicenseAndExperience,
} from "@/lib/engine/career-engine";
import {
  getGraphicsQuality,
  saveManagerDraft,
  setGraphicsQuality,
  type GraphicsQuality,
} from "@/lib/store/career-store";
import type {
  LeadershipStyle,
  LicenseLevel,
  Manager,
  OutfitId,
  PhilosophyId,
} from "@/lib/data/types";

const COUNTRIES = [
  "Indonesia",
  "Inggris",
  "Spanyol",
  "Jerman",
  "Italia",
  "Prancis",
  "Belanda",
  "Portugal",
  "Brasil",
  "Argentina",
  "Jepang",
  "Korea Selatan",
  "Arab Saudi",
  "Amerika Serikat",
  "Turki",
  "Kroasia",
];

const LANGUAGES = [
  "Indonesia",
  "Inggris",
  "Spanyol",
  "Portugis",
  "Jerman",
  "Prancis",
  "Jepang",
];

const LEADERSHIP: {
  id: LeadershipStyle;
  desc: string;
}[] = [
  { id: "Motivator", desc: "Membangkitkan semangat tim lewat kata-kata dan kepercayaan." },
  { id: "Taktisi", desc: "Menang lewat persiapan detail dan rencana pertandingan." },
  { id: "Disiplin", desc: "Standar tinggi, aturan jelas, tanpa kompromi." },
  { id: "Pengembang Muda", desc: "Fokus mengembangkan pemain muda menjadi bintang." },
  { id: "Manajer Pemain", desc: "Membangun hubungan personal yang kuat dengan setiap pemain." },
];

const PHILOSOPHIES: { id: PhilosophyId; desc: string }[] = [
  { id: "possession", desc: "Kontrol bola, sirkulasi sabar, bangun serangan dari belakang." },
  { id: "tiki-taka", desc: "Umpan pendek cepat dan segitiga; retensi bola sangat tinggi." },
  { id: "gegenpressing", desc: "Rebut bola dalam hitungan detik setelah kehilangan." },
  { id: "high-press", desc: "Tekan tinggi sepanjang laga dengan garis pertahanan tinggi." },
  { id: "counter-attack", desc: "Bertahan kompak, serang cepat saat merebut bola." },
  { id: "direct", desc: "Umpan panjang cepat ke depan, duel udara, bola kedua." },
  { id: "positional-play", desc: "Struktur ruang ketat dan superioritas jumlah di area bola." },
  { id: "low-block", desc: "Bertahan dalam, kompak, serap tekanan lawan." },
  { id: "mid-block", desc: "Bertahan di tengah, jaga ruang antarlini, picu press di zona tertentu." },
  { id: "vertical-tiki-taka", desc: "Umpan pendek tapi progresif dan vertikal, tempo tinggi." },
  { id: "custom", desc: "Racik sendiri lewat editor taktik nanti." },
];

const PHILOSOPHY_LABELS: Record<PhilosophyId, string> = {
  possession: "Possession Football",
  "tiki-taka": "Tiki-Taka",
  gegenpressing: "Gegenpressing",
  "high-press": "High Press",
  "counter-attack": "Counter Attack",
  direct: "Direct Football",
  "positional-play": "Positional Play",
  "low-block": "Low Block",
  "mid-block": "Mid Block",
  "vertical-tiki-taka": "Vertical Tiki-Taka",
  custom: "Custom Philosophy",
};

const EXPERIENCES = [
  "Tanpa Pengalaman",
  "Akademi / Amatir",
  "Asisten Pelatih Profesional",
  "Pelatih Divisi Bawah",
  "Pelatih Liga Utama",
  "Pelatih Tim Nasional",
];

const LICENSES: { id: LicenseLevel; desc: string }[] = [
  { id: "Tanpa Lisensi", desc: "Belum mengikuti kursus kepelatihan resmi." },
  { id: "Lisensi C", desc: "UEFA C — 60 jam. Pelatih grassroots." },
  { id: "Lisensi B", desc: "UEFA B — 120 jam. Pemain muda sampai senior amatir." },
  { id: "Lisensi A", desc: "UEFA A — 180 jam. Level amatir teratas." },
  { id: "Lisensi Pro", desc: "UEFA Pro — 360 jam. Head coach profesional." },
];

const OUTFITS = Object.keys(OUTFIT_META) as OutfitId[];

const STEP_LABELS = ["Identitas", "Penampilan", "Gaya", "Review"];

function reputationLabel(rep: number): string {
  if (rep >= 80) return "Sangat Berpengalaman";
  if (rep >= 65) return "Berpengalaman";
  if (rep >= 50) return "Menjanjikan";
  if (rep >= 35) return "Berkembang";
  return "Pemula";
}

export default function CreatorPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [visited, setVisited] = useState<number[]>([0]);
  const [error, setError] = useState<string | null>(null);
  const [quality, setQuality] = useState<GraphicsQuality>(() =>
    getGraphicsQuality(),
  );

  const [manager, setManager] = useState<Manager>({
    name: "",
    age: 35,
    nationality: "Indonesia",
    gender: "Pria",
    leadership: "Motivator",
    philosophy: "possession",
    experience: "Tanpa Pengalaman",
    license: "Tanpa Lisensi",
    reputation: 20,
    outfit: "formal",
    languages: ["Indonesia"],
    skinTone: "#c98f5f",
    hairStyle: "Pendek",
    hairColor: "#171412",
    heightCm: 178,
    build: "Rata-rata",
  });

  const reputation = useMemo(
    () =>
      reputationFromLicenseAndExperience(manager.license, manager.experience),
    [manager.license, manager.experience],
  );

  const patch = (p: Partial<Manager>) =>
    setManager((m) => ({ ...m, ...p }));

  function toggleLanguage(lang: string) {
    setManager((m) => ({
      ...m,
      languages: m.languages.includes(lang)
        ? m.languages.filter((l) => l !== lang)
        : [...m.languages, lang],
    }));
  }

  function validateStep(s: number): string | null {
    if (s === 0) {
      if (!manager.name.trim()) return "Nama pelatih wajib diisi.";
      if (manager.age < 25 || manager.age > 70)
        return "Umur pelatih harus 25–70 tahun.";
      if (manager.heightCm < 150 || manager.heightCm > 210)
        return "Tinggi badan harus 150–210 cm.";
      if (manager.languages.length === 0)
        return "Pilih minimal satu bahasa komunikasi.";
    }
    return null;
  }

  function goTo(s: number) {
    if (s > step) {
      const err = validateStep(step);
      if (err) {
        setError(err);
        return;
      }
    }
    setError(null);
    setStep(s);
    setVisited((v) => (v.includes(s) ? v : [...v, s]));
  }

  function next() {
    goTo(step + 1);
  }

  function finish() {
    const finalManager: Manager = { ...manager, reputation };
    saveManagerDraft(finalManager);
    router.push("/career");
  }

  // FIX-4 (key-flow :75): panaskan rute /career selagi pengguna meninjau
  // langkah Review — di dev, navigasi pertama ke /career butuh kompilasi
  // RSC yang bisa melebihi jendela assertion 5 detik, sehingga URL
  // tampak "tidak pernah sampai". Dengan prefetch, kompilasi terjadi
  // lebih awal dan klik "Lanjut ke Pilih Klub" bernavigasi langsung.
  useEffect(() => {
    if (step === 3) router.prefetch("/career");
  }, [step, router]);

  function changeQuality(q: GraphicsQuality) {
    setQuality(q);
    setGraphicsQuality(q);
  }

  const inputCls = "cl-input w-full";
  const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--cl-text-2)]";

  return (
    <GameLegacyWrapper title="Buat Pelatih">
      <main className="cl-legacy-page cl-fade-up mx-auto max-w-6xl px-4 py-8">
      <header className="cl-topbar">
        <div className="min-w-0">
          <p className="cl-eyebrow">Manager Creator · Musim 2026/27</p>
          <h1 className="cl-display mt-2 text-4xl sm:text-[2.75rem]">Buat Pelatih</h1>
          <p className="mt-2 text-sm text-[var(--cl-text-2)]">
            Bangun identitasmu sebagai pelatih profesional — dari penampilan sampai
            filosofi permainan.
          </p>
        </div>
      </header>

      {/* Indikator langkah */}
      <ol className="mt-6 flex items-center gap-2">
        {STEP_LABELS.map((label, i) => {
          const done = i < step;
          const active = i === step;
          const canJump = visited.includes(i) || done;
          return (
            <li key={label} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                disabled={!canJump}
                title={
                  !canJump
                    ? "Langkah ini terkunci — selesaikan langkah saat ini dulu."
                    : undefined
                }
                onClick={() => goTo(i)}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold transition ${
                  active
                    ? "bg-[var(--cl-pitch)] text-white"
                    : done
                      ? "bg-[var(--cl-pitch-deep)] text-white"
                      : "bg-[var(--cl-surface-2)] text-[var(--cl-text-2)]"
                } ${canJump ? "hover:opacity-80" : "cursor-not-allowed opacity-60"}`}
              >
                {i + 1}
              </button>
              <span
                className={`hidden text-sm font-semibold sm:block ${
                  active ? "text-white" : "text-[var(--cl-text-2)]"
                }`}
              >
                {label}
              </span>
              {i < STEP_LABELS.length - 1 && (
                <span className={`h-px flex-1 ${done ? "bg-pitch-500" : "bg-[var(--cl-line)]"}`} />
              )}
            </li>
          );
        })}
      </ol>
      {STEP_LABELS.some((_, i) => !(visited.includes(i) || i < step)) && (
        <p className="mt-2 text-xs text-[var(--cl-text-2)]">
          Langkah yang belum dikunjungi terkunci — selesaikan langkah saat ini
          untuk membukanya.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Panel form */}
        <section className="cl-glass-card p-5">
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="nama">Nama pelatih *</label>
                <input
                  id="nama"
                  className={inputCls}
                  value={manager.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  placeholder="cth. Farhan Agustian Pratama"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="umur">Umur (25–70) *</label>
                <input
                  id="umur"
                  type="number"
                  min={25}
                  max={70}
                  className={inputCls}
                  value={manager.age}
                  onChange={(e) => patch({ age: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="negara">Negara / kewarganegaraan</label>
                <select
                  id="negara"
                  className={inputCls}
                  value={manager.nationality}
                  onChange={(e) => patch({ nationality: e.target.value })}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="gender">Jenis kelamin</label>
                <select
                  id="gender"
                  className={inputCls}
                  value={manager.gender}
                  onChange={(e) => patch({ gender: e.target.value as Manager["gender"] })}
                >
                  <option value="Pria">Pria</option>
                  <option value="Wanita">Wanita</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="tinggi">Tinggi badan (cm)</label>
                <input
                  id="tinggi"
                  type="number"
                  min={150}
                  max={210}
                  className={inputCls}
                  value={manager.heightCm}
                  onChange={(e) => patch({ heightCm: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="postur">Postur tubuh</label>
                <select
                  id="postur"
                  className={inputCls}
                  value={manager.build}
                  onChange={(e) => patch({ build: e.target.value as Manager["build"] })}
                >
                  {(["Kurus", "Rata-rata", "Atletis", "Besar"] as const).map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <span className={labelCls}>Bahasa komunikasi *</span>
                <div className="mt-1 flex flex-wrap gap-2">
                  {LANGUAGES.map((lang) => {
                    const active = manager.languages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleLanguage(lang)}
                        aria-pressed={active}
                        className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                          active
                            ? "bg-pitch-500 text-night-900"
                            : "border border-[var(--cl-line-strong)] text-[var(--cl-text-2)] hover:bg-[var(--cl-surface-2)]"
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-5">
              <div>
                <span className={labelCls}>Warna kulit</span>
                <div className="mt-1 flex flex-wrap gap-2">
                  {SKIN_TONES.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => patch({ skinTone: t.value })}
                      aria-pressed={manager.skinTone === t.value}
                      aria-label={`Warna kulit ${t.label}`}
                      className={`h-10 w-10 rounded-full border-2 transition ${
                        manager.skinTone === t.value
                          ? "border-pitch-400 scale-110"
                          : "border-[var(--cl-line)] hover:border-[var(--cl-line-strong)]"
                      }`}
                      style={{ backgroundColor: t.value }}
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
                      onClick={() => patch({ hairStyle: h })}
                      aria-pressed={manager.hairStyle === h}
                      className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                        manager.hairStyle === h
                          ? "bg-pitch-500 text-night-900"
                          : "border border-[var(--cl-line-strong)] text-[var(--cl-text-2)] hover:bg-[var(--cl-surface-2)]"
                      }`}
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
                      onClick={() => patch({ hairColor: c.value })}
                      aria-pressed={manager.hairColor === c.value}
                      aria-label={`Warna rambut ${c.label}`}
                      className={`h-10 w-10 rounded-full border-2 transition ${
                        manager.hairColor === c.value
                          ? "border-pitch-400 scale-110"
                          : "border-[var(--cl-line)] hover:border-[var(--cl-line-strong)]"
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <span className={labelCls}>Outfit</span>
                <div className="mt-1 grid gap-2 sm:grid-cols-2">
                  {OUTFITS.map((o) => {
                    const meta = OUTFIT_META[o];
                    const active = manager.outfit === o;
                    return (
                      <button
                        key={o}
                        type="button"
                        onClick={() => patch({ outfit: o })}
                        aria-pressed={active}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-pitch-400 bg-pitch-500/10"
                            : "border-[var(--cl-line)] hover:border-[var(--cl-line-strong)]"
                        }`}
                      >
                        <span className="block text-sm font-bold">{meta.label}</span>
                        <span className="mt-0.5 block text-xs text-[var(--cl-text-2)]">{meta.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <span className={labelCls}>Kualitas grafis avatar</span>
                <div className="mt-1 flex flex-wrap gap-2">
                  {(["ultra", "high", "medium", "low"] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => changeQuality(q)}
                      aria-pressed={quality === q}
                      className={`rounded-lg px-3 py-2 text-sm font-semibold capitalize transition ${
                        quality === q
                          ? "bg-pitch-500 text-night-900"
                          : "border border-[var(--cl-line-strong)] text-[var(--cl-text-2)] hover:bg-[var(--cl-surface-2)]"
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-[var(--cl-text-3)]">
                  Ultra/High mengaktifkan bayangan dan detail geometri lebih tinggi.
                  Pilihan tersimpan di perangkat ini.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-5">
              <div>
                <span className={labelCls}>Gaya kepemimpinan</span>
                <div className="mt-1 grid gap-2">
                  {LEADERSHIP.map((l) => {
                    const active = manager.leadership === l.id;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => patch({ leadership: l.id })}
                        aria-pressed={active}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-pitch-400 bg-pitch-500/10"
                            : "border-[var(--cl-line)] hover:border-[var(--cl-line-strong)]"
                        }`}
                      >
                        <span className="block text-sm font-bold">{l.id}</span>
                        <span className="mt-0.5 block text-xs text-[var(--cl-text-2)]">{l.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <span className={labelCls}>Filosofi permainan</span>
                <div className="mt-1 grid gap-2 sm:grid-cols-2">
                  {PHILOSOPHIES.map((p) => {
                    const active = manager.philosophy === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => patch({ philosophy: p.id })}
                        aria-pressed={active}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-pitch-400 bg-pitch-500/10"
                            : "border-[var(--cl-line)] hover:border-[var(--cl-line-strong)]"
                        }`}
                      >
                        <span className="block text-sm font-bold">{PHILOSOPHY_LABELS[p.id]}</span>
                        <span className="mt-0.5 block text-xs text-[var(--cl-text-2)]">{p.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="pengalaman">Pengalaman melatih</label>
                  <select
                    id="pengalaman"
                    className={inputCls}
                    value={manager.experience}
                    onChange={(e) => patch({ experience: e.target.value })}
                  >
                    {EXPERIENCES.map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="lisensi">Lisensi kepelatihan (UEFA)</label>
                  <select
                    id="lisensi"
                    className={inputCls}
                    value={manager.license}
                    onChange={(e) => patch({ license: e.target.value as LicenseLevel })}
                  >
                    {LICENSES.map((l) => (
                      <option key={l.id} value={l.id}>{l.id}</option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-[var(--cl-text-3)]">
                    {LICENSES.find((l) => l.id === manager.license)?.desc}
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-4">
              <dl className="grid gap-2 sm:grid-cols-2">
                {[
                  ["Nama", manager.name || "—"],
                  ["Umur", `${manager.age} tahun`],
                  ["Negara", manager.nationality],
                  ["Jenis kelamin", manager.gender],
                  ["Tinggi / Postur", `${manager.heightCm} cm · ${manager.build}`],
                  ["Bahasa", manager.languages.join(", ") || "—"],
                  ["Gaya kepemimpinan", manager.leadership],
                  ["Filosofi", PHILOSOPHY_LABELS[manager.philosophy]],
                  ["Pengalaman", manager.experience],
                  ["Lisensi", manager.license],
                  ["Outfit", OUTFIT_META[manager.outfit].label],
                  ["Rambut", `${manager.hairStyle}`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] px-3 py-2">
                    <dt className="text-xs text-[var(--cl-text-3)]">{k}</dt>
                    <dd className="text-sm font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="rounded-xl border border-pitch-500/40 bg-pitch-500/10 p-4">
                <p className="text-sm text-[var(--cl-text-2)]">Reputasi awal</p>
                <p className="mt-1 text-2xl font-black text-[var(--cl-pitch-bright)]">
                  {reputation} · {reputationLabel(reputation)}
                </p>
                <p className="mt-1 text-xs text-[var(--cl-text-2)]">
                  Dihitung dari lisensi ({manager.license}) dan pengalaman
                  ({manager.experience}). Reputasi memengaruhi klub yang mau
                  merekrutmu dan besaran gaji.
                </p>
              </div>
            </div>
          )}

          {/* Navigasi wizard */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={step === 0}
              className="cl-btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
            >
              Kembali
            </button>
            {step < 3 ? (
              <button
                type="button"
                onClick={next}
                className="cl-btn-primary"
              >
                Lanjut
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="cl-btn-primary"
              >
                Lanjut ke Pilih Klub
              </button>
            )}
          </div>
        </section>

        {/* Preview avatar live */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <CoachAvatar key={`${manager.outfit}-${manager.skinTone}-${manager.hairStyle}-${manager.hairColor}-${manager.heightCm}-${manager.build}-${quality}`} manager={manager} quality={quality} />
          <p className="mt-3 text-center text-sm font-semibold">
            {manager.name || "Pelatih Baru"}
          </p>
          <p className="text-center text-xs text-[var(--cl-text-2)]">
            {manager.nationality} · {manager.age} tahun · {manager.heightCm} cm
          </p>
        </aside>
      </div>
      </main>
    </GameLegacyWrapper>
  );
}
