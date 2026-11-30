import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  ClipboardList,
  Database,
  Dumbbell,
  Play,
  Save,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";

const NAV = [
  {
    href: "/creator",
    label: "Buat Pelatih",
    desc: "Manager Creator — identitas, penampilan 3D, gaya & lisensi UEFA.",
    icon: UserPlus,
    badge: "Mulai di sini",
  },
  {
    href: "/career",
    label: "Karier",
    desc: "Pilih klub & kontrak — bangun reputasi dari nol sampai legenda.",
    icon: Briefcase,
  },
  {
    href: "/squad",
    label: "Skuad",
    desc: "Lineup & pemain — susun starting XI dan cadanganmu.",
    icon: Users,
  },
  {
    href: "/players",
    label: "Database Pemain",
    desc: "Cari & profil pemain — hasil riset manual musim 2026/27.",
    icon: Database,
  },
  {
    href: "/tactics",
    label: "Taktik",
    desc: "Formasi & instruksi — in possession dan out of possession.",
    icon: ClipboardList,
  },
  {
    href: "/training",
    label: "Latihan",
    desc: "Jadwal & perkembangan — asah skuad minggu demi minggu.",
    icon: Dumbbell,
  },
  {
    href: "/saves",
    label: "Save Game",
    desc: "Slot karier — lanjutkan perjalananmu kapan saja.",
    icon: Save,
  },
];

const KPIS = [
  { value: "7.977", label: "Pemain" },
  { value: "250", label: "Klub" },
  { value: "13", label: "Liga" },
  { value: "2026/27", label: "Musim" },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 pb-14">
      {/* ---------- HERO "matchday" ---------- */}
      <header className="cl-fade-up pb-10 pt-12 sm:pt-16">
        <p className="cl-eyebrow flex items-center gap-2">
          <span className="inline-block h-px w-8 bg-[var(--cl-pitch-bright)]" />
          Real Football Manager — Musim 2026/27
        </p>
        <h1 className="cl-display mt-4 text-[64px] sm:text-[96px]">
          Coach
          <span className="text-[var(--cl-pitch-bright)]">line</span>
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--cl-text-2)] sm:text-lg">
          Simulasi kehidupan pelatih sepak bola profesional. Buat karakter
          pelatihmu, pilih klub, susun taktik, pimpin latihan, dan bangun
          karier dari nol sampai legenda — lalu turun ke lapangan dan
          mainkan pertandingannya.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link href="/creator" className="cl-btn-primary">
            <Play className="h-4 w-4 fill-current" />
            Mulai Karier
          </Link>
          <Link href="/players" className="cl-btn-ghost">
            Jelajahi Database Pemain
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* ---------- KPI STRIP (papan skor) ---------- */}
      <section
        aria-label="Data pemain"
        className="cl-fade-up cl-fade-up-1 cl-scoreboard grid grid-cols-2 gap-y-6 py-6 sm:grid-cols-4"
      >
        {KPIS.map((kpi) => (
          <div key={kpi.label} className="px-2 text-center sm:px-4">
            <p className="cl-kpi-num">{kpi.value}</p>
            <p className="cl-kpi-label">{kpi.label}</p>
          </div>
        ))}
      </section>

      {/* ---------- KARTU AKSI ---------- */}
      <section aria-label="Fitur utama" className="mt-10">
        <div className="cl-fade-up cl-fade-up-2 mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="cl-eyebrow">Ruang Ganti</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              Semua yang dibutuhkan seorang pelatih
            </h2>
          </div>
          <span className="cl-chip hidden sm:inline-flex">
            <Trophy className="h-3.5 w-3.5 text-[var(--cl-gold)]" />
            Season 1
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NAV.map((item, i) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="cl-card cl-fade-up group p-5"
                style={{ animationDelay: `${120 + i * 40}ms` }}
              >
                <div className="flex items-start justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] text-[var(--cl-pitch-bright)] transition-colors group-hover:border-[var(--cl-pitch)]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="flex items-center gap-2">
                    {item.badge ? (
                      <span className="cl-chip cl-chip-gold">
                        {item.badge}
                      </span>
                    ) : null}
                    <span className="cl-num text-xs font-bold text-[var(--cl-text-3)]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold tracking-tight">
                  {item.label}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[var(--cl-text-2)]">
                  {item.desc}
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--cl-pitch-bright)] opacity-0 transition-opacity group-hover:opacity-100">
                  Buka
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
            );
          })}

          {/* Play Now — sedang dibangun Gelombang 1; tile non-link, bukan tombol palsu */}
          <div className="cl-card-static cl-fade-up relative overflow-hidden p-5">
            <div
              aria-hidden
              className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[var(--cl-pitch-bright)] to-transparent opacity-70"
            />
            <div className="flex items-start justify-between">
              <span className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--cl-line)] bg-[var(--cl-surface-2)] text-[var(--cl-pitch-bright)]">
                <Play className="h-5 w-5" />
              </span>
              <span className="cl-chip">Segera · Gelombang 1</span>
            </div>
            <h3 className="mt-4 text-lg font-bold tracking-tight">
              Play Now
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--cl-text-2)]">
              Pertandingan 11 vs 11 yang benar-benar bisa dimainkan — Coach
              Mode, Direct Play, dan lawan AI. Sedang dibangun; bukan
              simulasi skor.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--cl-text-3)]">
              Coach Mode · Direct Play · Online
            </span>
          </div>
        </div>
      </section>

      {/* ---------- CATATAN DATA + FOOTER ---------- */}
      <footer className="cl-fade-up cl-fade-up-3 mt-12 border-t border-[var(--cl-line)] pt-6">
        <p className="max-w-3xl text-xs leading-relaxed text-[var(--cl-text-3)]">
          Data pemain: hasil riset manual musim 2026/27 (sumber tercatat)
          untuk liga yang terverifikasi; bagian yang belum terverifikasi
          ditandai SIMULASI. Rating atribut adalah estimasi game, bukan
          data resmi.
        </p>
        <p className="mt-3 text-xs font-semibold tracking-wide text-[var(--cl-text-2)]">
          COACHLINE — Real Football Manager · Bukan tiruan Football Manager.
        </p>
      </footer>
    </main>
  );
}
