"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Beranda" },
  { href: "/creator", label: "Buat Pelatih" },
  { href: "/career", label: "Karier" },
  { href: "/play", label: "Play Center" },
  { href: "/squad", label: "Skuad" },
  { href: "/players", label: "Pemain" },
  { href: "/tactics", label: "Taktik" },
  { href: "/training", label: "Latihan" },
  { href: "/saves", label: "Save" },
];

/** Monogram logo: kotak hijau stadion dengan garis lapangan (CSS murni). */
function LogoMark() {
  return (
    <span
      aria-hidden
      className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-pitch-600"
    >
      {/* garis tengah lapangan */}
      <span className="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-white/70" />
      {/* lingkaran tengah */}
      <span className="absolute h-4 w-4 rounded-full border border-white/70" />
      <span className="relative text-[11px] font-black tracking-tight text-white">
        CL
      </span>
    </span>
  );
}

export default function Nav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--cl-line)] bg-[#070b09]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5"
          aria-label="COACHLINE — Beranda"
        >
          <LogoMark />
          <span className="cl-display text-[19px] tracking-tight">
            Coach<span className="text-[var(--cl-pitch-bright)]">line</span>
          </span>
        </Link>

        {/* Fade di tepi kanan memberi tahu ada link tersembunyi di mobile */}
        <div className="relative min-w-0 flex-1">
          <nav
            aria-label="Navigasi utama"
            className="flex gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {LINKS.map((link) => {
              // Segment-aware: "/play" hanya aktif di /play atau
              // /play/..., BUKAN di /players (startsWith("/play")
              // polos ikut cocok dengan "/players").
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname === link.href ||
                    pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`cl-navlink ${active ? "cl-navlink-active" : ""}`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#070b09] to-transparent"
          />
        </div>

        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <span className="cl-chip">Musim 2026/27</span>
        </div>
      </div>
    </header>
  );
}
