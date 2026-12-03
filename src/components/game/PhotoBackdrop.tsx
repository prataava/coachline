// COACHLINE — BAGIAN A (kartu mode & latar layar).
// PhotoBackdrop: latar foto asli (lokal di public/, BUKAN hotlink)
// + overlay gradasi gelap agar teks tetap terbaca. Dipakai di layar
// yang sebelumnya hanya gradasi CSS (Training, Online, Challenge,
// Dressing Room, QuickPlay).
// - Bila foto gagal dimuat, komponen menampilkan latar gelap premium
//   (gradasi yang sama dengan latar lama) — tidak ada layar kosong
//   dan tidak ada teks yang tenggelam.
// - Foto TIDAK diberi label nama stadion/klub yang salah: kredit
//   hanya menyebut fotografer + sumber, tanpa klaim lokasi.
// - pointer-events: none — lapisan ini murni dekoratif, tidak
//   menghalangi klik di konten di atasnya.
"use client";

import { useState } from "react";

export default function PhotoBackdrop({
  src,
  credit,
  className,
  fixed = false,
}: {
  /** Path foto lokal, mis. "/modes/training-team.jpg". */
  src: string;
  /** Kredit kecil, mis. "Foto: Franco Monsalvo / Pexels". */
  credit?: string;
  className?: string;
  /** Bila true, foto menempel di viewport saat scroll. Default:
   *  absolute — mengisi pembungkus relatif (lihat photo-screen.css). */
  fixed?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      aria-hidden
      className={className}
      style={{
        position: fixed ? "fixed" : "absolute",
        inset: 0,
        zIndex: 0,
        overflow: "hidden",
        pointerEvents: "none",
        /* Latar fallback bila foto gagal dimuat: gradasi gelap lama. */
        background:
          "radial-gradient(1200px 500px at 50% -10%, rgba(22, 163, 74, 0.22), transparent 60%), linear-gradient(180deg, #070b09 0%, #0a120c 55%, #070b09 100%)",
      }}
    >
      {!failed ? (
        <>
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
          {/* Overlay gradasi gelap — syarat kontras teks: bagian atas
              dan bawah paling gelap (judul + konten bawah), tengah
              sedikit lebih terang supaya foto tetap terlihat. */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(4,8,6,0.82) 0%, rgba(4,8,6,0.60) 45%, rgba(4,8,6,0.84) 100%)",
            }}
          />
          {credit ? (
            <span
              style={{
                position: "absolute",
                right: 10,
                bottom: 8,
                zIndex: 3,
                fontSize: 11,
                lineHeight: 1.4,
                fontFamily: "system-ui, sans-serif",
                color: "rgba(255,255,255,0.88)",
                background: "rgba(0,0,0,0.55)",
                padding: "2px 8px",
                borderRadius: 999,
                whiteSpace: "nowrap",
              }}
            >
              {credit}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
