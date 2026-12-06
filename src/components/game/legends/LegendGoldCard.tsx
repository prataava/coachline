// COACHLINE — Kartu Legenda (ROMBAK TOTAL, Agen R).
// Dulu kartu emas identik (slop S1: 63 kartu sama, over-saturasi) dan
// nama terpotong elipsis (cacat D5: "Diego Maradon…", wadah 169px).
// Kini kartu KACA yang beda-beda per pemain: aksen warna klub utama
// legenda (clubColours) dipakai di strip atas + chip OVR + ring saat
// terpilih — tiap kartu punya identitas warna sendiri. Nama TIDAK
// BOLEH terpotong: membungkus sampai 2 baris (line-clamp), tanpa
// white-space:nowrap, tanpa text-overflow:ellipsis.
//
// Akar kartu tetap <div role="button"> (bukan <button>): position /
// clip-path pada <button> bermasalah di Chromium (lihat legends.css).
// Foto asli berlisensi (bila ada) + kredit; tanpa foto memakai avatar
// prosedural — jangan pernah pasang foto tanpa lisensi jelas.
"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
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
      className={`lg-gold-card cl-press ${selected ? "lg-gold-card-selected" : ""}`}
      style={
        {
          "--lg-accent": crestColours.primary,
          "--lg-accent-soft": `${crestColours.primary}26`,
        } as CSSProperties
      }
    >
      <span className="lg-gold-strip" aria-hidden="true" />
      <span className="lg-gold-top">
        <span className="lg-gold-ovr">{legend.overall}</span>
        <span className="lg-gold-pos">{legend.detail}</span>
      </span>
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
              className="lg-gold-img"
            />
            {legend.photoCredit ? (
              <span className="lg-gold-credit">{legend.photoCredit}</span>
            ) : null}
          </>
        ) : (
          <>
            <PlayerAvatar name={legend.name} position={legend.position} size={120} showNote={false} />
            <span className="lg-gold-credit">
              Foto belum tersedia — avatar pengganti
            </span>
          </>
        )}
      </span>
      {/* Nama membungkus penuh (maks 2 baris) — TIDAK PERNAH terpotong
          di tengah seperti dulu ("Diego Maradon…"). */}
      <span className="lg-gold-name">{legend.name}</span>
      <span className="lg-gold-country">{legend.country} · {legend.era}</span>
      <span className="lg-gold-band">
        <FlagChip code={legend.countryCode} name={legend.country} />
        <span className="lg-gold-club">{legend.mainClub}</span>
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
