// COACHLINE — Wave B2-A (FM VIDEO REBUILD) + BAGIAN A (foto asli).
// ModeArt: kartu Mode Selector. Tiap mode kini memakai foto aksi
// asli (Pexels, lokal di public/modes) di atas adegan SVG — foto
// gagal dimuat → kartu kembali ke SVG penuh (bukan layar kosong).
"use client";

import { useId, useState } from "react";
import type { GameModeId } from "./ModeSelector";

/** Foto aksi asli (Pexels, lisensi gratis pribadi + komersial, tanpa
 *  atribusi wajib — file lokal di public/modes). SEMUA 9 mode kini
 *  memakai foto; adegan SVG di bawah tetap ada sebagai fallback bila
 *  foto gagal dimuat. Foto anonim (tanpa nama pemain) sehingga tidak
 *  menyesatkan. Pemetaan foto ↔ mode (riset 3 Des 2026):
 *  - manager-career: pelatih menginstruksikan pemain (Franco
 *    Monsalvo, Pexels 30585023)
 *  - myclub: tim merayakan kemenangan dengan trofi (Anastasia
 *    Shuraeva, Pexels 9519497)
 *  - online: stadion penuh + suporter bersorak (Sami TÜRK, Pexels
 *    39757695)
 *  - training: sesi latihan tim di lapangan (Franco Monsalvo,
 *    Pexels 30612719)
 *  - watch: stadion malam di bawah lampu (George Zografidis, Pexels
 *    30651230)
 *  - legends: trofi emas di atas rumput (Anastasia Shuraeva, Pexels
 *    9519516)
 *  - quickplay / player-career / challenge: 3 foto lama (tetap). */
const MODE_PHOTOS: Partial<Record<GameModeId, string>> = {
  quickplay: "/modes/mode-action-1.jpg",
  "player-career": "/modes/mode-action-2.jpg",
  challenge: "/modes/mode-action-3.jpg",
  "manager-career": "/modes/training-coach.jpg",
  myclub: "/modes/trophy-team.jpg",
  online: "/modes/fans-stadium.jpg",
  training: "/modes/training-team.jpg",
  watch: "/modes/stadium-night-crowd.jpg",
  legends: "/modes/trophy-grass.jpg",
};

const PALETTES: Record<GameModeId, { sky1: string; sky2: string; accent: string; accent2: string }> = {
  "manager-career": { sky1: "#0a2e1a", sky2: "#123f27", accent: "#22b45c", accent2: "#a7f3c9" },
  "player-career": { sky1: "#0a2237", sky2: "#14486e", accent: "#2f7fc4", accent2: "#aed6f1" },
  myclub: { sky1: "#2a1a08", sky2: "#5c3a12", accent: "#c47f2f", accent2: "#f5c98a" },
  quickplay: { sky1: "#062b21", sky2: "#0c5c46", accent: "#1fb98a", accent2: "#8ff5d2" },
  online: { sky1: "#170f2e", sky2: "#3a2c5c", accent: "#7c5cc4", accent2: "#c9b8f0" },
  challenge: { sky1: "#2e0505", sky2: "#5c1212", accent: "#c42f2f", accent2: "#f5a3a3" },
  training: { sky1: "#2e2505", sky2: "#5c4a12", accent: "#c4a72f", accent2: "#f0dc8a" },
  watch: { sky1: "#071420", sky2: "#12283a", accent: "#3a6f8f", accent2: "#a8d0e6" },
  legends: { sky1: "#241a02", sky2: "#5c4a12", accent: "#d4af37", accent2: "#f9e08a" },
};

function Ball({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="#f8f8f8" stroke="#1c1c1c" strokeWidth={r / 8} />
      <polygon
        points={`0,${-r * 0.45} ${r * 0.43},${-r * 0.14} ${r * 0.26},${r * 0.36} ${-r * 0.26},${r * 0.36} ${-r * 0.43},${-r * 0.14}`}
        fill="#1c1c1c"
      />
      <path d={`M0 ${-r * 0.45} L0 ${-r} M${r * 0.43} ${-r * 0.14} L${r * 0.85} ${-r * 0.28} M${r * 0.26} ${r * 0.36} L${r * 0.5} ${r * 0.72} M${-r * 0.26} ${r * 0.36} L${-r * 0.5} ${r * 0.72} M${-r * 0.43} ${-r * 0.14} L${-r * 0.85} ${-r * 0.28}`} stroke="#1c1c1c" strokeWidth={r / 10} />
    </g>
  );
}

/** Papan taktik: lapangan mini + 11 titik formasi 4-4-2. */
function SceneTactics({ accent, accent2 }: { accent: string; accent2: string }) {
  const spots: { x: number; y: number; c: string }[] = [
    { x: 160, y: 138, c: "#f5c542" },
    { x: 80, y: 112, c: "#2f7fc4" }, { x: 133, y: 116, c: "#2f7fc4" }, { x: 187, y: 116, c: "#2f7fc4" }, { x: 240, y: 112, c: "#2f7fc4" },
    { x: 80, y: 78, c: accent }, { x: 133, y: 82, c: accent }, { x: 187, y: 82, c: accent }, { x: 240, y: 78, c: accent },
    { x: 115, y: 44, c: "#c42f2f" }, { x: 205, y: 44, c: "#c42f2f" },
  ];
  return (
    <g>
      <rect x="52" y="24" width="216" height="132" rx="8" fill="#0d6e32" stroke={accent2} strokeWidth="1.5" opacity="0.98" />
      <line x1="52" y1="90" x2="268" y2="90" stroke="#ffffff" strokeWidth="1.4" opacity="0.8" />
      <ellipse cx="160" cy="90" rx="26" ry="12" fill="none" stroke="#ffffff" strokeWidth="1.4" opacity="0.8" />
      <path d="M70 30 Q 160 60 250 30" fill="none" stroke={accent2} strokeWidth="1.6" strokeDasharray="5 4" opacity="0.9" />
      {spots.map((s, i) => (
        <g key={i}>
          <circle cx={s.x} cy={s.y} r="8.5" fill={s.c} stroke="#ffffff" strokeWidth="1.4" />
          <circle cx={s.x} cy={s.y} r="8.5" fill="#ffffff" opacity="0.14" />
        </g>
      ))}
    </g>
  );
}

function ScenePlayer({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <g>
      <ellipse cx="160" cy="152" rx="62" ry="8" fill="#000000" opacity="0.4" />
      <circle cx="160" cy="62" r="26" fill="#1d2a23" stroke={accent2} strokeWidth="2" />
      <path d="M160 92 C 128 92 108 112 104 150 L104 156 L216 156 L216 150 C 212 112 192 92 160 92 Z" fill={accent} stroke={accent2} strokeWidth="2" />
      <path d="M148 96 L160 108 L172 96" fill="none" stroke={accent2} strokeWidth="2.5" />
      <text x="160" y="146" textAnchor="middle" fontSize="30" fontWeight="900" fill="#ffffff" opacity="0.92" fontFamily="system-ui, sans-serif">10</text>
      <Ball x={238} y={140} r={13} />
    </g>
  );
}

function SceneCrest({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <g>
      <path d="M160 22 L214 38 V84 C214 116 188 138 160 146 C132 138 106 116 106 84 V38 Z" fill={accent} stroke={accent2} strokeWidth="2.5" />
      <path d="M160 34 L202 46 V84 C202 108 182 126 160 132 C138 126 118 108 118 84 V46 Z" fill="#101a15" opacity="0.55" />
      <path d="M118 62 L202 62 M118 84 L202 84" stroke={accent2} strokeWidth="1.4" opacity="0.7" />
      <text x="160" y="102" textAnchor="middle" fontSize="34" fontWeight="900" fill="#ffffff" fontFamily="system-ui, sans-serif">CL</text>
      <path d="M96 148 L118 132 M224 148 L202 132" stroke={accent2} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

function SceneQuick({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <g>
      <path d="M52 40 V150 M268 40 V150 M52 40 L268 40" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="160" cy="152" rx="90" ry="7" fill="#000000" opacity="0.35" />
      <Ball x={160} y={118} r={26} />
      <path d="M196 52 L176 84 L192 84 L170 116" fill="none" stroke={accent2} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="160" cy="118" r="26" fill="none" stroke={accent} strokeWidth="1.5" opacity="0.4" />
    </g>
  );
}

function SceneOnline({ accent, accent2 }: { accent: string; accent2: string }) {
  const nodes = [
    { x: 96, y: 62 }, { x: 160, y: 44 }, { x: 226, y: 62 },
    { x: 84, y: 116 }, { x: 160, y: 132 }, { x: 238, y: 116 },
  ];
  return (
    <g>
      <circle cx="160" cy="92" r="58" fill={accent} opacity="0.28" />
      <circle cx="160" cy="92" r="58" fill="none" stroke={accent2} strokeWidth="2" />
      <ellipse cx="160" cy="92" rx="58" ry="22" fill="none" stroke={accent2} strokeWidth="1.4" opacity="0.8" />
      <ellipse cx="160" cy="92" rx="22" ry="58" fill="none" stroke={accent2} strokeWidth="1.4" opacity="0.8" />
      <line x1="102" y1="92" x2="218" y2="92" stroke={accent2} strokeWidth="1.4" opacity="0.8" />
      {nodes.map((n, i) => (
        <circle key={i} cx={n.x} cy={n.y} r="6" fill="#ffffff" stroke={accent} strokeWidth="2" />
      ))}
      <rect x="136" y="80" width="48" height="24" rx="12" fill="#ffffff" />
      <text x="160" y="97" textAnchor="middle" fontSize="13" fontWeight="900" fill="#170f2e" fontFamily="system-ui, sans-serif">VS</text>
    </g>
  );
}

function SceneTrophy({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <g>
      <ellipse cx="160" cy="150" rx="66" ry="8" fill="#000000" opacity="0.4" />
      <path d="M118 34 L202 34 L196 88 C196 108 180 120 160 120 C140 120 124 108 124 88 Z" fill={accent} stroke={accent2} strokeWidth="2" />
      <path d="M118 44 C 96 44 92 66 112 78 M202 44 C 224 44 228 66 208 78" fill="none" stroke={accent2} strokeWidth="3.5" />
      <path d="M160 120 L160 136 M140 136 L180 136 M132 136 L132 148 L188 148 L188 136" fill="none" stroke={accent2} strokeWidth="3" strokeLinecap="round" />
      <path d="M160 48 L164 58 L175 58 L166 65 L169 76 L160 70 L151 76 L154 65 L145 58 L156 58 Z" fill={accent2} />
      <path d="M92 96 C 84 116 92 134 106 142 M228 96 C 236 116 228 134 214 142" fill="none" stroke={accent2} strokeWidth="2" opacity="0.8" />
    </g>
  );
}

function SceneTraining({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <g>
      <path d="M64 146 C 110 100 150 128 200 84 C 220 64 240 58 258 52" fill="none" stroke={accent2} strokeWidth="3" strokeDasharray="8 6" />
      <polygon points="258,52 240,50 250,66" fill={accent2} />
      {[
        { x: 84, y: 132 }, { x: 128, y: 118 }, { x: 176, y: 104 }, { x: 222, y: 76 },
      ].map((c, i) => (
        <g key={i}>
          <polygon points={`${c.x},${c.y - 20} ${c.x - 10},${c.y + 4} ${c.x + 10},${c.y + 4}`} fill="#e67e22" stroke="#ffffff" strokeWidth="1.2" />
          <rect x={c.x - 12} y={c.y + 4} width="24" height="4" rx="2" fill="#c0392b" />
        </g>
      ))}
      <Ball x={64} y={146} r={12} />
    </g>
  );
}

function SceneWatch({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <g>
      <rect x="62" y="30" width="196" height="108" rx="10" fill="#0a1410" stroke={accent2} strokeWidth="2" />
      <rect x="72" y="40" width="176" height="80" rx="6" fill="#0d6e32" />
      <line x1="72" y1="80" x2="248" y2="80" stroke="#ffffff" strokeWidth="1.2" opacity="0.8" />
      <ellipse cx="160" cy="80" rx="18" ry="9" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.8" />
      <circle cx="120" cy="60" r="6" fill="#ffffff" />
      <circle cx="200" cy="100" r="6" fill={accent2} />
      <polygon points="152,66 152,94 176,80" fill="#ffffff" opacity="0.95" />
      <rect x="140" y="138" width="40" height="6" rx="3" fill={accent2} />
      <rect x="62" y="152" width="196" height="6" rx="3" fill="#ffffff" opacity="0.25" />
      <rect x="62" y="152" width="118" height="6" rx="3" fill={accent} />
      <circle cx="180" cy="155" r="5" fill="#ffffff" />
    </g>
  );
}

function SceneLegends({ accent, accent2 }: { accent: string; accent2: string }) {
  return (
    <g>
      <path d="M160 18 L206 34 V96 C206 122 184 140 160 148 C136 140 114 122 114 96 V34 Z" fill={accent} stroke={accent2} strokeWidth="2.5" />
      <path d="M160 18 L206 34 V96 C206 122 184 140 160 148 C136 140 114 122 114 96 V34 Z" fill="none" stroke="#ffffff" strokeWidth="1" opacity="0.35" />
      <path d="M160 42 L165 56 L180 56 L168 65 L172 80 L160 71 L148 80 L152 65 L140 56 L155 56 Z" fill="#241a02" />
      <path d="M160 88 L164 98 L175 98 L166 105 L169 116 L160 110 L151 116 L154 105 L145 98 L156 98 Z" fill="#ffffff" opacity="0.9" />
      <text x="160" y="140" textAnchor="middle" fontSize="11" fontWeight="900" fill="#241a02" fontFamily="system-ui, sans-serif">LEGENDA</text>
      <path d="M96 118 C 88 132 94 144 106 148 M224 118 C 232 132 226 144 214 148" fill="none" stroke={accent2} strokeWidth="2.5" />
    </g>
  );
}

export default function ModeArt({ id }: { id: GameModeId }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = PALETTES[id];
  const [photoFailed, setPhotoFailed] = useState(false);
  const art = (
    <svg
      aria-hidden
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      <defs>
        <linearGradient id={`ma-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.sky1} />
          <stop offset="100%" stopColor={p.sky2} />
        </linearGradient>
        <linearGradient id={`ma-pitch-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#128a3f" />
          <stop offset="100%" stopColor="#0a4d26" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#ma-sky-${uid})`} />
      {/* Sorot lampu */}
      <ellipse cx="160" cy="6" rx="150" ry="26" fill="#fffbe8" opacity="0.14" />
      <ellipse cx="60" cy="10" rx="34" ry="14" fill="#fffbe8" opacity="0.22" />
      <ellipse cx="260" cy="10" rx="34" ry="14" fill="#fffbe8" opacity="0.22" />
      {/* Lapangan */}
      <polygon points="0,128 320,128 320,180 0,180" fill={`url(#ma-pitch-${uid})`} />
      {[0, 1, 2, 3].map((i) => (
        <polygon key={i} points={`${i * 80},128 ${i * 80 + 40},128 ${i * 80 + 40},180 ${i * 80},180`} fill="#ffffff" opacity="0.05" />
      ))}
      <line x1="0" y1="128" x2="320" y2="128" stroke="#ffffff" strokeWidth="1.6" opacity="0.7" />
      {id === "manager-career" ? <SceneTactics accent={p.accent} accent2={p.accent2} /> : null}
      {id === "player-career" ? <ScenePlayer accent={p.accent} accent2={p.accent2} /> : null}
      {id === "myclub" ? <SceneCrest accent={p.accent} accent2={p.accent2} /> : null}
      {id === "quickplay" ? <SceneQuick accent={p.accent} accent2={p.accent2} /> : null}
      {id === "online" ? <SceneOnline accent={p.accent} accent2={p.accent2} /> : null}
      {id === "challenge" ? <SceneTrophy accent={p.accent} accent2={p.accent2} /> : null}
      {id === "training" ? <SceneTraining accent={p.accent} accent2={p.accent2} /> : null}
      {id === "watch" ? <SceneWatch accent={p.accent} accent2={p.accent2} /> : null}
      {id === "legends" ? <SceneLegends accent={p.accent} accent2={p.accent2} /> : null}
      {/* Sheen diagonal — kilau kaca di atas kartu */}
      <polygon points="180,0 240,0 120,180 60,180" fill="#ffffff" opacity="0.06" />
    </svg>
  );

  const photo = MODE_PHOTOS[id];
  if (!photo || photoFailed) return art;
  return (
    <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      {art}
      <img
        src={photo}
        alt=""
        aria-hidden
        loading="lazy"
        decoding="async"
        onError={() => setPhotoFailed(true)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
      />
      {/* Scrim gelap agar teks kartu tetap terbaca */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.08) 45%, rgba(0,0,0,0.55) 100%)",
        }}
      />
    </div>
  );
}
