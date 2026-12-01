// COACHLINE — PlaceholderScreen (dipindah dari GameScreen.tsx, B1-A).
// Layar info JUJUR untuk layar yang belum dibangun: judul + penjelasan
// berbahasa pemain + tautan ke rute lama yang masih berfungsi, bila ada.
// TIDAK ada lagi baris "Status: <owner>" — label internal gelombang/
// agen tidak ditampilkan ke pemain.
"use client";

import Link from "next/link";

export default function PlaceholderScreen({
  title,
  body,
  legacyHref,
  legacyLabel,
}: {
  title: string;
  body: string;
  legacyHref?: string;
  legacyLabel?: string;
}) {
  return (
    <div className="cl-placeholder" data-testid="placeholder-screen">
      <p className="cl-placeholder-eyebrow">COACHLINE</p>
      <h2>{title}</h2>
      <p>{body}</p>
      {legacyHref ? (
        <Link href={legacyHref} className="cl-placeholder-link">
          {legacyLabel ?? "Buka versi lama yang masih berfungsi"} →
        </Link>
      ) : null}
    </div>
  );
}
