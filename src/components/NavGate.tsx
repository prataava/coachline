// COACHLINE Phase 3 — NavGate (INTEGRATE-A, F2).
// Nav website HANYA di-render di rute legacy (web), TIDAK PERNAH di
// rute game. Struktural — bukan CSS :has: komponen <Nav/> tidak
// di-mount sama sekali di rute game, jadi tidak ada di DOM.
//
// Rute game: "/" (game entry) + "/game/*".
// Rute legacy dibuka DARI shell: link shell memakai "?shell=1" — Nav
// juga tidak di-mount, dan halaman legacy menampilkan "Back to Title"
// lewat GameLegacyWrapper. Dibuka langsung via URL (tanpa ?shell=1),
// rute legacy tetap menampilkan Nav seperti biasa (untuk pengujian).
"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Nav from "@/components/Nav";

export function isGameRoute(
  pathname: string | null,
  shellParam: boolean,
): boolean {
  if (shellParam) return true;
  if (!pathname) return false;
  return pathname === "/" || pathname.startsWith("/game");
}

export default function NavGate() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const shell = searchParams?.get("shell") === "1";
  if (isGameRoute(pathname, shell)) return null;
  return <Nav />;
}
