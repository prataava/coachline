// COACHLINE Phase 3 — Pembungkus rute legacy di dalam shell game
// (INTEGRATE-A, F3/F2). Route Phase 1–2 (Tactics, Training, Squad,
// Players, Analysis) tetap berfungsi apa adanya — komponen ini HANYA
// menambah chrome game di atasnya: bar atas dengan tombol
// "Back to Title" yang konsisten kembali ke game entry "/".
// Logika fitur di dalam halaman TIDAK diubah (pembungkus murni).
// Dipakai dengan pola: default export halaman jadi wrapper,
// komponen halaman asli jadi komponen dalam.
"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { clearPersistedScreen } from "@/lib/game/screens";

export default function GameLegacyWrapper({
  children,
  title,
}: {
  children: ReactNode;
  /** Label layar, mis. "Taktik". */
  title?: string;
}) {
  return (
    <div data-testid="game-legacy-wrapper">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 16px",
          background: "#0a120d",
          borderBottom: "1px solid #1d2b22",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <Link
          href="/"
          className="cl-btn-ghost"
          data-testid="back-to-title"
          style={{ textDecoration: "none" }}
          onClick={() => {
            // "Back to Title" HARUS mendarat di main menu — hapus layar
            // terakhir yang dipersist, kalau tidak boot "/" memulihkan
            // hub/layar terakhir dan tombol ini tidak pernah ke title.
            clearPersistedScreen();
          }}
        >
          ← Back to Title
        </Link>
        <span style={{ fontSize: 12, color: "#9db3a4" }}>
          Mode Klasik — fitur Phase 1–2{title ? ` · ${title}` : ""}
        </span>
      </div>
      {children}
    </div>
  );
}
