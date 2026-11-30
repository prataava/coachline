"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Beranda" },
  { href: "/creator", label: "Buat Pelatih" },
  { href: "/career", label: "Karier" },
  { href: "/squad", label: "Skuad" },
  { href: "/players", label: "Pemain" },
  { href: "/tactics", label: "Taktik" },
  { href: "/training", label: "Latihan" },
  { href: "/saves", label: "Save" },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-night-600 bg-night-900/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3">
        <Link href="/" className="mr-2 shrink-0 text-xl font-black tracking-tight">
          COACH<span className="text-pitch-500">LINE</span>
        </Link>
        <nav className="flex gap-1 overflow-x-auto">
          {LINKS.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  active
                    ? "bg-pitch-600 text-white"
                    : "text-zinc-300 hover:bg-night-700 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
