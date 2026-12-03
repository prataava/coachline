// COACHLINE — Wave B2-F: Kartu Legends premium (emas). Fix-1 (LEGENDS).
// Bentuk mengikuti referensi kartu emas EA FC 26 (FRAMES.md) — HANYA
// bentuk, aset original COACHLINE: kartu vertikal tegak, tepi atas
// melengkung cembung, sisi lurus, bawah meruncing ke satu titik di tengah
// seperti perisai; gradasi emas + sunburst radial tipis di belakang foto;
// OVR besar tebal hitam kiri atas, posisi di bawahnya lebih kecil;
// potret kepala-bahu di separuh atas; pita bawah lebih terang:
// bendera negara kiri, era tengah, lambang klub kanan. STAT TIDAK
// tercetak di kartu — statistik tampil di panel detail terpisah.
//
// Batch 10 (gambar asli): legenda yang fotonya TERVERIFIKASI lisensinya
// (domain publik / CC, file lokal di public/legends) memakai FOTO ASLI
// + kredit. Legenda tanpa foto terverifikasi TETAP memakai avatar
// prosedural (siluet) — jangan pernah pasang foto tanpa lisensi jelas.
//
// Akar kartu adalah <div role="button">, BUKAN <button>: di Chromium
// `position: relative` + `clip-path` pada <button> tidak berlaku bagi
// anak-anaknya, sehingga sunburst absolut lama mengembang ke viewport
// dan menutupi seluruh daftar (V2 MUST-FIX #1). Sunburst kini adalah
// lapisan background kartu sendiri (lihat legends.css) — tidak ada
// elemen sunburst di DOM. Div menjaga testid + perilaku klik/keyboard.
"use client";

import { useState } from "react";
import type { Legend } from "@/lib/data/legends/types";
import { ClubCrest, FlagChip } from "@/components/game/identity";
import PlayerAvatar from "@/components/PlayerAvatar";
import { clubColours, clubCrestStyle } from "@/lib/game/club-colours";
import "./legends.css";

export function LegendGoldCard({
  legend,
  selected,
  onSelect,
}: {
  legend: Legend;
  selected: boolean;
  onSelect: () => void;
}) {
  const crestColours = clubColours(legend.mainClub);
  const crestStyle = clubCrestStyle(legend.mainClub);
  // Bila file foto belum tersedia di disk / gagal dimuat, jangan biarkan
  // <img> rusak — kembali ke avatar pengganti + label jujur.
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = Boolean(legend.photoUrl) && !imgFailed;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      data-testid={`legend-card-${legend.id}`}
      aria-pressed={selected}
      className={`lg-gold-card ${selected ? "lg-gold-card-selected" : ""}`}
    >
      <span className="lg-gold-ovr">{legend.overall}</span>
      <span className="lg-gold-pos">{legend.detail}</span>
      <span className="lg-gold-photo">
        {showPhoto ? (
          <>
            <img
              src={legend.photoUrl}
              alt={`Foto ${legend.name}`}
              width={120}
              height={150}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              style={{
                width: 120,
                height: 150,
                objectFit: "cover",
                objectPosition: "top",
                display: "block",
                borderRadius: 6,
              }}
            />
            {legend.photoCredit ? (
              <span
                style={{
                  display: "block",
                  marginTop: 4,
                  maxWidth: 120,
                  fontSize: 9,
                  lineHeight: 1.3,
                  textAlign: "center",
                  color: "#1a1205",
                  opacity: 0.75,
                  whiteSpace: "normal",
                }}
              >
                {legend.photoCredit}
              </span>
            ) : null}
          </>
        ) : (
          <>
            <PlayerAvatar name={legend.name} position={legend.position} size={120} showNote={false} />
            <span
              style={{
                display: "block",
                marginTop: 4,
                maxWidth: 120,
                fontSize: 9,
                lineHeight: 1.3,
                textAlign: "center",
                color: "#1a1205",
                opacity: 0.75,
                whiteSpace: "normal",
              }}
            >
              Foto belum tersedia — avatar pengganti
            </span>
          </>
        )}
      </span>
      <span className="lg-gold-name">{legend.name}</span>
      <span className="lg-gold-band">
        <FlagChip code={legend.countryCode} name={legend.country} />
        <span className="lg-gold-era">{legend.era}</span>
        <ClubCrest
          name={legend.mainClub}
          primary={crestColours.primary}
          secondary={crestColours.secondary}
          shape={crestStyle.shape}
          pattern={crestStyle.pattern}
          size={26}
        />
      </span>
    </div>
  );
}
