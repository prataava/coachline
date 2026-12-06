// COACHLINE — Rute /game/dressing-room (FM VIDEO REBUILD, Wave B2-G).
// Layar Ruang Ganti sebagai rute legacy juga — shell game ("dressing-room")
// me-render komponen yang sama.
//
// FIX-4 (V2 §5): rute ini dulu TIDAK punya jalan kembali ke hub —
// satu-satunya tautan kembali adalah <Link href="/"> DI DALAM layar
// (hanya di empty state) dan browser-back mendarat di main menu karena
// aturan B1-A di screens.ts. Bar kembali di bawah ini TIDAK menghapus
// layar tersimpan (beda dari GameLegacyWrapper "Back to Title"): klik
// ini adalah soft navigation ke "/" sehingga remount lunak di
// screens.ts memulihkan hub bila shell sudah boot di dokumen ini
// (pengguna datang dari hub); bila rute dibuka langsung lewat URL,
// ia mendarat di main menu dan Continue mengembalikan ke hub.
import type { Metadata } from "next";
import "@/components/coach/legacy-glass.css";
import Link from "next/link";
import DressingRoomScreen from "@/components/game/dressing-room/DressingRoomScreen";
import PhotoBackdrop from "@/components/game/PhotoBackdrop";
import "@/components/game/dressing-room/dressing-room.css";
import "@/components/game/photo-screen.css";

export const metadata: Metadata = {
  title: "Ruang Ganti — COACHLINE",
  description:
    "Ruang ganti COACHLINE: team talk, shouts, dinamika skuad, dan bicara dengan pemain.",
};

export default function GameDressingRoomPage() {
  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 16px",
          background: "var(--cl-panel-strong, rgba(14, 25, 48, 0.88))",
          borderBottom: "1px solid var(--cl-border, rgba(255, 255, 255, 0.14))",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <Link
          href="/"
          className="cl-btn-ghost"
          data-testid="dressing-room-back"
          style={{ textDecoration: "none" }}
        >
          ← Kembali
        </Link>
        <span style={{ fontSize: 12, color: "var(--cl-text-2, #8fa3c0)" }}>
          Ruang Ganti — kembali ke hub karier bila kamu datang dari sana
        </span>
      </div>
      <div className="cl-photo-screen">
        <PhotoBackdrop
          src="/modes/locker-room-empty.jpg"
          credit="Foto: ubeyde oral / Pexels"
        />
        <div className="cl-photo-screen-content">
          <DressingRoomScreen />
        </div>
      </div>
    </>
  );
}
