// COACHLINE — Wave B2-A (FM VIDEO REBUILD) + Batch 10 (gambar asli)
// + BAGIAN A (variasi stadion klub).
// StadiumBackdrop: backdrop stadion. Lapisan UTAMA kini foto asli
// berlisensi (lokal di public/stadium, BUKAN hotlink):
//   - Signal Iduna Park — Arne Müseler, CC BY-SA 3.0 (atribusi tampil)
//   - Foto udara stadion — Liane Metzler, CC0
//   - 9 stadion kandang klub besar (Wikimedia Commons, CC — atribusi
//     tampil per foto) bila prop clubName/stadiumName cocok; bila
//     tidak cocok, pakai foto varian generik dengan label netral.
// Foto generik TIDAK mengklaim sebagai stadion klub yang dipilih
// pengguna — labelnya netral ("Stadion — foto: ...").
// SVG prosedural lama TETAP ADA di bawah foto sebagai fallback: bila
// foto gagal dimuat, SVG tampil (tidak ada layar kosong).
// Semua deterministik (seeded RNG) — render sama di tiap load.
"use client";

import { useEffect, useId, useMemo, useState } from "react";

/** Foto stadion asli (lokal). Dusk memakai foto udara; night/rain memakai Signal Iduna Park. */
const STADIUM_PHOTOS = {
  signal: {
    src: "/stadium/signal-iduna-park.jpg",
    credit: "Stadion — foto: Arne Müseler / CC BY-SA 3.0",
  },
  aerial: {
    src: "/stadium/stadium-aerial.jpg",
    credit: "Stadion (foto udara) — foto: Liane Metzler / CC0",
  },
} as const;

/** Foto stadion kandang klub besar (Wikimedia Commons, riset 3 Des
 *  2026). Nama file = nama file Commons persis (di-URL-encode di
 *  path). Parc des Princes SENGAJA tidak dimasukkan — risiko Freedom
 *  of Panorama Prancis; PSG memakai fallback generik.
 *  Atribusi CC wajib tampil (lihat `credit` tiap entri). */
const STADIUM_CLUB_PHOTOS = {
  bernabeu: {
    src: "/stadium/Estadio%20Santiago%20Bernab%C3%A9u%20-%20Real%20Madrid-Monaco.jpg",
    label: "Santiago Bernabéu",
    credit: "Santiago Bernabéu — foto: Badefa / CC0",
  },
  campNou: {
    src: "/stadium/Camp%20Nou%20-%20FC%20Barcelona%2C%20SP(5).jpg",
    label: "Camp Nou",
    credit: "Camp Nou — foto: Stefano Vigorelli / CC BY-SA 4.0",
  },
  oldTrafford: {
    src: "/stadium/Old%20Trafford%20(interior)%2C%20Manchester%20United.jpg",
    label: "Old Trafford",
    credit: "Old Trafford — foto: Stacey MacNaught / CC BY 2.0",
  },
  anfield: {
    src: "/stadium/Anfield%20Stadium%2C%20The%20Main%20Stand%20(from%20Stanley%20Park)%20-%20geograph.org.uk%20-%207321163.jpg",
    label: "Anfield",
    credit: "Anfield — foto: David Dixon / Geograph / CC BY-SA 2.0",
  },
  allianz: {
    src: "/stadium/Allianz%20Arena%2C%20M%C3%BAnich%2C%20Alemania%2C%202013-02-11%2C%20DD%2012.JPG",
    label: "Allianz Arena",
    credit: "Allianz Arena — foto: Diego Delso / CC BY-SA 3.0",
  },
  sanSiro: {
    src: "/stadium/San%20Siro%20Stadium%2002.jpg",
    label: "San Siro",
    credit: "San Siro — foto: Zakarie Faibis / CC BY-SA 4.0",
  },
  wembley: {
    src: "/stadium/Wembley%20Stadium%20-%20geograph.org.uk%20-%204963368.jpg",
    label: "Wembley",
    credit: "Wembley — foto: Richard Webb / Geograph / CC BY-SA 2.0",
  },
  emirates: {
    src: "/stadium/Arsenal%20FC%2C%20Emirates%20stadium%2011.jpg",
    label: "Emirates Stadium",
    credit: "Emirates Stadium — foto: Ank kumar / CC BY-SA 4.0",
  },
  etihad: {
    src: "/stadium/Etihad%20Stadium.jpg",
    label: "Etihad Stadium",
    credit: "Etihad Stadium — foto: Cléria De Souza / CC BY 2.0",
  },
} as const;

type StadiumClubPhoto = (typeof STADIUM_CLUB_PHOTOS)[keyof typeof STADIUM_CLUB_PHOTOS];

/** Normalisasi untuk pencocokan nama (huruf kecil, tanpa aksen). */
function normName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cocokkan nama klub / stadion (dari database, mis. "Estadio
 *  Santiago Bernabéu", "Spotify Camp Nou", "Anfield") ke foto
 *  stadion yang terverifikasi. Dicek dulu nama stadion, lalu nama
 *  klub. Tidak ada yang cocok → null (pakai foto varian generik,
 *  TANPA label nama stadion yang salah). */
function resolveStadiumPhoto(
  clubName?: string,
  stadiumName?: string,
): StadiumClubPhoto | null {
  const stadium = stadiumName ? normName(stadiumName) : "";
  const club = clubName ? normName(clubName) : "";
  const has = (needle: string) => stadium.includes(needle) || club.includes(needle);
  if (has("bernabeu") || club.includes("real madrid")) return STADIUM_CLUB_PHOTOS.bernabeu;
  if (has("camp nou") || club.includes("barcelona")) return STADIUM_CLUB_PHOTOS.campNou;
  if (has("old trafford") || club.includes("manchester united")) return STADIUM_CLUB_PHOTOS.oldTrafford;
  if (has("anfield") || club === "liverpool") return STADIUM_CLUB_PHOTOS.anfield;
  if (has("allianz arena") || club.includes("bayern")) return STADIUM_CLUB_PHOTOS.allianz;
  if (
    has("san siro") ||
    has("giuseppe meazza") ||
    club.includes("milan") ||
    club === "inter" ||
    club.includes("internazionale")
  )
    return STADIUM_CLUB_PHOTOS.sanSiro;
  if (has("wembley")) return STADIUM_CLUB_PHOTOS.wembley;
  if (has("emirates") || club.includes("arsenal")) return STADIUM_CLUB_PHOTOS.emirates;
  if (has("etihad") || club.includes("manchester city")) return STADIUM_CLUB_PHOTOS.etihad;
  return null;
}

export type StadiumBackdropVariant = "night" | "dusk" | "rain";

/** RNG deterministik (mulberry32) — tanpa Math.random di render. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKINS = ["#e8b98a", "#c98d5f", "#8a5a3b", "#f0c8a0", "#6e4426", "#d9a06b"];
const SHIRTS = [
  "#d8d8d8", "#c0392b", "#2471a3", "#f1c40f", "#27ae60", "#7d3c98",
  "#e67e22", "#1c1c1c", "#16a085", "#b03a5b", "#2e86c1", "#e5e8e8",
  "#922b21", "#1e8449", "#6c3483", "#a04000",
];

interface CrowdFigure {
  x: number;
  y: number;
  s: number;
  skin: string;
  shirt: string;
  arm: boolean;
  flag: string | null;
  flash: boolean;
}

/** 4 baris tribun; baris belakang lebih kecil + lebih gelap (kedalaman). */
function buildCrowd(seed: number): CrowdFigure[] {
  const rnd = mulberry32(seed);
  const rows = [
    { y: 178, s: 0.62, n: 40 },
    { y: 214, s: 0.78, n: 38 },
    { y: 252, s: 0.94, n: 36 },
    { y: 292, s: 1.12, n: 34 },
  ];
  const out: CrowdFigure[] = [];
  for (const row of rows) {
    for (let i = 0; i < row.n; i++) {
      const x = 14 + (i / (row.n - 1)) * 1172 + (rnd() - 0.5) * 14;
      const roll = rnd();
      out.push({
        x,
        y: row.y + (rnd() - 0.5) * 5,
        s: row.s * (0.88 + rnd() * 0.24),
        skin: SKINS[Math.floor(rnd() * SKINS.length)],
        shirt: SHIRTS[Math.floor(rnd() * SHIRTS.length)],
        arm: roll < 0.16,
        flag: roll >= 0.16 && roll < 0.22 ? SHIRTS[Math.floor(rnd() * SHIRTS.length)] : null,
        flash: rnd() < 0.02,
      });
    }
  }
  return out;
}

function FloodlightTower({
  x,
  headY,
  scale,
  dim,
  uid,
}: {
  x: number;
  headY: number;
  scale: number;
  dim?: boolean;
  uid: string;
}) {
  const w = 92 * scale;
  const h = 54 * scale;
  const cells: { cx: number; cy: number }[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      cells.push({ cx: x - w / 2 + 8 * scale + c * (w / 4), cy: headY + 7 * scale + r * (h / 3.4) });
    }
  }
  return (
    <g opacity={dim ? 0.55 : 1}>
      {/* Sorot cahaya dari kepala ke lapangan */}
      <polygon
        points={`${x - w * 0.28},${headY + h * 0.7} ${x + w * 0.28},${headY + h * 0.7} ${x + 260 * scale},676 ${x - 260 * scale},676`}
        fill={`url(#beam-${uid})`}
      />
      {/* Halo di sekitar kepala lampu */}
      <ellipse cx={x} cy={headY + h / 2} rx={w * 1.15} ry={h * 1.5} fill={`url(#glow-${uid})`} />
      {/* Tiang menara */}
      <rect x={x - 4 * scale} y={headY + h} width={8 * scale} height={150 - headY} fill="#0a0f0c" />
      <rect x={x - 4 * scale} y={headY + h} width={3 * scale} height={150 - headY} fill="#232d27" />
      {/* Kepala fixture */}
      <rect x={x - w / 2} y={headY} width={w} height={h} rx={5 * scale} fill="#101613" stroke="#3a4640" strokeWidth={1.5} />
      {cells.map((c, i) => (
        <rect
          key={i}
          x={c.cx}
          y={c.cy}
          width={w / 4 - 9 * scale}
          height={h / 3.4 - 7 * scale}
          rx={2}
          fill="#fffbe8"
          opacity={0.75 + ((i * 37) % 25) / 100}
        />
      ))}
    </g>
  );
}

export default function StadiumBackdrop({
  variant = "night",
  className,
  clubName,
  stadiumName,
  /** Latar shell: root mengisi penuh parent (position absolute
   *  inset-0) — dipakai GameShell sebagai latar stadion VIVID di
   *  balik kaca SEMUA layar. Tanpa ini, root position relative
   *  setinggi konten (dipakai Intro/Menu sebagai backdrop layar). */
  fill = false,
  /** Latar shell harus tampil segera (bukan lazy). */
  eager = false,
  /** Pil kredit foto (CC) — tampil di pemakaian layar (Intro/Menu);
   *  disembunyikan bila dipakai sebagai latar shell (di sana pil
   *  akan menumpuk konten layar). */
  showCredit = true,
}: {
  variant?: StadiumBackdropVariant;
  className?: string;
  /** Nama klub (database) — bila cocok, pakai foto stadion kandang
   *  klub itu. Tanpa ini, pakai foto varian generik. */
  clubName?: string;
  /** Nama stadion (database) — dicocokkan dulu sebelum nama klub. */
  stadiumName?: string;
  fill?: boolean;
  eager?: boolean;
  showCredit?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const crowd = useMemo(() => buildCrowd(variant === "dusk" ? 7 : variant === "rain" ? 21 : 3), [variant]);
  const rain = useMemo(() => {
    const rnd = mulberry32(99);
    return Array.from({ length: 42 }, () => ({
      x: rnd() * 1200,
      y: rnd() * 675,
      len: 26 + rnd() * 30,
      o: 0.1 + rnd() * 0.16,
    }));
  }, []);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [fallbackStage, setFallbackStage] = useState(0);
  const variantPhoto = variant === "dusk" ? STADIUM_PHOTOS.aerial : STADIUM_PHOTOS.signal;
  /** Rantai foto: foto stadion klub (bila cocok) → foto varian
   *  generik → SVG. Gagal muat di satu tahap turun ke tahap berikut. */
  const matchedPhoto = useMemo(
    () => resolveStadiumPhoto(clubName, stadiumName),
    [clubName, stadiumName],
  );
  const candidates = useMemo(
    () => (matchedPhoto ? [matchedPhoto, variantPhoto] : [variantPhoto]),
    [matchedPhoto, variantPhoto],
  );
  useEffect(() => {
    setFallbackStage(0);
    setPhotoFailed(false);
  }, [candidates]);
  const photo = candidates[Math.min(fallbackStage, candidates.length - 1)];

  const skyTop = variant === "dusk" ? "#1c0f38" : variant === "rain" ? "#070d14" : "#01040a";
  const skyMid = variant === "dusk" ? "#4a1a2e" : variant === "rain" ? "#16222e" : "#06121f";
  const skyLow = variant === "dusk" ? "#7a3a18" : variant === "rain" ? "#1c2c3a" : "#0a2417";
  const haze = variant === "dusk" ? "rgba(255,150,60,0.20)" : "rgba(140,210,160,0.16)";

  return (
    <div
      className={className}
      style={
        fill
          ? { position: "absolute", inset: 0 }
          : { position: "relative" }
      }
    >
    <svg
      aria-hidden
      viewBox="0 0 1200 675"
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <defs>
        <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="46%" stopColor={skyMid} />
          <stop offset="68%" stopColor={skyLow} />
          <stop offset="100%" stopColor="#050a07" />
        </linearGradient>
        <radialGradient id={`glow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffbe8" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#fff6c8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#fff6c8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`beam-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fffbe8" stopOpacity="0.20" />
          <stop offset="100%" stopColor="#fffbe8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`pitch-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0d6330" />
          <stop offset="100%" stopColor="#0a4d26" />
        </linearGradient>
      </defs>

      {/* Langit + haze di horizon */}
      <rect width="1200" height="675" fill={`url(#sky-${uid})`} />
      <ellipse cx="600" cy="352" rx="560" ry="46" fill={haze} />
      {variant === "night" &&
        Array.from({ length: 26 }, (_, i) => {
          const rnd = mulberry32(500 + i);
          return (
            <circle key={i} cx={rnd() * 1200} cy={rnd() * 120} r={0.7 + rnd() * 1.1} fill="#ffffff" opacity={0.25 + rnd() * 0.5} />
          );
        })}
      {variant === "dusk" && (
        <ellipse cx="880" cy="330" rx="180" ry="42" fill="rgba(255,120,60,0.28)" />
      )}

      {/* Menara lampu sorot (depan + latar, memberi kedalaman) */}
      <FloodlightTower x={330} headY={26} scale={0.55} dim uid={uid} />
      <FloodlightTower x={870} headY={26} scale={0.55} dim uid={uid} />
      <FloodlightTower x={72} headY={14} scale={1} uid={uid} />
      <FloodlightTower x={1128} headY={14} scale={1} uid={uid} />

      {/* Tribun: atap + 4 tier bernuansa */}
      <rect x="0" y="148" width="1200" height="214" fill="#0b1410" />
      <rect x="0" y="148" width="1200" height="10" fill="#1a2620" />
      {[0, 1, 2, 3].map((t) => (
        <rect key={t} x="0" y={164 + t * 48} width="1200" height="48" fill={t % 2 === 0 ? "#101c15" : "#0d1712"} />
      ))}
      <rect x="0" y="164" width="1200" height="198" fill="#000000" opacity="0.18" />

      {/* Kerumunan: figur bervariasi, bukan pola titik */}
      {crowd.map((f, i) => (
        <g key={i} transform={`translate(${f.x} ${f.y}) scale(${f.s})`} opacity={0.92}>
          {/* bahu / badan */}
          <path d="M-9 14 C -9 5 -5 1 0 1 C 5 1 9 5 9 14 Z" fill={f.shirt} />
          {/* kepala */}
          <circle cx="0" cy="-3" r="4.6" fill={f.skin} />
          {/* rambut */}
          <path d="M-4.6 -3 A 4.6 4.6 0 0 1 4.6 -3 L 4.6 -4.6 A 4.6 4.6 0 0 0 -4.6 -4.6 Z" fill="#14100c" opacity="0.85" />
          {f.arm ? (
            <path d="M7 8 L 13 -8" stroke={f.skin} strokeWidth="2.4" strokeLinecap="round" />
          ) : null}
          {f.flag ? (
            <g>
              <line x1="-8" y1="10" x2="-8" y2="-12" stroke="#c8c8c8" strokeWidth="1.2" />
              <rect x="-8" y="-12" width="12" height="7" fill={f.flag} />
            </g>
          ) : null}
          {f.flash ? (
            <circle cx="0" cy="-3" r="7" fill="#ffffff" opacity="0.9" />
          ) : null}
        </g>
      ))}

      {/* Hoarding pinggir lapangan */}
      <rect x="0" y="362" width="1200" height="16" fill="#0a0f0c" />
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={i * 200} y="362" width="200" height="16" fill={i % 2 === 0 ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.03)"} />
      ))}
      <text x="600" y="374" textAnchor="middle" fontSize="10" fontWeight="800" letterSpacing="6" fill="rgba(255,255,255,0.34)" fontFamily="system-ui, sans-serif">
        COACHLINE · COACHLINE · COACHLINE
      </text>

      {/* Lapangan: belang potong perspektif + garis */}
      <polygon points="0,378 1200,378 1300,675 -100,675" fill={`url(#pitch-${uid})`} />
      {Array.from({ length: 12 }, (_, i) => {
        const topX = (i / 12) * 1200;
        const botX = -100 + (i / 12) * 1400;
        const topX2 = ((i + 1) / 12) * 1200;
        const botX2 = -100 + ((i + 1) / 12) * 1400;
        return (
          <polygon
            key={i}
            points={`${topX},378 ${topX2},378 ${botX2},675 ${botX},675`}
            fill={i % 2 === 0 ? "#128a3f" : "#0d6e32"}
            opacity="0.55"
          />
        );
      })}
      {/* Sheen lampu di rumput */}
      <ellipse cx="600" cy="420" rx="420" ry="34" fill="#ffffff" opacity="0.07" />
      {/* Garis lapangan */}
      <g stroke="#ffffff" strokeOpacity="0.85" fill="none">
        <line x1="0" y1="378" x2="1200" y2="378" strokeWidth="2.5" />
        <line x1="600" y1="378" x2="600" y2="675" strokeWidth="2" />
        <ellipse cx="600" cy="472" rx="72" ry="26" strokeWidth="2" />
        {/* Kotak penalti kiri/kanan (perspektif) */}
        <polygon points="30,378 250,378 285,486 0,486" strokeWidth="2" />
        <polygon points="1170,378 950,378 915,486 1200,486" strokeWidth="2" />
        <polygon points="110,378 190,378 200,420 100,420" strokeWidth="1.6" />
        <polygon points="1090,378 1010,378 1000,420 1100,420" strokeWidth="1.6" />
      </g>
      {/* Bayangan tribun di tepi atas lapangan */}
      <polygon points="0,378 1200,378 1200,398 0,398" fill="#000000" opacity="0.28" />

      {/* Hujan (varian rain saja — hanya terlihat bila foto gagal dimuat) */}
      {variant === "rain" &&
        rain.map((r, i) => (
          <line key={i} x1={r.x} y1={r.y} x2={r.x - 8} y2={r.y + r.len} stroke="#c8dcff" strokeWidth="1" opacity={r.o} />
        ))}
    </svg>
      {/* Foto stadion asli di atas SVG; bila gagal dimuat, SVG tetap tampil. */}
      {!photoFailed ? (
        <>
          <img
            src={photo.src}
            alt=""
            aria-hidden
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            onError={() => {
              if (fallbackStage < candidates.length - 1) setFallbackStage(fallbackStage + 1);
              else setPhotoFailed(true);
            }}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
          />
          {showCredit ? (
            <span
              aria-hidden
              style={{
                position: "absolute",
                /* Wave 2c: right 10/bottom 8 -> right 60/bottom 100. Dua alasan
                   (diukur, bukan ditebak): (1) scene intro punya Ken Burns
                   scale(1.08) — tepi bawah/kanan scene terdorong keluar
                   viewport (overshoot H sampai 51px di 1280, V sampai 34px
                   di 390x844), jadi kredit di right:10/bottom:8 terpotong
                   kanan 19-33px + bawah 7px; (2) tombol "Lewati Intro"
                   ada di kanan-bawah (141x43) — kredit di bottom:28
                   bertumpuk di belakang tombol. right:60/bottom:100
                   menjaga kredit utuh + berjarak 15-33px dari tombol di
                   ketiga ukuran, selama zoom penuh maupun setelahnya.
                   Di layar lain (tanpa zoom) kredit hanya naik — tetap
                   terlihat, tidak mengganggu. */
                right: 60,
                bottom: 100,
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
              {photo.credit}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
