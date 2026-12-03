// COACHLINE Phase 3 — Pembungkus rute legacy di dalam shell game
// (INTEGRATE-A, F3/F2). Route Phase 1–2 (Tactics, Training, Squad,
// Players, Analysis) tetap berfungsi apa adanya — komponen ini HANYA
// menambah chrome game di atasnya: HUD atas ala game + rel navigasi
// antar layar klasik + tombol "Back to Title" yang konsisten kembali
// ke game entry "/". Logika fitur di dalam halaman TIDAK diubah
// (pembungkus murni). Dipakai dengan pola: default export halaman jadi
// wrapper, komponen halaman asli jadi komponen dalam.
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { clearPersistedScreen } from "@/lib/game/screens";
import GameHud from "@/components/game-shell/GameHud";

/** Rel navigasi layar klasik — huruf kapital ala menu game, bukan
 *  header website. Aktif = garis bawah hijau + teks hijau. */
const LEGACY_LINKS: { href: string; label: string; title: string }[] = [
  { href: "/play?shell=1", label: "Play Center", title: "Play Center" },
  { href: "/career?shell=1", label: "Karier", title: "Karier" },
  { href: "/squad?shell=1", label: "Skuad", title: "Skuad" },
  { href: "/players?shell=1", label: "Pemain", title: "Pemain" },
  { href: "/tactics?shell=1", label: "Taktik", title: "Taktik" },
  { href: "/training?shell=1", label: "Latihan", title: "Latihan" },
  { href: "/saves?shell=1", label: "Save Game", title: "Save Game" },
];

export default function GameLegacyWrapper({
  children,
  title,
}: {
  children: ReactNode;
  /** Label layar, mis. "Taktik". */
  title?: string;
}) {
  const pathname = usePathname();
  return (
    <div data-testid="game-legacy-wrapper">
      <GameHud screenTitle={title ?? "Mode Klasik"} />
      <div className="cl2-navrail" role="navigation" aria-label="Navigasi mode klasik">
        <Link
          href="/"
          data-testid="back-to-title"
          onClick={() => {
            // "Back to Title" HARUS mendarat di main menu — hapus layar
            // terakhir yang dipersist, kalau tidak boot "/" memulihkan
            // hub/layar terakhir dan tombol ini tidak pernah ke title.
            clearPersistedScreen();
          }}
        >
          ← Back to Title
        </Link>
        {LEGACY_LINKS.map((l) => {
          const active = pathname !== null && pathname === l.href.split("?")[0];
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              data-active={active ? "true" : undefined}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
      <p
        style={{
          padding: "6px 16px 0",
          fontSize: 11,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: "var(--cl-text-3)",
        }}
      >
        Mode Klasik — fitur Phase 1–2
      </p>
      {children}
    </div>
  );
}
